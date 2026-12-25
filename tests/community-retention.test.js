import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { AccessError, CommunityStore, foundingCommunityId } from "../packages/data/community-store.ts";
import { defaultBrand } from "../packages/branding/identity.ts";
import { inWorkspace, readyWorkspace, workspaceCollection } from "../server/config/workspaceModels.js";
import ChatMessage from "../server/models/ChatMessage.js";
import { pruneExpiredChat, pruneExpiredGameRuns, purgeWorkspaceCollections } from "../server/services/communityRetention.js";

const day = 24 * 60 * 60 * 1000;
const scopedTables = ["memberships", "communityPlayers", "joinRequests", "invitations", "settings",
  "ownershipAudit", "matches", "matchAudit", "motmVotes"];
let replica, core, clubs, registry, football, store, owner, joiner;
const purge = id => purgeWorkspaceCollections(core, clubs, id);

before(async () => {
  replica = await MongoMemoryReplSet.create({
    binary: { version: "8.2.6" },
    replSet: { count: 1 },
    instanceOpts: [{ launchTimeout: 30_000, args: ["--setParameter", "ttlMonitorSleepSecs=1"] }],
  });
  await mongoose.connect(replica.getUri("retention_core"));
  core = mongoose.connection.db;
  const client = mongoose.connection.getClient();
  clubs = client.db("retention_clubs");
  const location = prefix => ({ client, db: { collection: name => core.collection(prefix + name) } });
  registry = location("platform_registry_").db;
  const primary = location("platform_football_");
  football = primary.db;
  store = new CommunityStore(location("platform_registry_"), new Map([["primary", primary]]), "primary");
  await store.initialize();
  owner = await store.account("test-community-owner", { displayName: "Owner" });
  joiner = await store.account("test-community-joiner", { displayName: "New member" });
});

after(async () => {
  await mongoose.disconnect();
  await replica?.stop();
});

test("the sweep deletes a solo community at 24 hours and preserves other communities and identities", async () => {
  const { id } = await store.createCommunity(owner, defaultBrand("Retiring ground"), "expired21");
  const { id: retained } = await store.createCommunity(owner, defaultBrand("Active ground"), "retained23");
  const { id: legacy } = await store.createCommunity(owner, defaultBrand("Existing ground"), "legacy142");
  await registry.collection("communities").updateOne({ _id: retained }, { $set: { soloSince: new Date(Date.now() - 2 * day) } });
  const { token } = await store.invite(owner, retained);
  await store.redeem(joiner, retained, token);
  const when = new Date();
  await registry.collection("communities").updateOne({ _id: id }, { $set: { soloSince: new Date(when - day) } });
  await registry.collection("communities").updateOne({ _id: legacy }, { $unset: { soloSince: "" } });
  await registry.collection("communities").updateOne({ _id: foundingCommunityId }, { $set: { soloSince: new Date(when - 2 * day) } });
  await registry.collection("workspaceActivity").insertOne({ _id: id });
  for (const name of scopedTables.filter(name => !["memberships", "communityPlayers"].includes(name))) {
    await football.collection(name).insertOne({
      _id: id, communityId: id, matchId: "match", accountId: owner._id, status: "pending",
    });
  }
  for (const [db, name] of [[core, "matches"], [core, "chatmessages"], [clubs, "clubcontracts"], [clubs, "playerwallets"]]) {
    await db.collection(workspaceCollection(id, name)).insertOne({ probe: "purge" });
    await db.collection(workspaceCollection(retained, name)).insertOne({ probe: "keep" });
    await db.collection(name).insertOne({ probe: "unscoped" });
  }

  assert.equal(await store.sweepSoloCommunities(purge, new Date(when - 1)), 0);
  assert.equal(await store.sweepSoloCommunities(purge, when), 1);
  assert.equal(await registry.collection("communities").findOne({ _id: id }), null);
  assert.equal(await registry.collection("communityCreationRequests").findOne({ communityId: id }), null);
  assert.equal(await registry.collection("workspaceActivity").findOne({ _id: id }), null);
  for (const name of scopedTables) {
    assert.equal(await football.collection(name).countDocuments({ communityId: id }), 0, name);
  }
  for (const [db, name] of [[core, "matches"], [core, "chatmessages"], [clubs, "clubcontracts"], [clubs, "playerwallets"]]) {
    assert.equal(await db.listCollections({ name: workspaceCollection(id, name) }).hasNext(), false);
    assert.equal(await db.collection(workspaceCollection(retained, name)).countDocuments({ probe: "keep" }), 1);
    assert.equal(await db.collection(name).countDocuments({ probe: "unscoped" }), 1);
  }
  assert.ok(await registry.collection("communities").findOne({ _id: foundingCommunityId }));
  assert.equal((await registry.collection("communities").findOne({ _id: retained })).soloSince, null);
  assert.equal((await registry.collection("communities").findOne({ _id: legacy })).soloSince.getTime(), when.getTime() - 1);
  assert.ok(await store.profile(owner));
  await assert.rejects(store.openCommunity(owner, id), AccessError);
  const recreated = await store.createCommunity(owner, defaultBrand("Retiring ground"), "expired21");
  assert.notEqual(recreated.id, id);
  assert.equal((await store.createCommunity(owner, defaultBrand("Retiring ground"), "expired21")).id, recreated.id);
});

