import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { InputTape, preparedGame } from "../shared/companionGame.js";

function completed(seed, direction = -1, guideUntil = 0) {
  const game = preparedGame(seed);
  const input = new InputTape();
  let move = direction;
  while (!game.over) {
    if (game.time < guideUntil && game.ticks % 12 === 0) {
      const target = game.balls.map(ball => game.landing(ball)).filter(Boolean).sort((a,b) => a.eta - b.eta)[0]?.x ?? 180;
      move = Math.abs(target - game.player.x) > 7 ? Math.sign(target - game.player.x) : 0;
    } else if (game.time >= guideUntil) move = direction;
    input.push(move);
    game.step(move);
    game.drain();
  }
  return { ticks: game.ticks, tape: Buffer.from(input.packed()).toString("base64") };
}

test("competitive API verifies a completed run and isolates scores across real community workspaces", { timeout: 120_000 }, async t => {
  process.env.NODE_ENV = "test";
  process.env.V42_COMMUNITIES = "true";
  process.env.E2E_TEST_AUTH_SECRET = "local-inferno-test-only";
  const mongo = await MongoMemoryReplSet.create({ binary: { version: "8.2.6" }, replSet: { count: 1 } });
  let server;
  const { connectClubsDatabase, disconnectClubsDatabase } = await import("../server/config/clubsDatabase.js");
  t.after(async () => {
    if (server?.listening) { server.closeAllConnections(); server.close(); await once(server, "close"); }
    await Promise.allSettled([mongoose.disconnect(), disconnectClubsDatabase()]);
    await mongo.stop();
  });
  await mongoose.connect(mongo.getUri("inferno-core-test"));
  process.env.CLUBS_MONGODB_URI = mongo.getUri("inferno-clubs-test");
  await connectClubsDatabase();
  const { default: app } = await import("../server/app.js");
  const { prepareCommunityPlatform, communityStore } = await import("../server/services/communityPlatform.js");
  const { inWorkspace } = await import("../server/config/workspaceModels.js");
  const { default: GameRunSession } = await import("../server/models/GameRunSession.js");
  const { default: GameHighScore } = await import("../server/models/GameHighScore.js");
  const { saveGameHighScore } = await import("../server/services/gameScores.js");
  const { defaultBrand } = await import("../packages/branding/identity.ts");
  await prepareCommunityPlatform();
  const platform = communityStore();
  const owner = await platform.account("e2e-test:viewer:unlinked", { username: "infernova", displayName: "Alpha Baller" });
  const other = await platform.account("e2e-test:editor:unlinked", { username: "infernobeta", displayName: "Beta Baller" });
  const alpha = await platform.createCommunity(owner, defaultBrand("Alpha Arcade"), "infernoa");
  const beta = await platform.createCommunity(other, defaultBrand("Beta Arcade"), "infernob");
  server = app.listen(0, "127.0.0.1"); await once(server, "listening");
  const origin = "http://127.0.0.1:" + server.address().port + "/api";
  const path = (workspace, endpoint) => "/workspaces/" + workspace.id + "/companion-game/" + endpoint;
  const call = async (workspace, endpoint, role, body) => {
    const response = await fetch(origin + path(workspace, endpoint), {
      method: body ? "POST" : "GET",
      headers: { "Content-Type": "application/json", ...(role ? { "X-E2E-Test-Token": process.env.E2E_TEST_AUTH_SECRET, "X-E2E-Test-Role": role } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    return { status: response.status, data: await response.json().catch(() => null) };
  };
  assert.equal((await call(alpha, "leaderboard", null)).status, 401);
  assert.equal((await call(alpha, "leaderboard", "editor")).status, 404);
  const issued = await call(alpha, "start", "viewer", {});
  assert.equal(issued.status, 201);
  const result = completed(issued.data.seed);
  const payload = { runId: issued.data.runId, ...result };
  // A legitimate tape submitted faster than real time cannot count.
  assert.equal((await call(alpha, "finish", "viewer", payload)).status, 400);
  await inWorkspace(alpha.id, () => GameRunSession.updateOne({ _id: issued.data.runId }, {
    $set: { issuedAt: new Date(Date.now() - 180_000) },
  }));
  assert.equal((await call(beta, "finish", "editor", payload)).status, 404);
  assert.equal((await call(alpha, "finish", "viewer", { ...payload, ticks: payload.ticks + 100 })).status, 400);
  const scoreModel = inWorkspace(alpha.id, () => GameHighScore.db.models.GameHighScore);
  const outage = t.mock.method(scoreModel, "find", () => { throw new Error("Fixture board outage"); });
  const interrupted = await call(alpha, "finish", "viewer", payload);
  outage.mock.restore();
  assert.equal(interrupted.status, 200);
  assert.equal(interrupted.data.saved, true);
  assert.equal(interrupted.data.standingsPending, true);
  assert.equal(interrupted.data.ticks, result.ticks);
  assert.deepEqual(interrupted.data.entries, []);
  assert.equal(await inWorkspace(alpha.id, () => GameHighScore.countDocuments({ score: result.ticks })), 1);
  const recovered = await call(alpha, "leaderboard", "viewer");
  assert.equal(recovered.data.ownBest, result.ticks);
  const burst = await Promise.all(Array.from({ length: 4 }, () => call(alpha, "finish", "viewer", payload)));
  assert.ok(burst.every(r => r.status === 200 && r.data.ownBest === result.ticks));
  assert.equal(await inWorkspace(alpha.id, () => GameHighScore.countDocuments()), 1);
  const accepted = await call(alpha, "finish", "viewer", payload);
  assert.equal(accepted.status, 200);
  assert.equal(accepted.data.ownBest, result.ticks);
  assert.deepEqual(accepted.data.entries, [{ rank: 1, name: "Alpha Baller", ticks: result.ticks, isYou: true }]);
  assert.equal((await call(alpha, "finish", "viewer", payload)).status, 200, "retry is idempotent");
  assert.equal((await call(beta, "leaderboard", "editor")).data.entries.length, 0);
  assert.equal(await inWorkspace(alpha.id, () => GameHighScore.countDocuments()), 1);
  assert.equal(await inWorkspace(beta.id, () => GameHighScore.countDocuments()), 0);
  const { token } = await platform.invite(owner, alpha.id);
  await platform.redeem(other, alpha.id, token);
  const second = await call(alpha, "start", "editor", {});
  assert.equal(second.data.seed, issued.data.seed);
  const secondResult = completed(second.data.seed, 1);
  await inWorkspace(alpha.id, () => GameRunSession.updateOne({ _id: second.data.runId }, {
    $set: { issuedAt: new Date(Date.now() - 180_000) },
  }));
  const secondScore = await call(alpha, "finish", "editor", { runId: second.data.runId, ...secondResult });
  assert.equal(secondScore.status, 200);
  assert.equal(secondScore.data.entries.length, 2);
  assert.ok(secondScore.data.entries.some(row => row.name === "Beta Baller" && row.isYou));
  assert.ok(secondScore.data.entries.some(row => row.name === "Alpha Baller" && !row.isYou));
  const board = await call(alpha, "leaderboard", "viewer");
  assert.equal(board.status, 200);
  assert.equal(board.data.entries.length, 2);
  const improveRun = await call(alpha, "start", "viewer", {});
  await inWorkspace(alpha.id, () => GameRunSession.updateOne({ _id: improveRun.data.runId }, {
    $set: { issuedAt: new Date(Date.now() - 180_000) },
  }));
  const improved = completed(improveRun.data.seed, -1, 17);
  assert.ok(improved.ticks > result.ticks);
  const high = await call(alpha, "finish", "viewer", { runId: improveRun.data.runId, ...improved });
  assert.equal(high.status, 200);
  assert.equal(high.data.ownBest, improved.ticks);
  const retryRun = await call(alpha, "start", "viewer", {});
  await inWorkspace(alpha.id, () => GameRunSession.updateOne({ _id: retryRun.data.runId }, {
    $set: { issuedAt: new Date(Date.now() - 180_000) },
  }));
  const retry = await call(alpha, "finish", "viewer", { runId: retryRun.data.runId, ...completed(retryRun.data.seed, -1) });
  assert.equal(retry.status, 200);
  assert.equal(await inWorkspace(alpha.id, () => GameHighScore.countDocuments()), 2, "only one stored record per player and game");
  assert.equal(retry.data.ownBest, improved.ticks, "lower score never replaces the higher record");
  const fields = await inWorkspace(alpha.id, () => GameHighScore.findOne({ score: improved.ticks }).lean());
  assert.deepEqual(Object.keys(fields).sort(), ["_id", "gameId", "score", "userId"]);

  // Simulate a previously ranked account becoming the configured admin.
  // A regular community owner still ranks; email, not community role, governs practice.
  const editorId = await inWorkspace(alpha.id, async () =>
    (await GameRunSession.findById(second.data.runId).lean()).userId);
  await inWorkspace(alpha.id, async () => {
    await GameHighScore.updateOne({ userId: editorId, gameId: issued.data.gameId }, { $set: { score: improved.ticks + 1000 } });
    await GameHighScore.create({ userId: editorId, gameId: "future-arcade", score: 99 });
  });
  const previousAdminEmail = process.env.ADMIN_EMAIL;
  t.after(() => {
    if (previousAdminEmail === undefined) delete process.env.ADMIN_EMAIL;
    else process.env.ADMIN_EMAIL = previousAdminEmail;
  });
  process.env.ADMIN_EMAIL = "playwright-editor-unlinked@test.invalid";
  const filtered = await call(alpha, "leaderboard", "viewer");
  assert.equal(filtered.data.ownRank, 1, "a legacy admin score must not affect another player's ranking");
  assert.deepEqual(filtered.data.entries, [{ rank: 1, name: "Alpha Baller", ticks: improved.ticks, isYou: true }]);
  assert.equal(await inWorkspace(alpha.id, () => saveGameHighScore({ userId: editorId, gameId: "future-arcade", score: 999 })), false);
  const practice = await call(alpha, "start", "editor", {});
  assert.equal(practice.status, 200);
  assert.equal(practice.data.practice, true);
  assert.equal(practice.data.seed, issued.data.seed);
  assert.equal(practice.data.runId, undefined);
  assert.equal(await inWorkspace(alpha.id, () => GameHighScore.countDocuments({ userId: editorId })), 0);
  assert.equal(await inWorkspace(alpha.id, () => GameRunSession.countDocuments({ userId: editorId })), 0);
  assert.equal((await call(alpha, "finish", "editor", { runId: second.data.runId, ...secondResult })).status, 403);
  const adminBoard = await call(alpha, "leaderboard", "editor");
  assert.equal(adminBoard.data.ownBest, 0);
  assert.equal(adminBoard.data.ownRank, null);
  assert.deepEqual(adminBoard.data.entries, [{ rank: 1, name: "Alpha Baller", ticks: improved.ticks, isYou: false }]);
  assert.equal(await inWorkspace(alpha.id, () => GameHighScore.countDocuments()), 1, "only the ordinary player's score survives");
});
