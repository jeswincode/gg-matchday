import { finishCorrection } from "./clubCorrections.js";
import ClubMatch from "../models/clubs/ClubMatch.js";
import Match from "../models/Match.js";
import ClubSyncJob from "../models/ClubSyncJob.js";
import { getClubsWorkspaceConnection } from "../config/clubsDatabase.js";
import { syncClubStatsForMatch, rebuildClubPlayerStats } from "./clubsMatchSync.js";
import { settleClubMatchRewards, reconcileVote } from "./clubsMatchSettlement.js";
import { settleClubMatchBets } from "./clubsBetting.js";
import { settleCreditBets } from "./clubCreditBetting.js";
import { recordProviderObservation } from "./providerHealth.js";

export const CLUB_SYNC_RETRY_BASE_MS = 30_000;
export const CLUB_SYNC_RETRY_MAX_MS = 60 * 60_000;
export const CLUB_SYNC_LOCK_MS = 2 * 60_000;

export function clubsIntegrationConfigured() {
  return Boolean(String(process.env.CLUBS_MONGODB_URI || "").trim());
}

export function clubSyncBackoffMs(attempts) {
  const exponent = Math.max(0, Math.min(8, Number(attempts || 1) - 1));
  return Math.min(CLUB_SYNC_RETRY_MAX_MS, CLUB_SYNC_RETRY_BASE_MS * (2 ** exponent));
}

async function settleLinkedClubMatches(syncResult) {
  for (const clubMatchId of syncResult?.clubMatchIds || []) {
    const session = await getClubsWorkspaceConnection().startSession();
    try {
      await session.withTransaction(async () => {
        await settleClubMatchRewards({ clubMatchId, session });
        await settleClubMatchBets({ clubMatchId, session });
        await settleCreditBets({ clubMatchId, session });
      });
    } finally {
      await session.endSession();
    }
  }
}

export async function syncMainMatchToClubs(mainMatch) {
  if (!clubsIntegrationConfigured()) {
    recordProviderObservation("clubs.match-sync", { outcome: "not-configured", reasonCode: "not-configured" });
    return { linked: false, clubMatchIds: [], affectedClubIds: [] };
  }

  const startedAt = Date.now();
  try {
    if (getClubsWorkspaceConnection().readyState !== 1) throw new Error("Clubs storage unavailable.");
    const result = await syncClubStatsForMatch(mainMatch);
    if (mainMatch.classification?.clubMatch && !result.linked) throw new Error("Club classification requires review before settlement.");
    await settleLinkedClubMatches(result);
    if (mainMatch.clubSyncPending) await Match.updateOne({ _id: mainMatch._id, updatedAt: mainMatch.updatedAt },
      { $unset: { clubSyncPending: 1 } }, { timestamps: false });
    recordProviderObservation("clubs.match-sync", {
      outcome: "success",
      durationMs: Date.now() - startedAt,
    });
    return result;
  } catch (error) {
    recordProviderObservation("clubs.match-sync", {
      outcome: "failure",
      durationMs: Date.now() - startedAt,
      reasonCode: "provider-error",
    });
    throw error;
  }
}

export async function enqueueClubSyncJob(mainMatchId, lastError = "") {
  if (!clubsIntegrationConfigured() || !mainMatchId) return null;
  const now = new Date();
  try {
    return await ClubSyncJob.findOneAndUpdate(
      // A new vote or an admin retry may arrive during a match sync. Do not
      // reclaim that worker's unexpired lease or run settlement concurrently.
      { mainMatchId, $or: [{ status: { $ne: "processing" } }, { lockedUntil: { $lte: now } }] },
      {
        $set: {
          status: "pending",
          nextAttemptAt: now,
          lockedUntil: null,
          lastError: String(lastError || "").slice(0, 1000),
          completedAt: null,
        },
        $setOnInsert: { mainMatchId, attempts: 0 },
      },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true },
    );
  } catch (error) {
    // The unique mainMatchId index is the final arbiter when an active job
    // excluded by the filter already exists, or two enqueues race.
    if (error?.code !== 11000) throw error;
    const existing = await ClubSyncJob.findOne({ mainMatchId });
    if (!existing) throw error;
    return existing;
  }
}

// Call only after an authoritative Match has been committed with its durable
// clubSyncPending / clubVotePending flag or correction intent. The job lives in
// the separate Clubs database, which may fail immediately after that commit.
// The worker discovers these flags when it can access Clubs again; don't tell
// the caller that the already-recorded Match failed and invite a duplicate.
export async function enqueueClubSyncJobForOutbox(mainMatchId, lastError = "") {
  try {
    if (getClubsWorkspaceConnection().readyState !== 1) return null;
    return await enqueueClubSyncJob(mainMatchId, lastError);
  } catch (error) {
    console.error("Clubs queue unavailable; core sync intent retained.", {
      mainMatchId: String(mainMatchId),
      errorName: error?.name || "Error",
    });
    return null;
  }
}

export async function completeClubSyncJob(mainMatchId, claim) {
  await ClubSyncJob.updateOne(
    { mainMatchId, ...(claim && { status: "processing", attempts: claim.attempts }) },
    { $set: { status: "completed", lockedUntil: null, lastError: "", completedAt: new Date() } },
  );
}