test("retirement waits for active work, blocks new writes and retries a failed purge", async () => {
  const { id } = await store.createCommunity(owner, defaultBrand("Retry ground"), "pending71");
  await registry.collection("communities").updateOne({ _id: id }, { $set: { soloSince: new Date(Date.now() - day) } });
  const { token } = await store.invite(owner, id);
  const release = await store.acquireWorkspaceLease(id);
  assert.equal(await store.sweepSoloCommunities(purge), 0);
  await assert.rejects(store.acquireWorkspaceLease(id), AccessError);
  await assert.rejects(store.redeem(joiner, id, token), AccessError);
  await release();

  assert.equal(await store.sweepSoloCommunities(() => purgeWorkspaceCollections(core, null, id)), 0);
  assert.ok(await registry.collection("communities").findOne({ _id: id, cleanupStartedAt: { $type: "date" } }));
  const attempts = await Promise.all([store.sweepSoloCommunities(purge), store.sweepSoloCommunities(purge)]);
  assert.equal(attempts.reduce((total, removed) => total + removed, 0), 1);
  assert.equal(await registry.collection("communities").findOne({ _id: id }), null);
});

test("the server deletes expired chat without TTL indexes or collection discovery", async () => {
  const db = mongoose.connection.getClient().db("retention_without_ttl");
  const workspace = "b".repeat(64);
  await db.collection("platform_registry_workspaceActivity").insertOne({ _id: workspace });
  const chats = [db.collection("chatmessages"), db.collection(workspaceCollection(workspace, "chatmessages"))];
  const now = new Date();
  const expired = { text: "Expired", expiresAt: new Date(now - day) };
  for (const chat of chats) {
    await chat.createIndex({ expiresAt: 1 });
    await chat.insertMany([{ ...expired }, { text: "Fresh", expiresAt: new Date(now.getTime() + day) }]);
  }
  const unrelated = db.collection("unrelated_chatmessages");
  await unrelated.insertOne({ ...expired });

  assert.equal(await pruneExpiredChat({ collection: db.collection.bind(db) }, now), 2);
  for (const chat of chats) {
    assert.equal(await chat.countDocuments({ text: "Expired" }), 0);
    assert.equal(await chat.countDocuments({ text: "Fresh" }), 1);
  }
  assert.equal(await unrelated.countDocuments({ text: "Expired" }), 1);
});

test("MongoDB physically removes expired chat documents in founding and community collections", async () => {
  const { id } = await store.createCommunity(owner, defaultBrand("Chat ground"), "ttl-test42");
  const check = async () => {
    await ChatMessage.init();
    const chat = core.collection(ChatMessage.collection.name);
    const indexes = await chat.indexes();
    assert.ok(indexes.some(index => index.key.expiresAt === 1 && index.expireAfterSeconds === 0));
    const fresh = await ChatMessage.create({ name: "TTL test", text: "Still visible", expiresAt: new Date(Date.now() + day) });
    const expired = await ChatMessage.create({ name: "TTL test", text: "Delete from MongoDB", expiresAt: new Date(Date.now() + day) });
    assert.ok(await chat.findOne({ _id: expired._id }));
    await chat.updateOne({ _id: expired._id }, { $set: { expiresAt: new Date(Date.now() - day) } });
    const deadline = Date.now() + 15_000;
    while (await chat.findOne({ _id: expired._id })) {
      assert.ok(Date.now() < deadline, "MongoDB TTL did not delete the expired chat document");
      await delay(200);
    }
    assert.ok(await chat.findOne({ _id: fresh._id }));
  };
  await check();
  await inWorkspace(id, async () => {
    await readyWorkspace(mongoose.connection);
    assert.equal(ChatMessage.collection.name, workspaceCollection(id, "chatmessages"));
    await check();
  });
});

test("expired arcade sessions are swept while reusable high-score records stay intact", async () => {
  const db = mongoose.connection.getClient().db("games_retention_test");
  const workspace = "c".repeat(64);
  const now = new Date();
  await db.collection("platform_registry_workspaceActivity").insertOne({ _id: workspace });
  for (const name of ["game_run_sessions", workspaceCollection(workspace, "game_run_sessions")]) {
    await db.collection(name).insertMany([{ expiresAt: new Date(now - 1) }, { expiresAt: new Date(+now + 60_000) }]);
  }
  await db.collection("game_high_scores").insertOne({ userId: "player", gameId: "inferno-keep-up", score: 1200 });
  assert.equal(await pruneExpiredGameRuns(db, now), 2);
  assert.equal(await db.collection("game_run_sessions").countDocuments(), 1);
  assert.equal(await db.collection(workspaceCollection(workspace, "game_run_sessions")).countDocuments(), 1);
  assert.equal(await db.collection("game_high_scores").countDocuments(), 1);
});
