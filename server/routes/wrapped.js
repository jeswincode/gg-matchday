import express from "express";
import { WRAPPED_YEAR, wrappedReleaseAt, wrappedReleaseStatus, validWrappedYear, latestWrappedYear } from "../../shared/wrappedRelease.js";
import { seasonYear } from "../../shared/seasonCalendar.js";
import { BSON } from "mongodb";
import WrappedSnapshot from "../models/WrappedSnapshot.js";
import { workspaceId } from "../config/workspaceModels.js";
import { requireAuth } from "../middleware/auth.js";
import { isVerifiedConfiguredAdminEmail } from "../services/adminIdentityPolicy.js";
import Player from "../models/Player.js";
import Match from "../models/Match.js";
import Award from "../models/Award.js";
import ClubMatch from "../models/clubs/ClubMatch.js";
import { getClubsConnection } from "../config/clubsDatabase.js";
import { isClubsMatchName } from "../services/clubsMatchSync.js";
import { dateQuery, selectAwards } from "../services/statistics.js";
import { finalizePeriodAwards } from "../services/history.js";
import { communitiesEnabled, membershipRosterRequired } from "../services/communityPlatform.js";
import { ANNUAL_AWARD_LABELS, buildWrappedRecap } from "../services/wrappedRecap.js";

const annualFilter = year => ({ year, month: null, type: { $in: Object.keys(ANNUAL_AWARD_LABELS) } });
const MAX_PLAYERS = 10_000;
const MAX_MATCHES = 20_000;
const QUERY_TIMEOUT = 8_000;
// This one account may privately inspect the upcoming reveal. Match the
// verified Firebase ID token (not a query, body, local storage or test email),
// and require the current server-resolved administrator role in this scope.
const WRAPPED_PREVIEW_EMAIL = "jeswincode@gmail.com";
export function canPreviewWrapped(req) {
  return req.user?.role === "admin" &&
    (!req.platformUser || req.platformUser.role === "admin") &&
    !req.firebaseUser?.testOnly &&
    isVerifiedConfiguredAdminEmail(req.firebaseUser?.email, req.firebaseUser?.email_verified, WRAPPED_PREVIEW_EMAIL);
}

async function confirmedLegacyClubs(matches) {
  // Modern results carry validated immutable classification. Older rows do
  // not: verify their actual completed Club record rather than guessing from
  // current teams or allocating a second Match Record.
  const legacy = matches.filter(match => !match.classification &&
    (match.clubFixtureId || isClubsMatchName(match.name)));
  if (!legacy.length) return { ids: [], complete: true };
  if (getClubsConnection().readyState !== 1) return { ids: [], complete: false };
  const ids = [];
  try {
    for (let offset = 0; offset < legacy.length; offset += 500) {
      const records = await ClubMatch.find({
        status: "completed", mainMatchId: { $in: legacy.slice(offset, offset + 500).map(match => match._id) },
      }).select("mainMatchId").maxTimeMS(QUERY_TIMEOUT).lean();
      ids.push(...records.map(record => String(record.mainMatchId)));
    }
    return { ids, complete: true };
  } catch {
    // Do not publish falsely low Club totals if that database is temporarily
    // unavailable. The authoritative core season recap can still be viewed.
    return { ids, complete: false };
  }
}

async function loadAnnualAwards(players, matches, now, year) {
  const read = () => Award.find(annualFilter(year)).select("type year month player playerName value metric")
    .maxTimeMS(QUERY_TIMEOUT).lean();
  let persisted = await read();
  const existingTypes = new Set(persisted.map(row => row.type));
  const expected = existingTypes.size === Object.keys(ANNUAL_AWARD_LABELS).length
    ? [] : selectAwards(players, matches, { year });
  if (expected.some(award => !existingTypes.has(award.type))) {
    // The same writer used by history's midnight maintenance worker completes
    // missing awards after a cold start. Only persisted awards are returned.
    await finalizePeriodAwards(players, matches, { year }, new Date(now));
    persisted = await read();
    const finalized = new Set(persisted.map(row => row.type));
    if (expected.some(award => !finalized.has(award.type))) {
      throw new Error("Season honours are still being finalized.");
    }
  }
  return persisted;
}