async function claimClubSyncJob(job) {
  const now = new Date();
  return ClubSyncJob.findOneAndUpdate(
    {
      _id: job._id,
      $or: [
        { status: "pending", nextAttemptAt: { $lte: now } },
        { status: "processing", lockedUntil: { $lte: now } },
      ],
    },
    {
      $set: { status: "processing", lockedUntil: new Date(now.getTime() + CLUB_SYNC_LOCK_MS) },
      $inc: { attempts: 1 },
    },
    { returnDocument: "after" },
  );
}

export async function processClubSyncJob(job) {
  if (!clubsIntegrationConfigured()) return { skipped: true };
  const claimed = await claimClubSyncJob(job);
  if (!claimed) return { claimed: false };

  try {
    const mainMatch = await Match.findById(claimed.mainMatchId).select("+correction").lean();
    if (mainMatch?.correction) {
      await finishCorrection(mainMatch._id);
      await completeClubSyncJob(mainMatch._id, claimed);
      return { completed: true };
    }
    if (!mainMatch) {
      await completeClubSyncJob(claimed.mainMatchId, claimed);
      return { completed: true, missingMatch: true };
    }
    const result = mainMatch.clubVotePending && !mainMatch.clubSyncPending
      ? await syncFinalizedVote(mainMatch) : await syncMainMatchToClubs(mainMatch);
    if (mainMatch.clubVotePending && mainMatch.clubSyncPending) await syncFinalizedVote(mainMatch);
    await completeClubSyncJob(claimed.mainMatchId, claimed);
    return { completed: true, result };
  } catch (error) {
    await ClubSyncJob.updateOne(
      { _id: claimed._id, status: "processing", attempts: claimed.attempts },
      {
        $set: {
          status: "pending",
          lockedUntil: null,
          nextAttemptAt: new Date(Date.now() + clubSyncBackoffMs(claimed.attempts)),
          lastError: String(error?.message || error || "Unknown Clubs sync failure").slice(0, 1000),
        },
      },
    );
    console.error("Clubs sync job failed.", {
      mainMatchId: String(claimed.mainMatchId),
      errorName: error?.name || "Error",
    });
    return { completed: false, error: error?.message || String(error) };
  }
}

// Outbox flags are written with the authoritative core document, even during a Clubs outage.
async function syncFinalizedVote(match) {
  const fixture = await ClubMatch.findOne({ mainMatchId: match._id, status: "completed" }).lean();
  if (fixture) {
    await getClubsWorkspaceConnection().transaction(session => reconcileVote(match, fixture, session));
    for (const id of [fixture.clubAId, fixture.clubBId]) await rebuildClubPlayerStats(id);
  } else if (match.classification?.clubMatch || match.clubFixtureId) {
    throw new Error("Awaiting the linked club fixture.");
  }
  await Match.updateOne({ _id: match._id, voteVersion: match.voteVersion }, { $unset: { clubVotePending: 1 } }, { timestamps: false });
  return { linked: Boolean(fixture) };
}

export async function dispatchVoteSync(mainMatchId) {
  if (getClubsWorkspaceConnection().readyState !== 1) return;
  const job = await enqueueClubSyncJob(mainMatchId);
  if (job) await processClubSyncJob(job);
}

export async function retryPendingClubSyncJobs({ limit = 10 } = {}) {
  if (!clubsIntegrationConfigured()) return { attempted: 0, completed: 0 };
  // A row already queued (including long-backoff or processing jobs) must
  // not consume the discovery budget for other committed core intents.
  const pending = Match.find({ $or: [{ clubVotePending: true }, { clubSyncPending: true }, { "correction.version": { $exists: true } }] })
    .select("_id").sort({ _id: 1 }).lean().cursor();
  let discovered = 0;
  let batch = [];
  async function discoverBatch() {
    const existing = await ClubSyncJob.find({ mainMatchId: { $in: batch } }).select("mainMatchId status").lean();
    const byId = new Map(existing.map(job => [String(job.mainMatchId), job.status]));
    for (const id of batch) {
      const status = byId.get(String(id));
      if (!status || status === "completed") {
        await enqueueClubSyncJob(id);
        if (++discovered >= limit) break;
      }
    }
    batch = [];
  }
  try {
    for await (const row of pending) {
      batch.push(row._id);
      // Queue metadata is fetched in batches across the two databases.
      if (batch.length === 100) {
        await discoverBatch();
        if (discovered >= limit) break;
      }
    }
    if (batch.length && discovered < limit) await discoverBatch();
  } finally {
    await pending.close();
  }
  // Discovery may have enqueued jobs with a newer nextAttemptAt.
  const now = new Date();
  const jobs = await ClubSyncJob.find({
    $or: [
      { status: "pending", nextAttemptAt: { $lte: now } },
      { status: "processing", lockedUntil: { $lte: now } },
    ],
  }).sort({ nextAttemptAt: 1, createdAt: 1 }).limit(limit).lean();

  let completed = 0;
  for (const job of jobs) {
    const result = await processClubSyncJob(job);
    if (result.completed) completed += 1;
  }
  return { attempted: jobs.length, completed };
}

export function startClubSyncWorker(intervalMs = CLUB_SYNC_RETRY_BASE_MS, workspaces = task => task()) {
  if (!clubsIntegrationConfigured()) return () => {};
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    try { await workspaces(() => retryPendingClubSyncJobs()); }
    catch (error) { console.error("Clubs sync worker failed.", { errorName: error?.name || "Error" }); }
    finally { running = false; }
  };
  run();
  const timer = setInterval(run, intervalMs);
  timer.unref?.();
  return () => clearInterval(timer);
}
