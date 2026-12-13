import mongoose from "mongoose";
import { getClubsConnection } from "../config/clubsDatabase.js";
import { workspaceCollection } from "../config/workspaceModels.js";
import { communitiesEnabled, communityStore, foundingCommunityId } from "./communityPlatform.js";
import { invalidateWorkspaceRecords } from "./workspaceRecords.js";

export async function purgeWorkspaceCollections(core, clubs, id) {
  if (!core || !clubs || !/^[a-f0-9]{64}$/.test(id) || id === foundingCommunityId) {
    throw new Error("Community cleanup requires both workspace databases and a custom community.");
  }
  const namespace = new RegExp("^" + workspaceCollection(id, ""));
  for (const db of new Set([core, clubs])) {
    const collections = await db.listCollections({ name: namespace }, { nameOnly: true }).toArray();
    for (const { name } of collections) {
      try { await db.dropCollection(name); }
      catch (error) { if (error?.code !== 26) throw error; }
    }
  }
  invalidateWorkspaceRecords(id);
}

export async function pruneExpiredChat(db, now = new Date()) {
  const filter = { name: { $in: ["chatmessages", /^community_[a-f0-9]{64}_chatmessages$/] } };
  let removed = 0;
  for await (const { name } of db.listCollections(filter, { nameOnly: true })) {
    const result = await db.collection(name).deleteMany({ expiresAt: { $type: "date", $lte: now } });
    removed += result.deletedCount;
  }
  return removed;
}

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
        console.error("Chat retention sweep failed.", { errorName: error?.name || "Error" });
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