const sourceKey = "season-source";
const pendingSources = new Map();
async function readSnapshot(year, viewer) {
  return WrappedSnapshot.findOne({ year, viewer }).select("payload").maxTimeMS(QUERY_TIMEOUT).lean();
}
async function saveSnapshot(year, viewer, payload) {
  // Fail explicitly rather than silently truncate a large recap.
  if (BSON.calculateObjectSize({ year, viewer, payload }) > 14 * 1024 * 1024)
    throw new Error("Season snapshot exceeds storage capacity.");
  const filter = { year, viewer };
  await WrappedSnapshot.init();
  try {
    return await WrappedSnapshot.findOneAndUpdate(filter, { $setOnInsert: { ...filter, payload, schemaVersion: 1 } },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }).select("payload").lean();
  } catch (error) {
    if (error?.code !== 11000) throw error;
    const existing = await readSnapshot(year, viewer);
    if (!existing) throw error;
    return existing;
  }
}
async function readSeason(year, now, preview) {
  const matchFilter = dateQuery(year);
  if (preview) matchFilter.date.$lte = new Date(now);
  const [players, matches] = await Promise.all([
    Player.find().select("name position preferredPositions clasicoSide").limit(MAX_PLAYERS + 1).maxTimeMS(QUERY_TIMEOUT).lean(),
    Match.find(matchFilter).select("name date createdAt teamA teamB participants events classification clubFixtureId votingClosed motmWinner")
      .limit(MAX_MATCHES + 1).maxTimeMS(QUERY_TIMEOUT).lean(),
  ]);
  if (players.length > MAX_PLAYERS || matches.length > MAX_MATCHES) throw new Error("Season exceeds recap capacity.");
  const [awards, legacy] = await Promise.all([
    preview ? selectAwards(players, matches, { year }) : loadAnnualAwards(players, matches, now, year),
    confirmedLegacyClubs(matches),
  ]);
  return { players, matches, awards, legacyClubMatchIds: legacy.ids, clubDataComplete: legacy.complete };
}
async function freezeSeason(year, now) {
  if (!validWrappedYear(year) || !Number.isFinite(now) || now < wrappedReleaseAt(year))
    throw new Error("Season recap has not been released.");
  const key = `${workspaceId() || "founding"}:${year}`;
  if (pendingSources.has(key)) return pendingSources.get(key);
  const pending = (async () => {
    const existing = await readSnapshot(year, sourceKey);
    if (existing) return { source: existing.payload, frozen: true };
    const source = await readSeason(year, now, false);
    // Preserve the existing graceful fallback, but never permanently freeze
    // an incomplete Club record; retry whenever storage becomes available.
    if (!source.clubDataComplete) return { source, frozen: false };
    const saved = await saveSnapshot(year, sourceKey, source);
    return { source: saved.payload, frozen: true };
  })().finally(() => pendingSources.delete(key));
  pendingSources.set(key, pending);
  return pending;
}
export async function freezeLatestWrappedSeason(now = Date.now()) {
  const year = latestWrappedYear(now);
  if (now < wrappedReleaseAt(year)) return;
  await freezeSeason(year, now);
}
export async function loadWrappedRecap({ playerId, now, year = WRAPPED_YEAR, preview = false }) {
  if (!validWrappedYear(year) || !Number.isFinite(now) ||
      (preview ? year !== seasonYear(now) || now >= wrappedReleaseAt(year) : now < wrappedReleaseAt(year)))
    throw new Error("Season recap has not been released.");
  if (preview) {
    const source = await readSeason(year, now, true);
    return buildWrappedRecap({ ...source, year, playerId, preview: true });
  }
  const viewer = playerId == null ? "community" : `player:${String(playerId)}`;
  const existing = await readSnapshot(year, viewer);
  if (existing) return existing.payload;
  const { source, frozen } = await freezeSeason(year, now);
  const recap = buildWrappedRecap({ ...source, year, playerId });
  if (!frozen) return recap;
  return (await saveSnapshot(year, viewer, recap)).payload;
}

// Dependency injection is for isolated tests only; the mounted router always
// uses server Date.now and the authenticated, scoped matchday user.
export function createWrappedRouter({ now = () => Date.now(), load = loadWrappedRecap } = {}) {
  const router = express.Router();
  router.use((_req, res, next) => { res.set("Cache-Control", "private, no-store"); next(); });
  router.get(["/", "/archive/:year"], requireAuth, async (req, res, next) => {
    if (membershipRosterRequired() && !communitiesEnabled()) {
      return res.status(503).json({ message: "Community access is temporarily unavailable." });
    }
    const instant = wrappedReleaseStatus(now()).serverNow;
    const requested = req.params.year === undefined ? undefined : Number(req.params.year);
    const admin = canPreviewWrapped(req);
    const current = seasonYear(instant);
    if (requested !== undefined && (!validWrappedYear(requested) || String(requested) !== req.params.year || requested > current))
      return res.status(400).json({ message: "Choose a valid Wrapped season." });
    const status = wrappedReleaseStatus(instant, requested);
    const preview = !status.revealed && status.year === seasonYear(status.serverNow) && admin;
    if (!status.revealed && !preview) return res.json(status);
    try {
      const recap = await load({ playerId: req.user.playerProfile || null, now: status.serverNow, year: status.year, ...(preview ? { preview: true } : {}) });
      // The public release state stays false for the preview account too.
      // No query parameter can grant access, select a player or change time.
      const latest = latestWrappedYear(status.serverNow);
      const availableYears = Array.from({ length: Math.max(0, latest - WRAPPED_YEAR + 1) }, (_, i) => latest - i);
      const activeYear = seasonYear(status.serverNow);
      if (admin && validWrappedYear(activeYear) && activeYear > latest) availableYears.unshift(activeYear);
      return res.json({ ...recap, ...status, availableYears, ...(preview ? { preview: true } : {}) });
    } catch (error) {
      return next(error);
    }
  });
  return router;
}

export default createWrappedRouter();
