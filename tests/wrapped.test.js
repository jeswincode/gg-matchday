import assert from "node:assert/strict";
import { test } from "node:test";
import express from "express";
import {
  WRAPPED_YEAR, WRAPPED_RELEASE_AT, wrappedReleaseStatus, isWrappedRevealed, wrappedStatusDelay,
} from "../shared/wrappedRelease.js";
import { buildWrappedRecap } from "../server/services/wrappedRecap.js";
import { createWrappedRouter } from "../server/routes/wrapped.js";
import { selectAwards } from "../server/services/statistics.js";
import { inWorkspace, workspaceId } from "../server/config/workspaceModels.js";

const cutoff = WRAPPED_RELEASE_AT;
const playerA = { _id: "alice", name: "Alice", position: "ST" };
const playerB = { _id: "bob", name: "Bob", position: "CM" };
const playerC = { _id: "charlie", name: "Charlie", position: "GK" };
const playerD = { _id: "dana", name: "Dana", position: "CB" };
const players = [playerA, playerB, playerC, playerD];
const match = (index, patch = {}) => ({
  _id: "match" + index,
  name: "Season match " + index,
  date: new Date(`2026-06-${String(index).padStart(2, "0")}T12:00:00.000Z`),
  teamA: { label: "North", score: 99 },
  teamB: { label: "South", score: 99 },
  participants: [
    { player: "alice", team: "A", rating: 9, defensivePerformance: 8 },
    { player: "bob", team: "A", rating: 8, defensivePerformance: 7 },
    { player: "charlie", team: "B", rating: 6, defensivePerformance: 7, ownGoals: 1 },
  ],
  events: [{ player: "alice", type: "goal" }, { player: "bob", type: "assist" }],
  ...patch,
});

test("Wrapped uses the exact server-side IST cutoff and fixed year", () => {
  assert.equal(WRAPPED_YEAR, 2026);
  assert.equal(cutoff, 1798741800000);
  assert.equal(new Date(cutoff).toISOString(), "2026-12-31T18:30:00.000Z");
  assert.deepEqual(wrappedReleaseStatus(cutoff - 1), {
    revealed: false, releaseAt: cutoff, serverNow: cutoff - 1, year: 2026,
  });
  assert.equal(isWrappedRevealed(wrappedReleaseStatus(cutoff)), true);
  for (const forged of [
    null, { revealed: true }, { revealed: true, releaseAt: cutoff, serverNow: cutoff - 1, year: 2026 },
    { revealed: true, releaseAt: cutoff, serverNow: cutoff, year: 2027 },
    { revealed: true, releaseAt: cutoff, serverNow: Infinity, year: 2026 },
  ]) assert.equal(isWrappedRevealed(forged), false);
  assert.equal(wrappedStatusDelay(null), 60_000);
  assert.equal(wrappedStatusDelay(wrappedReleaseStatus(cutoff - 500)), 1_000);
  assert.equal(wrappedStatusDelay(wrappedReleaseStatus(cutoff - 20000)), 20_000);
  assert.equal(wrappedStatusDelay(wrappedReleaseStatus(cutoff - 86400000)), 900_000);
});

test("season recap uses normalized goals, exact calendar boundaries, and unique matches with dual classification", () => {
  const matches = [
    match(1, { date: new Date("2025-12-31T18:29:59.999Z") }),
    match(2, { date: new Date("2025-12-31T18:30:00.000Z"),
      classification: { clubMatch: true, clasico: true } }),
    match(3, { date: new Date(cutoff - 1), name: "Clubs", clubFixtureId: "fixture-3" }),
    match(4, { name: "El Clásico", participants: [{ player: "dana", team: "B" }],
      events: [], teamA: { label: "A", score: 3 }, teamB: { label: "B", score: 4 } }),
    match(5, { date: new Date(cutoff) }),
    match(6, { name: "Clubs", classification: { clubMatch: false, clasico: false } }),
  ];
  const result = buildWrappedRecap({ players, matches, playerId: "alice",
    legacyClubMatchIds: ["match3", "match6", "match999"] });
  assert.equal(result.community.matches, 4);
  assert.equal(result.community.goals, 13);
  assert.equal(result.community.players, 4);
  assert.equal(result.community.clubMatches, 2);
  assert.equal(result.community.clasicoMatches, 2);
  assert.equal(result.community.dualMatches, 1);
  assert.equal(result.community.highestScoringMatch.matchId, "match4");
  assert.equal(result.community.leaders.goals, null, "ineligible players must not be named season award leaders");
  assert.equal(result.personal.matches, 3);
  assert.equal(result.personal.goals, 3);
  assert.equal(result.personal.assists, 0);
  assert.equal(result.personal.ggRating, null);
  assert.equal(result.personal.averageRating, 9);
  assert.equal(result.personal.bestTeammate.name, "Bob");
  assert.ok(result.slides.every(slide => typeof slide.value === "string"));
});

