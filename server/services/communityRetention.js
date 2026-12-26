import mongoose from "mongoose";
import { getClubsConnection } from "../config/clubsDatabase.js";
import { workspaceCollection } from "../config/workspaceModels.js";
import { communitiesEnabled, communityStore, foundingCommunityId } from "./communityPlatform.js";
import { invalidateWorkspaceRecords } from "./workspaceRecords.js";

export async function purgeWorkspaceCollections(core, clubs, id) {
  if (!core || !clubs || !/^[a-f0-9]{64}$/.test(id) || id === foundingCommunityId) {
    throw new Error("Community cleanup requires both workspace databases and a custom community.");
  }
  const namespace = workspaceCollection(id, "");
  for (const db of new Set([core, clubs])) {
    const collections = db.listCollections({}, { nameOnly: true, authorizedCollections: true });
    for await (const { name } of collections) {
      if (!name.startsWith(namespace)) continue;
      try { await db.dropCollection(name); }
      catch (error) { if (error?.code !== 26) throw error; }
    }
  }
  invalidateWorkspaceRecords(id);
}

async function pruneExpiredScopedRecords(db, collection, now) {
  const expired = { expiresAt: { $type: "date", $lte: now } };
  const remove = async name => (await db.collection(name).deleteMany(expired)).deletedCount;
  let removed = await remove(collection);
  const active = db.collection("platform_registry_workspaceActivity").find({}, { projection: { _id: 1 } });
  for await (const { _id } of active) {
    if (typeof _id === "string" && /^[a-f0-9]{64}$/.test(_id) && _id !== foundingCommunityId) {
      removed += await remove(workspaceCollection(_id, collection));
    }
  }
  return removed;
}

export const pruneExpiredChat = (db, now = new Date()) => pruneExpiredScopedRecords(db, "chatmessages", now);
// TTL normally removes the sessions automatically. Keep the same scoped
// fallback as chat for deployments where automatic index creation is disabled.
export const pruneExpiredGameRuns = (db, now = new Date()) => pruneExpiredScopedRecords(db, "game_run_sessions", now);
export const pruneExpiredWorldSessions = (db, now = new Date()) => pruneExpiredScopedRecords(db, "world_room_sessions", now);

export function startCommunityRetentionWorker(intervalMs = 15 * 60_000) {
  const clubs = getClubsConnection();
  let running = false;
  const run = async () => {
    if (running || mongoose.connection.readyState !== 1) return;
    running = true;
    try {
      try {
        const removed = await pruneExpiredChat(mongoose.connection.db);
        if (removed) console.log("Expired chat messages removed from MongoDB.", { removed });
      } catch (error) {
        console.error("Chat retention sweep failed.", {
          errorName: error?.name || "Error", code: error?.code, codeName: error?.codeName,
        });
      }
      try {
        const removed = await pruneExpiredGameRuns(mongoose.connection.db);
        if (removed) console.log("Expired game verification sessions removed.", { removed });
      } catch (error) {
        console.error("Game session retention sweep failed.", { errorName: error?.name || "Error" });
      }
      try {
        const removed = await pruneExpiredWorldSessions(mongoose.connection.db);
        if (removed) console.log("Expired World presence sessions removed.", { removed });
      } catch (error) {
        console.error("World session retention sweep failed.", {
          errorName: error?.name || "Error", code: error?.code, codeName: error?.codeName,
        });
      }
      if (!communitiesEnabled() || clubs.readyState !== 1) return;
      const removed = await communityStore().sweepSoloCommunities(
        id => purgeWorkspaceCollections(mongoose.connection.db, clubs.db, id),
      );
      if (removed) console.log("Inactive single-member communities removed.", { removed });
    } catch (error) {
      console.error("Community retention sweep failed.", { errorName: error?.name || "Error" });
    } finally {
      running = false;
    }
  };
  void run();
  const timer = setInterval(run, intervalMs);
  timer.unref();
  return timer;
}
