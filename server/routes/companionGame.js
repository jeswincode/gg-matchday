import express from "express";
import { randomUUID } from "node:crypto";
import { requireAuth } from "../middleware/auth.js";
import { workspaceId } from "../config/workspaceModels.js";
import GameRunSession from "../models/GameRunSession.js";
import GameHighScore from "../models/GameHighScore.js";
import Player from "../models/Player.js";
import User from "../models/User.js";
import { saveGameHighScore } from "../services/gameScores.js";
import { INFERNO_VERSION } from "../../shared/companionGame.js";
import { INFERNO_GAME_ID, rankedSeed, publicGameName, rankRows, RUN_TTL, validateRun } from "../services/companionCompetition.js";

const router = express.Router();
router.use(requireAuth, (_req, res, next) => { res.set("Cache-Control", "private, no-store"); next(); });
const boardLimit = 50;
const gameId = INFERNO_GAME_ID;

async function leaderboard(req) {
  const userId = req.user._id;
  const scores = await GameHighScore.find({ gameId }).sort({ score: -1, userId: 1 })
    .select("userId score").limit(boardLimit).lean();
  // Names are fetched from the existing scoped user/player records rather
  // than duplicated into score documents. Never expose identifiers or emails.
  const users = await User.find({ _id: { $in: scores.map(row => row.userId) } })
    .select("name playerProfile").lean();
  const players = await Player.find({ _id: { $in: users.map(user => user.playerProfile).filter(Boolean) } })
    .select("name").lean();
  const usersById = new Map(users.map(user => [String(user._id), user]));
  const playersById = new Map(players.map(player => [String(player._id), player.name]));
  const rows = scores.map(row => {
    const user = usersById.get(String(row.userId));
    return { userId: row.userId, ticks: row.score,
      name: publicGameName(playersById.get(String(user?.playerProfile)), user?.name) };
  });
  const own = await GameHighScore.findOne({ gameId, userId }).select("score").lean();
  const ownRank = own ? 1 + await GameHighScore.countDocuments({ gameId, score: { $gt: own.score } }) : null;
  return { gameId, entries: rankRows(rows, userId), ownBest: own?.score ?? 0, ownRank };
}

router.get("/leaderboard", async (req, res) => {
  res.json(await leaderboard(req));
});

router.post("/start", async (req, res) => {
  const now = Date.now();
  const userId = req.user._id;
  if (await GameRunSession.countDocuments({ userId, gameId, issuedAt: { $gte: new Date(now - 60_000) } }) >= 6) {
    return res.status(429).json({ message: "Take a moment before starting another ranked run." });
  }
  const seed = rankedSeed(workspaceId() || "founding");
  const id = randomUUID();
  await GameRunSession.create({ _id: id, userId, gameId, version: INFERNO_VERSION, seed,
    issuedAt: new Date(now), expiresAt: new Date(now + RUN_TTL) });
  res.status(201).json({ runId: id, gameId, seed, version: INFERNO_VERSION });
});

router.post("/finish", async (req, res) => {
  const id = req.body?.runId;
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/.test(id)) return res.status(400).json({ message: "Invalid run." });
  const now = Date.now();
  const filter = { _id: id, userId: req.user._id, gameId, version: INFERNO_VERSION, expiresAt: { $gt: new Date(now) } };
  const run = await GameRunSession.findOne(filter).lean();
  if (!run) return res.status(404).json({ message: "Your ranked session has expired." });
  let ticks = run.acceptedScore;
  if (ticks == null) {
    const verified = validateRun(run, req.body, now);
    if (!verified) return res.status(400).json({ message: "This run could not be verified. Start a new ranked run." });
    // Resolve concurrent submissions of the same run exactly once.
    const accepted = await GameRunSession.findOneAndUpdate({ ...filter, acceptedScore: null },
      { $set: { acceptedScore: verified.ticks } }, { returnDocument: "after" }).lean();
    ticks = accepted?.acceptedScore ?? (await GameRunSession.findOne(filter).lean())?.acceptedScore;
    if (ticks == null) return res.status(409).json({ message: "Start a new ranked run." });
  }
  if (ticks !== req.body?.ticks) return res.status(409).json({ message: "This run has already been submitted." });
  // Atomic monotonic update: equal or lower runs leave exactly the same
  // persistent document/value. A higher verified run replaces the old score.
  await saveGameHighScore({ userId: req.user._id, gameId, score: ticks });
  res.json({ ticks, ...(await leaderboard(req)) });
});
export default router;