test("Wrapped includes only finalized annual honours and accurate personal achievements", () => {
  const matches = Array.from({ length: 6 }, (_, index) => match(index + 1, {
    classification: { clubMatch: true, clasico: true }, votingClosed: index === 0, motmWinner: "alice",
  }));
  const selections = selectAwards(players, matches, { year: 2026 });
  const awards = selections.map(award => ({ ...award }));
  const result = buildWrappedRecap({ players, matches, awards: [
    ...awards,
    { type: "player", year: 2025, player: "bob", playerName: "Wrong year", value: 10 },
    { type: "motm", year: 2026, player: "alice", playerName: "Not annual", value: 1 },
    { type: "offensive", year: 2026, month: 6, player: "bob", playerName: "Not annual", value: 1 },
  ], playerId: "alice" });
  assert.ok(result.personal.ggRating !== null);
  assert.equal(result.personal.potm, 1);
  assert.equal(result.community.awards.length, selections.length);
  assert.ok(result.personal.awards.every(award => award.playerId === "alice"));
  assert.ok(result.slides.length <= 20);
  assert.equal(result.slides.find(slide => slide.id === "highest-scoring").title,
    "Highest-scoring match & biggest win");
  const noAwards = buildWrappedRecap({ players, matches, playerId: "alice" });
  assert.deepEqual(noAwards.community.awards, []);
  assert.ok(!noAwards.slides.some(slide => slide.id.startsWith("honour-")));
});

test("empty, unlinked and unavailable club data remain truthful", () => {
  const none = buildWrappedRecap({ players, matches: [], playerId: "not-a-player" });
  assert.equal(none.community.matches, 0);
  assert.equal(none.community.goals, 0);
  assert.equal(none.personal, null);
  assert.equal(none.slides.length, 2);
  assert.ok(none.slides.every(slide => slide.scope === "community"));
  const own = buildWrappedRecap({ players, matches: [], playerId: "alice" });
  assert.equal(own.personal.matches, 0);
  assert.equal(own.personal.averageRating, null);
  assert.ok(!own.slides.some(slide => slide.id === "your-rating"));
  const unknown = buildWrappedRecap({ players, matches: [match(1)], clubDataComplete: false });
  assert.equal(unknown.community.clubMatches, null);
  assert.equal(unknown.community.dualMatches, null);
  assert.ok(!unknown.slides.some(slide => slide.id === "clubs"));
});

test("HTTP route is no-store, ignores caller clock/player/season, and does not load recap before cutoff", async () => {
  let now = cutoff - 1, calls = [];
  const app = express();
  // Test-only identity fixture; requireAuth is still the actual router guard.
  app.use((req, res, next) => {
    if (req.get("Authorization") === "Bearer isolated-member") {
      req.user = { playerProfile: "alice" };
      req.firebaseUser = { uid: "isolated-user" };
    }
    if (req.get("Authorization") === "Bearer isolated-unlinked") {
      req.user = { playerProfile: null };
      req.firebaseUser = { uid: "isolated-unlinked" };
    }
    inWorkspace("a".repeat(64), next);
  });
  app.use("/api/wrapped", createWrappedRouter({
    now: () => now,
    load: async ({ playerId, now }) => {
      calls.push({ playerId, now, scope: workspaceId() });
      return buildWrappedRecap({ players, matches: [match(1)], playerId });
    },
  }));
  const server = app.listen(0, "127.0.0.1");
  await new Promise(resolve => server.on("listening", resolve));
  try {
    const url = `http://127.0.0.1:${server.address().port}/api/wrapped?year=2027&now=${cutoff + 1000}&playerId=bob`;
    const noAuth = await fetch(url);
    assert.equal(noAuth.status, 401);
    assert.equal(calls.length, 0);
    const pre = await fetch(url, { headers: { Authorization: "Bearer isolated-member" } });
    assert.equal(pre.status, 200);
    assert.equal(pre.headers.get("Cache-Control"), "private, no-store");
    assert.deepEqual(await pre.json(), wrappedReleaseStatus(cutoff - 1));
    assert.equal(calls.length, 0);
    now = cutoff;
    const live = await fetch(url, { headers: { Authorization: "Bearer isolated-member" } });
    assert.equal(live.status, 200);
    assert.equal(live.headers.get("Cache-Control"), "private, no-store");
    const data = await live.json();
    assert.equal(data.revealed, true);
    assert.equal(data.personal.name, "Alice");
    assert.deepEqual(calls, [{ playerId: "alice", now: cutoff, scope: "a".repeat(64) }]);
    const unlinked = await fetch(url, { headers: { Authorization: "Bearer isolated-unlinked" } });
    assert.equal((await unlinked.json()).personal, null);
    assert.equal(calls[1].playerId, null);
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
});
