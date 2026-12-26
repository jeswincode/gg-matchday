import assert from "node:assert/strict";
import { once } from "node:events";
import { test, mock } from "node:test";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import * as release from "../shared/wrappedRelease.js";

test("real Wrapped API authorizes scoped members, finalizes honours once at release and keeps workspaces separate", { timeout: 120_000 }, async t => {
  process.env.NODE_ENV = "test";
  process.env.V42_COMMUNITIES = "true";
  process.env.E2E_TEST_AUTH_SECRET = "local-wrapped-test-only";
  let instant = release.WRAPPED_RELEASE_AT - 1;
  // Override the release clock inside this isolated test process only. No
  // query/header/production configuration can change the server's release.
  mock.module("../shared/wrappedRelease.js", {
    namedExports: { ...release, wrappedReleaseStatus: (_now, year) => release.wrappedReleaseStatus(instant, year) },
  });
  const mongo = await MongoMemoryReplSet.create({ binary: { version: "8.2.6" }, replSet: { count: 1 } });
  let server;
  const { connectClubsDatabase, disconnectClubsDatabase } = await import("../server/config/clubsDatabase.js");
  t.after(async () => {
    if (server?.listening) {
      server.closeAllConnections();
      server.close();
      await once(server, "close");
    }
    await Promise.allSettled([mongoose.disconnect(), disconnectClubsDatabase()]);
    await mongo.stop();
  });
  await mongoose.connect(mongo.getUri("wrapped-core-test"));
  process.env.CLUBS_MONGODB_URI = mongo.getUri("wrapped-clubs-test");
  await connectClubsDatabase();
  const { prepareCommunityPlatform, communityStore } = await import("../server/services/communityPlatform.js");
  const { default: app } = await import("../server/app.js");
  const { loadWrappedRecap } = await import("../server/routes/wrapped.js");
  const { default: Player } = await import("../server/models/Player.js");
  const { default: Match } = await import("../server/models/Match.js");
  const { default: Award } = await import("../server/models/Award.js");
  const { default: ClubMatch } = await import("../server/models/clubs/ClubMatch.js");
  const { inWorkspace } = await import("../server/config/workspaceModels.js");
  const { communityPlayerId } = await import("../server/services/workspaceRecords.js");
  const { defaultBrand } = await import("../packages/branding/identity.ts");
  await prepareCommunityPlatform();
  await Promise.all([Player.init(), Match.init(), Award.init(), ClubMatch.init()]);
  const platform = communityStore();
  const alphaAccount = await platform.account("e2e-test:viewer:unlinked", { username: "wrapalpha", displayName: "Alpha Player" });
  const betaAccount = await platform.account("e2e-test:editor:unlinked", { username: "wrapbeta", displayName: "Beta Player" });
  const alpha = await platform.createCommunity(alphaAccount, defaultBrand("Alpha Ground"), "wrappeda");
  const beta = await platform.createCommunity(betaAccount, defaultBrand("Beta Ground"), "wrappedb");
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const origin = "http://127.0.0.1:" + server.address().port + "/api";
  const get = async (path, role = null) => {
    const response = await fetch(origin + path, {
      headers: role ? { "X-E2E-Test-Token": process.env.E2E_TEST_AUTH_SECRET, "X-E2E-Test-Role": role } : {},
    });
    return { status: response.status, cache: response.headers.get("Cache-Control"), data: await response.json() };
  };
  const path = workspace => "/workspaces/" + workspace.id + "/wrapped";
  assert.equal((await get("/wrapped")).status, 401);
  assert.equal((await get("/wrapped", "viewer")).status, 403);
  assert.equal((await get(path(alpha), "editor")).status, 404);
  const preAlpha = await get(path(alpha) + "?now=9999999999999&year=2027&playerId=wrong", "viewer");
  const preBeta = await get(path(beta), "editor");
  for (const pre of [preAlpha, preBeta]) {
    assert.equal(pre.status, 200);
    assert.equal(pre.cache, "private, no-store");
    assert.deepEqual(pre.data, release.wrappedReleaseStatus(instant));
  }
  const alphaPlayerId = communityPlayerId(alpha.playerId);
  const betaPlayerId = communityPlayerId(beta.playerId);
  const rootPlayer = await Player.create({ name: "Founding Player" });
  const rootOpponent = await Player.create({ name: "Founding Opponent" });

  const seedMatch = (a, b, date, classification) => ({
    name: classification ? "Wrapped recognition fixture" : "Clubs",
    date, teamA: { label: "A", score: 99 }, teamB: { label: "B", score: 99 },
    participants: [
      { player: a, team: "A", rating: 9, defensivePerformance: 8 },
      { player: b, team: "B", rating: 6, defensivePerformance: 6, ownGoals: 1 },
    ],
    events: [{ player: a, type: "goal" }],
    ...(classification ? { classification } : {}),
  });
  await Match.create(seedMatch(rootPlayer._id, rootOpponent._id, new Date("2026-01-02T12:00:00Z"),
    { clubMatch: false, clasico: false }));
  await inWorkspace(alpha.id, async () => {
    const teammate = await Player.create({ name: "Alpha Opponent" });
    const dates = Array.from({ length: 5 }, (_, index) => new Date(Date.UTC(2026, 5, index + 1, 12)));
    for (const date of dates) {
      await Match.create(seedMatch(alphaPlayerId, teammate._id, date, { clubMatch: true, clasico: true }));
    }
    const oldClubMatch = await Match.create(seedMatch(alphaPlayerId, teammate._id, new Date("2026-11-02T12:00:00Z")));
    await ClubMatch.create({
      clubAId: new mongoose.Types.ObjectId(), clubBId: new mongoose.Types.ObjectId(),
      scheduledAt: oldClubMatch.date, source: "unbooked", status: "completed", mainMatchId: oldClubMatch._id,
    });
    // January 1 IST belongs to 2027 and must never leak into the 2026 recap.
    await Match.create(seedMatch(alphaPlayerId, teammate._id, new Date(release.WRAPPED_RELEASE_AT),
      { clubMatch: false, clasico: false }));
    assert.equal(await Award.countDocuments(), 0);
  });
  await inWorkspace(beta.id, async () => {
    const opponent = await Player.create({ name: "Beta Opponent" });
    await Match.create(seedMatch(betaPlayerId, opponent._id, new Date("2026-08-01T12:00:00Z"),
      { clubMatch: false, clasico: false }));
    assert.equal(await Award.countDocuments(), 0);
  });
  assert.equal((await get(path(alpha), "viewer")).data.revealed, false);
  await inWorkspace(alpha.id, async () => {
    const preview = await loadWrappedRecap({ playerId: alphaPlayerId, now: instant, preview: true });
    assert.equal(preview.community.matches, 6);
    assert.ok(preview.community.awards.length > 0);
    assert.ok(preview.community.awards.every(award => award.provisional === true));
    assert.equal(await Award.countDocuments(), 0, "pre-release preview must never write any awards");
  });

  instant = release.WRAPPED_RELEASE_AT;
  const metadata = await get(path(alpha) + "?availability=1", "viewer");
  assert.equal(metadata.status, 200);
  assert.equal(metadata.data.availability, true);
  assert.equal(metadata.data.community, undefined);
  await inWorkspace(alpha.id, async () => assert.equal(await Award.countDocuments(), 0, "availability must not finalize awards"));
  const [one, two] = await Promise.all([get(path(alpha), "viewer"), get(path(alpha), "viewer")]);
  for (const result of [one, two]) {
    assert.equal(result.status, 200);
    assert.equal(result.cache, "private, no-store");
    assert.equal(result.data.revealed, true);
    assert.equal(result.data.community.matches, 6);
    assert.equal(result.data.community.goals, 12);
    assert.equal(result.data.community.clubMatches, 6);
    assert.equal(result.data.community.clasicoMatches, 5);
    assert.equal(result.data.community.dualMatches, 5);
    assert.equal(result.data.personal.name, "Alpha Player");
    assert.equal(result.data.personal.matches, 6);
    assert.ok(result.data.community.awards.length > 0);
    assert.ok(result.data.slides.length <= 20);
  }
  await inWorkspace(alpha.id, async () => {
    const count = await Award.countDocuments({ year: 2026, month: null });
    assert.equal(count, one.data.community.awards.length);
    assert.equal(await Award.countDocuments({ year: 2027 }), 0);
  });
  const other = await get(path(beta), "editor");
  assert.equal(other.status, 200);
  assert.equal(other.data.community.matches, 1);
  assert.equal(other.data.personal.name, "Beta Player");
  assert.deepEqual(other.data.community.awards, []);
  assert.doesNotMatch(JSON.stringify(other.data), /Alpha Player/);
  assert.equal((await get(path(alpha), "editor")).status, 404);
  const founding = await get("/wrapped", "admin");
  assert.equal(founding.status, 200);
  assert.equal(founding.data.community.matches, 1);
  assert.equal(founding.data.personal, null);
  assert.doesNotMatch(JSON.stringify(founding.data), /Alpha Player|Beta Player/);
  assert.equal(await Award.countDocuments({ year: 2026 }), 0);

  await inWorkspace(alpha.id, async () => {
    const correction = await Match.findOne({ date: { $lt: new Date(release.WRAPPED_RELEASE_AT) } }).lean();
    // A later correction is reflected by the next request, with no persisted
    // duplicate Wrapped. Existing finalized annual honours remain historical.
    await Match.updateOne({ _id: correction._id }, { $set: { events: [] } });
    const corrected = await loadWrappedRecap({ playerId: alphaPlayerId, year: 2026, now: instant });
    assert.equal(corrected.community.goals, 11);
    assert.equal(corrected.personal.goals, 5);
    assert.deepEqual(corrected.community.awards, one.data.community.awards);
  });
  instant = Date.parse("2027-12-31T18:29:59.999Z");
  const locked = await get(path(alpha) + "/archive/2027?playerId=" + betaPlayerId, "viewer");
  assert.equal(locked.data.revealed, false);
  assert.equal(locked.data.community, undefined);
  assert.equal((await get(path(alpha) + "/archive/2028", "viewer")).status, 400);
  instant++;
  const newYear = await get(path(alpha), "viewer");
  assert.equal(newYear.status, 200);
  assert.equal(newYear.data.year, 2027);
  assert.equal(newYear.data.community.matches, 1);
  assert.deepEqual(newYear.data.availableYears, [2027, 2026]);
  assert.equal(newYear.data.keepsake[0].value, "2027");
  assert.equal(newYear.data.keepsake.at(-1).value, "2028");
  const old = await get(path(alpha) + "/archive/2026?playerId=" + betaPlayerId, "viewer");
  assert.equal(old.status, 200);
  assert.equal(old.data.community.matches, 6);
  assert.equal(old.data.community.goals, 11);
  assert.equal(old.data.personal.goals, 5);
  assert.equal(old.data.personal.name, "Alpha Player");
  assert.deepEqual(old.data.community.awards, one.data.community.awards);
  assert.equal((await get(path(alpha) + "/archive/2026", "editor")).status, 404);
  const otherArchive = await get(path(beta) + "/archive/2026", "editor");
  assert.equal(otherArchive.data.personal.name, "Beta Player");
  assert.equal(otherArchive.data.community.matches, 1);
  assert.doesNotMatch(JSON.stringify(otherArchive.data), /Alpha Player/);
  const collections = await mongoose.connection.db.listCollections({}, { nameOnly: true }).toArray();
  assert.ok(collections.every(c => !/wrappedsnapshots/i.test(c.name)), "no duplicate Wrapped collection");
});
