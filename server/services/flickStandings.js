import FlickStanding from "../models/FlickStanding.js";
import User from "../models/User.js";
import Player from "../models/Player.js";
import { isPracticeGameAccount } from "./gameScores.js";
import { FLICK_RANKING_ENABLED } from "../../shared/flickFootball.js";
import { publicGameName } from "./companionCompetition.js";

export function pairKey(mode, participants) {
  const players = [...participants].map(String).sort();
  return { id: mode + ":" + players.join(":"), players };
}
export function resultIncrement(match) {
  if (match.status !== "complete" || match.practice || ![0, 1].includes(match.state?.winner)) return null;
  const { id, players } = pairKey(match.mode, match.participants);
  const winIndex = match.mode === "solo" ? match.state.winner : players.indexOf(match.participants[match.state.winner]);
  return { id, players, index: winIndex };
}
// Tests exercise the future ranked path in an isolated database only. Production
// cannot enable ranking through a request, account, or environment variable.
export function flickRankingEnabled() {
  return FLICK_RANKING_ENABLED || (process.env.NODE_ENV === "test" && process.env.FLICK_TEST_RANKING_ENABLED === "true");
}
export async function recordFlick(match, model = FlickStanding) {
  if (!flickRankingEnabled()) return false;
  const result = resultIncrement(match);
  if (!result) return false;
  const users = await User.find({ _id: { $in: result.players } }).select("email").lean();
  if (users.length !== result.players.length || users.some(isPracticeGameAccount)) return false;
  const { id, players, index } = result;
  const now = new Date(), cutoff = new Date(Date.now() - 24 * 60 * 60_000);
  const query = { _id: id, "recent.id": { $ne: match._id } };
  // Single-document pipeline keeps both counts and deduplication atomic,
  // including concurrent first results. Expiry exceeds session TTL.
  const update = [{ $set: {
    mode: match.mode, players,
    wins: [0, 1].map(i => ({ $add: [{ $ifNull: [{ $arrayElemAt: ["$wins", i] }, 0] }, i === index ? 1 : 0] })),
    recent: { $concatArrays: [{ $filter: { input: { $ifNull: ["$recent", []] }, as: "r", cond: { $gte: ["$$r.at", cutoff] } } }, [{ id: match._id, at: now }]] },
  } }];
  try { await model.updateOne(query, update, { upsert: true, updatePipeline: true }); }
  catch (error) {
    if (error?.code !== 11000) throw error;
    await model.updateOne(query, update, { updatePipeline: true });
  }
  return true;
}
export async function gameNames(ids) {
  const users = await User.find({ _id: { $in: ids } }).select("name playerProfile email").lean();
  const players = await Player.find({ _id: { $in: users.map(u => u.playerProfile).filter(Boolean) } }).select("name").lean();
  const lookup = new Map(players.map(p => [String(p._id), p.name]));
  return new Map(users.map(u => [String(u._id), { name: publicGameName(lookup.get(String(u.playerProfile)), u.name), practice: isPracticeGameAccount(u) }]));
}
export function sortFlickRows(rows) {
  return rows.sort((a,b) => b.diff - a.diff || b.rate - a.rate || b.wins - a.wins || a.key.localeCompare(b.key));
}
export async function flickLeaderboard(mode, userId, opponentId) {
  if (!flickRankingEnabled()) return { entries: [], own: null, rankingEnabled: false };
  const records = await FlickStanding.find({ mode }).lean();
  const names = await gameNames([...new Set(records.flatMap(r => r.players))]);
  const matchKey = mode === "solo" ? pairKey(mode, [userId]).id : opponentId ? pairKey(mode, [userId, opponentId]).id : null;
  const rows = sortFlickRows(records.filter(r => r.players.every(id => names.has(id) && !names.get(id).practice)).map(r => {
    const flip = mode === "duel" && r.wins[1] > r.wins[0];
    const first = flip ? 1 : 0, second = 1-first;
    const wins = r.wins[first], losses = r.wins[second];
    return { key:r._id, name:mode === "solo" ? names.get(r.players[0]).name : names.get(r.players[first]).name + " vs " + names.get(r.players[second]).name,
      wins, losses, diff:wins-losses, rate:wins/Math.max(1,wins+losses), isYou:r._id === matchKey, record:r };
  }));
  const own = rows.find(r => r.isYou);
  const ownIndex = own?.record.players.indexOf(String(userId));
  return { rankingEnabled: true, entries: rows.slice(0,50).map((r,i) => ({ rank:i+1, name:r.name, wins:r.wins, losses:r.losses, isYou:r.isYou })),
    own: own ? { wins:own.record.wins[ownIndex], losses:own.record.wins[1-ownIndex], rank:rows.indexOf(own)+1 } : null };
}
