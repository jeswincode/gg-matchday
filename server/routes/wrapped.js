import express from "express";
import { WRAPPED_RELEASE_AT, WRAPPED_YEAR, wrappedReleaseStatus } from "../../shared/wrappedRelease.js";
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

const annualFilter = {
  year: WRAPPED_YEAR, month: null, type: { $in: Object.keys(ANNUAL_AWARD_LABELS) },
};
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

async function loadAnnualAwards(players, matches, now) {
  const read = () => Award.find(annualFilter).select("type year month player playerName value metric")
    .maxTimeMS(QUERY_TIMEOUT).lean();
  let persisted = await read();
  const existingTypes = new Set(persisted.map(row => row.type));
  const expected = existingTypes.size === Object.keys(ANNUAL_AWARD_LABELS).length
    ? [] : selectAwards(players, matches, { year: WRAPPED_YEAR });
  if (expected.some(award => !existingTypes.has(award.type))) {
    // The same writer used by history's midnight maintenance worker completes
    // missing awards after a cold start. Only persisted awards are returned.
    await finalizePeriodAwards(players, matches, { year: WRAPPED_YEAR }, new Date(now));
    persisted = await read();
    const finalized = new Set(persisted.map(row => row.type));
    if (expected.some(award => !finalized.has(award.type))) {
      throw new Error("Season honours are still being finalized.");
    }
  }
  return persisted;
}

export async function loadWrappedRecap({ playerId, now, preview = false }) {
  // Even a future internal caller cannot enter the award writer with a
  // pre-release timestamp. The private preview is strictly read-only.
  if (!Number.isFinite(now) || (!preview && now < WRAPPED_RELEASE_AT)) {
    throw new Error("Season recap has not been released.");
  }
  const matchFilter = dateQuery(WRAPPED_YEAR);
  if (preview) matchFilter.date.$lte = new Date(now);
  const [players, matches] = await Promise.all([
    Player.find().select("name position preferredPositions clasicoSide").limit(MAX_PLAYERS + 1).maxTimeMS(QUERY_TIMEOUT).lean(),
    Match.find(matchFilter).select("name date createdAt teamA teamB participants events classification clubFixtureId votingClosed motmWinner")
      .limit(MAX_MATCHES + 1).maxTimeMS(QUERY_TIMEOUT).lean(),
  ]);
  // Bound a recap read and fail explicitly; never silently truncate stats.
  if (players.length > MAX_PLAYERS || matches.length > MAX_MATCHES) throw new Error("Season exceeds recap capacity.");
  const [awards, legacy] = await Promise.all([
    // The admin preview computes eligible provisional honours in memory.
    // It NEVER calls the finalization writer or persists an award.
    preview ? selectAwards(players, matches, { year: WRAPPED_YEAR }) : loadAnnualAwards(players, matches, now),
    confirmedLegacyClubs(matches),
  ]);
  return buildWrappedRecap({
    players, matches, awards, playerId, preview,
    legacyClubMatchIds: legacy.ids, clubDataComplete: legacy.complete,
  });
}

// Dependency injection is for isolated tests only; the mounted router always
// uses server Date.now and the authenticated, scoped matchday user.
export function createWrappedRouter({ now = () => Date.now(), load = loadWrappedRecap } = {}) {
  const router = express.Router();
  router.use((_req, res, next) => { res.set("Cache-Control", "private, no-store"); next(); });
  router.get("/", requireAuth, async (req, res, next) => {
    if (membershipRosterRequired() && !communitiesEnabled()) {
      return res.status(503).json({ message: "Community access is temporarily unavailable." });
    }
    const status = wrappedReleaseStatus(now());
    const preview = !status.revealed && canPreviewWrapped(req);
    if (!status.revealed && !preview) return res.json(status);
    try {
      const recap = await load({ playerId: req.user.playerProfile || null, now: status.serverNow, ...(preview ? { preview: true } : {}) });
      // The public release state stays false for the preview account too.
      // No query parameter can grant access, select a player or change time.
      return res.json({ ...recap, ...status, ...(preview ? { preview: true } : {}) });
    } catch (error) {
      return next(error);
    }
  });
  return router;
}

export default createWrappedRouter();
