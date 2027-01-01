import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { COMMUNITY_WORLD_RELEASE_AT } from "../shared/communityWorldRelease.js";

test(
  "World release gate, scoped real-time sessions, district blocks, Club privacy and expiry",
  { timeout: 120_000 },
  async (t) => {
    process.env.NODE_ENV = "test";
    process.env.V42_COMMUNITIES = "true";
    process.env.E2E_TEST_AUTH_SECRET = "world-isolated-fixture-only";
    const mongo = await MongoMemoryReplSet.create({ binary: { version: "8.2.6" }, replSet: { count: 1 } });
    let server, closeWorldRooms;
    const disconnects = [];
    const { connectClubsDatabase, disconnectClubsDatabase } = await import(
      "../server/config/clubsDatabase.js"
    );
    t.after(async () => {
      disconnects.forEach((controller) => controller.abort());
      closeWorldRooms?.();
      if (server?.listening) {
        server.closeAllConnections();
        server.close();
        await once(server, "close");
      }
      await Promise.allSettled([mongoose.disconnect(), disconnectClubsDatabase()]);
      await mongo.stop();
    });
    await mongoose.connect(mongo.getUri("world-core-test"));
    process.env.CLUBS_MONGODB_URI = mongo.getUri("world-clubs-test");
    await connectClubsDatabase();
    const { default: app } = await import("../server/app.js");
    ({ closeWorldRooms } = await import("../server/routes/communityWorld.js"));
    const { prepareCommunityPlatform, communityStore, foundingCommunityId } = await import(
      "../server/services/communityPlatform.js"
    );
    const { inWorkspace, workspaceCollection } = await import("../server/config/workspaceModels.js");
    const { default: User } = await import("../server/models/User.js");
    const { default: Club } = await import("../server/models/clubs/Club.js");
    const { pruneExpiredWorldSessions } = await import("../server/services/communityRetention.js");
    const { defaultBrand } = await import("../packages/branding/identity.ts");
    await prepareCommunityPlatform();
    const platform = communityStore();
    const account = (role, username, displayName) =>
      platform.account("e2e-test:" + role + ":unlinked", { username, displayName });
    const owner = await account("viewer", "worldowner", "Alpha Baller");
    const member = await account("editor", "worldmember", "Beta Baller");
    const outsider = await account("admin", "worldguest", "Gamma Baller");
    const alpha = await platform.createCommunity(owner, defaultBrand("Alpha World"), "worldalpha");
    const beta = await platform.createCommunity(outsider, defaultBrand("Beta World"), "worldbeta");
    const invite = async (guest) => {
      const { token } = await platform.invite(owner, alpha.id);
      await platform.redeem(guest, alpha.id, token);
    };
    await invite(member);

    delete process.env.BALLERS_EARTH;
    delete process.env.BALLERS_EARTH_REVIEWERS;
    let now = COMMUNITY_WORLD_RELEASE_AT - 1;
    t.mock.method(Date, "now", () => now);
    server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    const origin = "http://127.0.0.1:" + server.address().port + "/api";
    const headers = (role) => ({
      "Content-Type": "application/json",
      ...(role ? { "X-E2E-Test-Token": process.env.E2E_TEST_AUTH_SECRET, "X-E2E-Test-Role": role } : {}),
    });
    function url(workspace, endpoint) {
      return origin + (workspace ? "/workspaces/" + workspace.id : "") + "/world" + endpoint;
    }
    const call = async (workspace, endpoint, role, body, method = body === undefined ? "GET" : "POST") => {
      const response = await fetch(url(workspace, endpoint), {
        method,
        headers: headers(role),
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      });
      return { status: response.status, data: await response.json().catch(() => null) };
    };
    const action = (id, role, body, workspace = alpha) =>
      call(workspace, "/room/" + id + "/action", role, body);
    const advance = (ms = 500) => {
      now += ms;
    };
    function assertPrivate(snapshot) {
      for (const row of [snapshot.self, ...snapshot.players]) {
        assert.ok(row.id && row.look);
        for (const key of [
          "_id",
          "ownerId",
          "playerId",
          "seat",
          "email",
          "firebaseUid",
          "memberIds",
          "expiresAt",
        ]) {
          assert.ok(!Object.hasOwn(row, key), key + " must not leak");
        }
      }
    }

    assert.equal((await call(alpha, "/room", null, {})).status, 401);
    const sealed = await call(alpha, "/room", "viewer", {});
    assert.equal(sealed.status, 403);
    assert.equal(sealed.data.code, "WORLD_SEALED");
    const db = mongoose.connection.db;
    const alphaRows = db.collection(workspaceCollection(alpha.id, "world_room_sessions"));
    const betaRows = db.collection(workspaceCollection(beta.id, "world_room_sessions"));
    assert.equal(await alphaRows.countDocuments(), 0);
    now = COMMUNITY_WORLD_RELEASE_AT;
    assert.equal((await call(alpha, "/room", "viewer", {})).status, 403);
    process.env.BALLERS_EARTH = "live";
    assert.equal(
      (await call(alpha, "/room", "admin", {})).status,
      404,
      "nonmember cannot enter after the release",
    );
    // Single-member communities remain eligible for the existing retention
    // policy, but cannot allocate a plot or obtain a room.
    const vacant = await call(beta, "/atlas?region=0", "admin");
    assert.equal(vacant.status, 200);
    assert.equal(vacant.data.eligible, false);
    assert.equal(vacant.data.home, null);
    assert.equal(vacant.data.kingdoms.length, 1);
    assert.equal((await call(beta, "/kingdom", "admin", { slot: 1 })).status, 400);
    assert.equal((await call(beta, "/room", "admin", {})).status, 403);
    const alphaAtlas = await call(alpha, "/atlas?region=0", "viewer");
    assert.equal(alphaAtlas.data.canFound, true);
    assert.equal(alphaAtlas.data.home, null);
    assert.equal((await call(alpha, "/kingdom", "editor", { slot: 1 })).status, 404);
    assert.equal((await call(alpha, "/kingdom", "viewer", { slot: 0 })).status, 400);
    assert.equal((await call(alpha, "/room", "viewer", {})).status, 403);
    const claim = await call(alpha, "/kingdom", "viewer", { slot: 1 });
    assert.equal(claim.status, 201);
    assert.equal(claim.data.slot, 1);
    assert.equal((await call(alpha, "/kingdom", "viewer", { slot: 2 })).data.slot, 1);
    // A private kingdom's existence is visible but not its workspace ID or
    // name, until the viewer actually becomes an admitted member.
    const external = (await call(beta, "/atlas?region=0", "admin")).data.kingdoms.find(k => k.slot === 1);
    assert.equal(external.accessible, false);
    assert.equal(external.id, undefined);
    assert.equal(external.name, undefined);
    const { token: betaToken } = await platform.invite(outsider, beta.id);
    await platform.redeem(owner, beta.id, betaToken);
    assert.equal((await call(beta, "/kingdom", "admin", { slot: 1 })).status, 409);
    const secondClaim = await call(beta, "/kingdom", "admin", { slot: 64 });
    assert.equal(secondClaim.status, 201);
    assert.equal(secondClaim.data.slot, 64);
    assert.equal((await call(beta, "/atlas?region=0", "admin")).data.regions.length, 2);
    assert.equal((await call(alpha, "/atlas?region=1", "viewer")).data.kingdoms[0].id, beta.id);
    // Same-site concurrent claims must resolve to exactly one winner; a
    // community's repeated founding request must never move its address.
    const gamma = await platform.createCommunity(owner, defaultBrand("Gamma World"), "worldgamma");
    const delta = await platform.createCommunity(member, defaultBrand("Delta World"), "worlddelta");
    const { token: gammaToken } = await platform.invite(owner, gamma.id);
    const { token: deltaToken } = await platform.invite(member, delta.id);
    await platform.redeem(member, gamma.id, gammaToken);
    await platform.redeem(owner, delta.id, deltaToken);
    const racing = await Promise.allSettled([
      platform.foundKingdom(owner, gamma.id, 100),
      platform.foundKingdom(member, delta.id, 100),
    ]);
    assert.equal(racing.filter(result => result.status === "fulfilled").length, 1);
    assert.equal(racing.filter(result => result.status === "rejected").length, 1);
    const winner = racing[0].status === "fulfilled" ? gamma : delta;
    assert.equal((await platform.worldKingdom(winner.id)).slot, 100);
    assert.equal(await db.collection("platform_registry_communities").countDocuments({ "earthKingdom.slot": 100 }), 1);
    // Retiring community remains hidden and reserved until confirmed cleanup.
    await db.collection("platform_registry_communities").updateOne({ _id: winner.id }, {
      $set: { cleanupStartedAt: new Date(now) },
    });
    const hidden = (await call(alpha, "/atlas?region=1", "viewer")).data;
    assert.ok(!hidden.kingdoms.some(k => k.slot === 100));
    assert.ok(hidden.reservedSlots.includes(100));
    // Restoring a fixture is safe here; no production records are involved.
    await db.collection("platform_registry_communities").updateOne({ _id: winner.id }, {
      $unset: { cleanupStartedAt: "" },
    });
    // The platform account stores the real customized appearance.
    await User.updateOne(
      { firebaseUid: "e2e-test:viewer:unlinked" },
      {
        $set: {
          companion: {
            character: "captain",
            style: "striker",
            kit: "away",
            complexion: "copper",
            celebration: "messi",
          },
        },
      },
    );
    const [first, concurrent] = await Promise.all([
      call(alpha, "/room", "viewer", {}),
      call(alpha, "/room", "viewer", {}),
    ]);
    assert.equal(first.status, 201);
    assert.equal(concurrent.status, 201);
    const a = first.data.self.id;
    assert.equal(concurrent.data.self.id, a, "one actual avatar/account, even simultaneous joins");
    assert.equal(await alphaRows.countDocuments(), 1);
    assert.equal(first.data.self.x, 26);
    assert.equal(first.data.self.y, 31);
    assert.equal(first.data.self.look.character, "captain");
    assert.equal(first.data.self.look.kit, "away");
    assert.equal(first.data.self.name, "Alpha Baller");
    assertPrivate(first.data);
    const second = await call(alpha, "/room", "editor", {});
    assert.equal(second.status, 201);
    const b = second.data.self.id;
    assert.equal(second.data.players.length, 2);
    assert.notEqual(a, b);
    const separate = await call(beta, "/room", "admin", {});
    assert.equal(separate.status, 201);
    assert.equal(separate.data.players.length, 1);
    const separateId = separate.data.self.id;
    assert.equal((await call(beta, "/room/" + a, "admin")).status, 404);
    assert.equal((await action(a, "editor", { action: "stand" })).status, 404);
    assert.equal(await betaRows.countDocuments(), 1);
    assert.equal(
      (await call(null, "/room", "viewer", {})).status,
      403,
      "founding route requires admitted membership",
    );
    await db
      .collection("platform_football_memberships")
      .updateOne(
        { communityId: foundingCommunityId, accountId: owner._id },
        { $set: { admitted: true, role: "member" } },
        { upsert: true },
      );
    const founding = await call(null, "/room", "viewer", {});
    assert.equal(founding.status, 201);
    assert.equal(founding.data.players.length, 1);
    assert.notEqual(founding.data.selfId, a);
    assert.equal(founding.data.players[0].id, founding.data.selfId);
    assert.equal((await call(null, "/room/" + a, "viewer")).status, 404);
    assert.equal(await db.collection("world_room_sessions").countDocuments(), 1);
    assert.equal(
      (await call(null, "/room/" + founding.data.selfId, "viewer", undefined, "DELETE")).status,
      204,
    );
    assert.ok(
      (await alphaRows.indexes()).some(
        (index) => index.key.expiresAt === 1 && index.expireAfterSeconds === 0,
      ),
    );

    // Read actual streamed snapshots from independent authenticated connections.
    async function connect(workspace, id, role) {
      const controller = new AbortController();
      disconnects.push(controller);
      const response = await fetch(url(workspace, "/room/" + id + "/stream"), {
        headers: headers(role),
        signal: controller.signal,
      });
      assert.equal(response.status, 200);
      assert.match(response.headers.get("content-type"), /text\/event-stream/);
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      async function until(predicate) {
        const deadline = globalThis.performance.now() + 12_000;
        for (;;) {
          const split = buffer.indexOf("\n\n");
          if (split >= 0) {
            const frame = buffer.slice(0, split);
            buffer = buffer.slice(split + 2);
            const data = frame.match(/^data: (.+)$/m)?.[1];
            if (data) {
              const snapshot = JSON.parse(data);
              assertPrivate(snapshot);
              if (predicate(snapshot)) return snapshot;
            }
            continue;
          }
          assert.ok(globalThis.performance.now() < deadline, "stream snapshot timeout");
          let timer;
          const result = await Promise.race([
            reader.read(),
            new Promise((_, reject) => {
              timer = setTimeout(() => reject(new Error("No World snapshot arrived")), 12_000);
            }),
          ]).finally(() => clearTimeout(timer));
          assert.ok(!result.done, "World stream ended unexpectedly");
          buffer += result.value;
        }
      }
      return { until, close: () => controller.abort() };
    }
    const aFeed = await connect(alpha, a, "viewer");
    const bFeed = await connect(alpha, b, "editor");
    const betaFeed = await connect(beta, separateId, "admin");
    await aFeed.until((value) => value.players.length === 2);
    await bFeed.until((value) => value.players.length === 2);
    await betaFeed.until((value) => value.players.length === 1);
    advance(300);
    assert.equal((await action(a, "viewer", { action: "move", x: 1, y: 1 })).status, 400);
    const moved = await action(a, "viewer", {
      action: "move",
      x: 28,
      y: 31,
      ownerId: "forged",
      zone: "club:forged",
    });
    assert.equal(moved.status, 200);
    assert.equal(moved.data.self.zone, "world");
    assert.equal((await action(a, "viewer", { action: "move", x: 29, y: 31 })).status, 429);
    await bFeed.until((value) => value.players.some((player) => player.id === a && player.x === 28));
    advance(200);
    assert.equal((await action(a, "viewer", { action: "wave", target: separateId })).status, 404);
    const waved = await action(a, "viewer", { action: "wave", target: b });
    assert.equal(waved.status, 200);
    const event = waved.data.self.event.id;
    advance(300);
    assert.equal((await action(a, "viewer", { action: "move", x: 29, y: 31 })).status, 200);
    await bFeed.until((value) =>
      value.players.some((player) => player.id === a && player.event?.id === event),
    );

    // Create real approved Clubs with existing workspace-linked member IDs.
    await invite(outsider);
    const third = await call(alpha, "/room", "admin", {});
    const c = third.data.self.id;
    assert.equal(third.status, 201);
    let clubA, clubB;
    await inWorkspace(alpha.id, async () => {
      const userA = await User.findOne({ firebaseUid: "e2e-test:viewer:unlinked" });
      const userB = await User.findOne({ firebaseUid: "e2e-test:editor:unlinked" });
      const userC = await User.findOne({ firebaseUid: "e2e-test:admin:unlinked" });
      const otherIds = (count) => Array.from({ length: count }, () => new mongoose.Types.ObjectId());
      for (const name of ["A Courts", "B Courts", "C Courts", "D Courts"]) {
        const memberIds = otherIds(4);
        await Club.create({ name, memberIds, captainIds: [memberIds[0]], status: "approved" });
      }
      clubA = await Club.create({
        name: "E Members",
        logoUrl: "https://example.test/crest.png",
        memberIds: [userA.playerProfile, userB.playerProfile, ...otherIds(2)],
        captainIds: [userA.playerProfile],
        status: "approved",
      });
      clubB = await Club.create({
        name: "F Rivals",
        memberIds: [userC.playerProfile, ...otherIds(3)],
        captainIds: [userC.playerProfile],
        status: "approved",
      });
    });
    const clubAId = String(clubA._id),
      clubBId = String(clubB._id);
    const directory = await call(alpha, "/clubhouses", "viewer");
    assert.equal(directory.status, 200);
    assert.equal(directory.data.clubs.length, 6);
    assert.deepEqual(directory.data.clubs[4], {
      id: clubAId,
      plot: 4,
      name: "E Members",
      logoUrl: "https://example.test/crest.png",
      canEnter: true,
    });
    assert.equal(directory.data.clubs[5].canEnter, false);
    assert.equal((await call(beta, "/clubhouses", "admin")).data.clubs.length, 0);

    advance();
    assert.equal((await action(a, "viewer", { action: "street", page: -1 })).status, 400);
    assert.equal(
      (await action(a, "viewer", { action: "enter", destination: "room:" + clubAId })).status,
      400,
    );
    assert.equal((await action(a, "viewer", { action: "enterClubhouse", clubId: clubBId })).status, 403);
    assert.equal((await action(c, "admin", { action: "enterClubhouse", clubId: clubAId })).status, 403);
    const interior = await action(a, "viewer", { action: "enterClubhouse", clubId: clubAId });
    assert.equal(interior.data.self.zone, "club:" + clubAId);
    assert.equal(interior.data.players.length, 1);
    await bFeed.until(
      (value) => value.self.zone === "world" && !value.players.some((player) => player.id === a),
    );
    advance();
    const secondMember = await action(b, "editor", { action: "enterClubhouse", clubId: clubAId });
    assert.equal(secondMember.data.players.length, 2);
    await aFeed.until((value) => value.self.zone === "club:" + clubAId && value.players.length === 2);
    advance();
    assert.equal(
      (await action(a, "viewer", { action: "wave", target: c })).status,
      404,
      "public users cannot be targeted from a private interior",
    );
    assert.equal((await action(a, "viewer", { action: "myRoom", playerId: b })).status, 403);
    assert.equal((await call(alpha, "/room/" + a + "/squad", "viewer")).data.roster.length, 2);
    const mine = await action(a, "viewer", { action: "myRoom" });
    assert.equal(mine.data.self.zone, "room:" + clubAId);
    const theirs = await action(b, "editor", { action: "myRoom" });
    assert.deepEqual(
      theirs.data.players.map((p) => p.id),
      [b],
    );
    assert.equal((await call(alpha, "/room/" + a, "viewer")).data.players.length, 1);
    advance();
    assert.equal((await action(a, "viewer", { action: "wave", target: b })).status, 404);
    assert.equal((await action(b, "editor", { action: "exit" })).data.self.zone, "club:" + clubAId);
    advance();
    // Keep first-assigned plots through archive and alphabetically earlier arrivals.
    await inWorkspace(alpha.id, async () => {
      await Club.updateOne({ name: "A Courts" }, { $set: { status: "archived" } });
      const ids = Array.from({ length: 4 }, () => new mongoose.Types.ObjectId());
      await Club.create({
        name: "AAA United",
        status: "approved",
        memberIds: ids,
        captainIds: ids.slice(0, 1),
      });
    });
    const after = (await call(alpha, "/clubhouses", "viewer")).data.clubs;
    assert.equal(after.find((c) => c.id === clubAId).plot, 4);
    assert.equal(after.find((c) => c.name === "AAA United").plot, 6);
    assert.ok(!after.some((c) => c.name === "A Courts"));
    assert.equal((await call(alpha, "/room/" + a + "/squad", "admin")).status, 404);
    // Club membership is checked again even while an existing stream is open.
    const playerA = await inWorkspace(
      alpha.id,
      async () => (await User.findOne({ firebaseUid: "e2e-test:viewer:unlinked" })).playerProfile,
    );
    await inWorkspace(alpha.id, () => Club.updateOne({ _id: clubA._id }, { $pull: { memberIds: playerA } }));
    await aFeed.until((value) => value.self.zone === "world");
    await bFeed.until(
      (value) =>
        value.self.zone === "club:" + clubAId &&
        value.players.length === 1 &&
        !value.players.some((player) => player.id === a),
    );
    advance();
    assert.equal((await action(a, "viewer", { action: "enterClubhouse", clubId: clubAId })).status, 403);

    // Remove the membership record from the isolated test fixture while a live
    // subscription is open; a subsequent protected request must fail, and the
    // server must stop the revoked user's presence on its next auth refresh.
    await db
      .collection("platform_football_memberships")
      .deleteOne({ communityId: alpha.id, accountId: member._id });
    advance(6_000);
    assert.equal((await call(alpha, "/room/" + b, "editor")).status, 404);
    const deadline = globalThis.performance.now() + 12_000;
    while (await alphaRows.findOne({ _id: b })) {
      assert.ok(globalThis.performance.now() < deadline, "revoked subscriber should be removed");
      await new Promise((resolve) => setTimeout(resolve, 100));
    }

    // Closed connections stop renewing; expired rows are invisible immediately
    // even before Mongo's asynchronous TTL monitor removes them.
    betaFeed.close();
    advance();
    await betaRows.updateOne({ _id: separateId }, { $set: { expiresAt: new Date(now - 1) } });
    assert.equal((await call(beta, "/room/" + separateId, "admin")).status, 404);
    const replaced = await call(beta, "/room", "admin", {});
    assert.equal(replaced.status, 201);
    assert.notEqual(replaced.data.self.id, separateId);
    await betaRows.updateOne({ _id: replaced.data.self.id }, { $set: { expiresAt: new Date(now - 1) } });
    assert.ok((await pruneExpiredWorldSessions(db, new Date(now))) >= 1);
    assert.equal(await betaRows.countDocuments(), 0);
    assert.equal((await call(alpha, "/room/" + a, "viewer", undefined, "DELETE")).status, 204);
    assert.equal((await call(alpha, "/room/" + a, "viewer")).status, 404);
    aFeed.close();
    bFeed.close();
    assert.equal(await alphaRows.countDocuments({ _id: a }), 0);
    const terms = (await import("../server/config/clubsDatabase.js"))
      .getClubsConnection()
      .db.collection(workspaceCollection(alpha.id, "clubContracts"));
    await terms.insertOne({
      clubId: clubB._id,
      playerId: clubB.memberIds[0],
      status: "active",
      startAt: new Date(now - 5000),
      endAt: new Date(now - 1000),
    });
    assert.equal((await action(c, "admin", { action: "enterClubhouse", clubId: clubBId })).status, 403);
    delete process.env.BALLERS_EARTH;
    assert.equal((await call(alpha, "/room/" + c, "admin")).status, 403);
    assert.equal((await call(alpha, "/room/" + c + "/stream", "admin")).status, 403);
    assert.equal((await call(alpha, "/access", "viewer")).status, 403);
    process.env.BALLERS_EARTH_REVIEWERS = "e2e-test:viewer:unlinked";
    assert.equal((await call(alpha, "/access", "viewer")).status, 200);
    assert.equal((await call(alpha, "/access", "admin")).status, 403);
  },
);
