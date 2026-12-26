import mongoose from "mongoose";
import User from "../models/User.js";
import Player from "../models/Player.js";
import { AccessError } from "../../packages/data/community-store.ts";
import { communityStore, synchronizeCommunityIdentity, verifiedCommunityIdentity, foundingCommunityId, foundingRosterName } from "./communityPlatform.js";
import { inWorkspace, readyWorkspace, workspaceCollection, workspaceId } from "../config/workspaceModels.js";
import { getClubsConnection } from "../config/clubsDatabase.js";
import { communityPlayerId, importWorkspaceRecords } from "./workspaceRecords.js";

export async function initializeWorkspace() {
  const baseClubs = getClubsConnection();
  const [core] = await Promise.all([
    readyWorkspace(mongoose.connection),
    baseClubs.readyState === 1 && readyWorkspace(baseClubs),
  ]);
  return core;
}

export async function forMatchdayWorkspaces(operation) {
  await operation();
  if (!mongoose.connection.db) return;
  const workspaces = mongoose.connection.db.collection("platform_registry_workspaceActivity");
  for await (const { _id } of workspaces.find({}, { projection: { _id: 1 } })) {
    try { await withActiveWorkspace(_id, operation); }
    catch (error) {
      if (!(error instanceof AccessError)) console.error("Community maintenance failed.", { errorName: error?.name || "Error" });
    }
  }
}

export async function withActiveWorkspace(id, operation) {
  const release = await communityStore().acquireWorkspaceLease(id);
  try { return await inWorkspace(id, operation); }
  finally { await release(); }
}

export async function memberRosterIds() {
  const id = workspaceId();
  if (!id) return new Set((await User.distinct("playerProfile", { playerProfile: { $ne: null } })).map(String));

  const db = mongoose.connection.db;
  const rows = await db.collection("platform_football_memberships").aggregate([
    { $match: { communityId: id } },
    { $lookup: { from: "platform_registry_accounts", localField: "accountId", foreignField: "_id", as: "account" } },
    { $unwind: "$account" },
    { $lookup: { from: "platform_football_communityPlayers", localField: "account.globalPlayerId",
      foreignField: "globalPlayerId", pipeline: [{ $match: { communityId: id } }], as: "player" } },
    { $unwind: "$player" },
    { $project: { _id: "$player._id" } },
  ]).toArray();
  return new Set(rows.map(row => String(communityPlayerId(row._id))));
}

async function memberUser(user, membership, profile) {
  const playerId = communityPlayerId(membership.playerId);
  await Player.updateOne({ _id: playerId }, { $setOnInsert: { name: profile.displayName || user.name } },
    { upsert: true, timestamps: false });
  const current = await User.findById(user._id);
  const isManager = ["owner", "admin"].includes(membership.role);
  const role = isManager ? "admin" : membership.role === "staff" || current?.role === "editor" ? "editor" : "viewer";
  const name = profile.displayName || user.name;
  if (current && current.role === role && current.name === name && current.email === user.email &&
      current.profileImage === user.profileImage && String(current.playerProfile) === String(playerId)) return current;
  return User.findOneAndUpdate({ _id: user._id }, {
    $set: { firebaseUid: user.firebaseUid, email: user.email, name, profileImage: user.profileImage,
      role, playerProfile: playerId },
  }, { upsert: true, returnDocument: "after", setDefaultsOnInsert: true });
}

export async function withCommunityWorkspace(req, res, next) {
  const id = req.params.workspaceId;
  if (!verifiedCommunityIdentity(req) || !/^[a-f0-9]{64}$/.test(id) || id === foundingCommunityId) {
    return res.status(404).json({ message: "This community is unavailable." });
  }
  const rootUser = req.user;
  const platform = communityStore();
  const account = await platform.accountBySubject(req.firebaseUser.uid) || (await synchronizeCommunityIdentity(req)).account;
  let membership;
  try { membership = await platform.openCommunity(account, id); }
  catch (error) {
    if (error instanceof AccessError) return res.status(404).json({ message: "This community is unavailable." });
    throw error;
  }
  if (!membership.playerId) return res.status(403).json({ message: "Your community player is unavailable." });
  const profile = await platform.profile(account);
  if (!profile?.username || !profile.displayName) return res.status(409).json({ message: "Choose a player name and Ballers ID first." });
  // The stream handlers only read after workspace initialization. An open
  // event stream must not keep a single-member community alive indefinitely.
  const requestPath = req.path.toLowerCase().replace(/\/+$/, "");
  const streaming = ["GET", "HEAD"].includes(req.method) &&
    (["/chat/stream", "/live/account", "/live/profile-updates"].includes(requestPath) ||
      /^\/world\/room\/[a-f0-9-]{36}\/stream$/.test(requestPath));
  let release;
  try { release = await platform.acquireWorkspaceLease(id); }
  catch (error) {
    if (error instanceof AccessError) return res.status(404).json({ message: "This community is unavailable." });
    throw error;
  }
  return inWorkspace(id, async () => {
    let handedOff = false;
    try {
      const connection = await initializeWorkspace();
      await importWorkspaceRecords(id, connection);
      req.platformUser = rootUser;
      req.community = membership;
      req.user = await memberUser(rootUser, membership, profile);

      if (res.destroyed) return;
      if (!streaming) {
        const finish = finished => void release(finished).catch(() => console.error("Community workspace lease release failed."));
        res.once("finish", () => finish(true));
        res.once("close", () => { if (!res.writableFinished) finish(false); });
        handedOff = true;
      }
      next();
    } finally {
      if (!handedOff) await release();
    }
  });
}

export async function updateWorkspaceProfile(account, patch, req) {
  const platform = communityStore();
  if (!patch.displayName) return platform.updateProfile(account, patch);
  const founding = await platform.foundingMembership(account);
  const name = patch.displayName;
  const db = mongoose.connection.db;
  return mongoose.connection.getClient().withSession(session => session.withTransaction(async () => {
    const rootPlayer = req.user.playerProfile;
    if (rootPlayer && founding?.legacyPlayerId === String(rootPlayer)) {
      const links = await User.find({ playerProfile: rootPlayer }).select("_id").limit(2).session(session).lean();
      if (links.length === 1 && String(links[0]._id) === String(req.user._id)) {
        await Player.updateOne({ _id: rootPlayer }, { $set: { name: await foundingRosterName(name, rootPlayer, session) } }, { session });
      }
    }
    const memberships = db.collection("platform_football_communityPlayers").find({ globalPlayerId: account.globalPlayerId,
      communityId: { $ne: foundingCommunityId } }, { session });
    for await (const membership of memberships) {
      if (!await platform.lockActiveCommunity(membership.communityId, session)) continue;
      await db.collection(workspaceCollection(membership.communityId, "players")).updateOne(
        { _id: communityPlayerId(membership._id) }, { $set: { name, updatedAt: new Date() } }, { session },
      );
    }
    return platform.updateProfile(account, patch, session);
  }));
}
