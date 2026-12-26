import assert from "node:assert/strict";
import { test } from "node:test";
import express from "express";
import {
  WRAPPED_YEAR, WRAPPED_RELEASE_AT, wrappedReleaseStatus, isWrappedPreview, isWrappedRevealed, wrappedStatusDelay,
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

test("Wrapped uses the exact server-side IST cutoff and first year", () => {
  assert.equal(WRAPPED_YEAR, 2026);
  assert.equal(cutoff, 1798741800000);
  assert.equal(new Date(cutoff).toISOString(), "2026-12-31T18:30:00.000Z");
  assert.deepEqual(wrappedReleaseStatus(cutoff - 1), {
    revealed: false, releaseAt: cutoff, serverNow: cutoff - 1, year: 2026,
  });
  assert.equal(isWrappedRevealed(wrappedReleaseStatus(cutoff)), true);
  assert.equal(isWrappedPreview({ ...wrappedReleaseStatus(cutoff - 1), preview: true }), true);
  assert.equal(isWrappedRevealed({ ...wrappedReleaseStatus(cutoff - 1), preview: true }), false);
  assert.equal(isWrappedPreview({ ...wrappedReleaseStatus(cutoff), preview: true }), false);
  assert.equal(isWrappedPreview({ preview: true }), false);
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
    const availability = await fetch(url + "&availability=1", { headers: { Authorization: "Bearer isolated-member" } });
    assert.equal(availability.status, 200);
    assert.deepEqual(await availability.json(), { ...wrappedReleaseStatus(cutoff), availableYears: [2026], availability: true });
    assert.equal(calls.length, 0, "Home must not calculate any recap");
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


test("only the specifically verified admin can access a non-released private preview", async () => {
  let now = cutoff - 1;
  const calls = [];
  const allowed = "jeswincode@gmail.com";
  const fixtures = {
    owner: { role: "admin", email: allowed, verified: true },
    different: { role: "admin", email: "another-admin@example.test", verified: true },
    unverified: { role: "admin", email: allowed, verified: false },
    member: { role: "viewer", email: allowed, verified: true },
    scoped: { role: "admin", email: allowed, verified: true, rootRole: "viewer" },
    testOnly: { role: "admin", email: allowed, verified: true, testOnly: true },
    editor: { role: "editor", email: allowed, verified: true },
  };
  const app = express();
  app.use((req, _res, next) => {
    const fixture = fixtures[req.get("Authorization")?.replace("Bearer ", "")];
    if (fixture) {
      req.user = { role: fixture.role, playerProfile: "alice", email: allowed };
      req.firebaseUser = { uid: "isolated-preview", email: fixture.email, email_verified: fixture.verified, testOnly: fixture.testOnly };
      if (fixture.rootRole) req.platformUser = { role: fixture.rootRole };
    }
    next();
  });
  app.use("/wrapped", createWrappedRouter({ now: () => now, load: async input => {
    calls.push(input);
    const matches = Array.from({ length: 6 }, (_, i) => match(i + 1));
    return buildWrappedRecap({ players, matches, awards: selectAwards(players, matches, { year: 2026 }),
      playerId: input.playerId, preview: input.preview });
  } }));
  const server = app.listen(0, "127.0.0.1");
  await new Promise(resolve => server.on("listening", resolve));
  try {
    const url = `http://127.0.0.1:${server.address().port}/wrapped?preview=true&email=${allowed}&playerId=bob&year=2027`;
    const get = async key => fetch(url, { headers: key ? { Authorization: "Bearer " + key } : {} });
    assert.equal((await get(null)).status, 401);
    for (const key of Object.keys(fixtures).filter(key => key !== "owner")) {
      const denied = await get(key);
      assert.equal(denied.status, 200);
      assert.equal(denied.headers.get("Cache-Control"), "private, no-store");
      assert.deepEqual(await denied.json(), wrappedReleaseStatus(now), key);
    }
    assert.equal(calls.length, 0);
    const granted = await get("owner");
    assert.equal(granted.headers.get("Cache-Control"), "private, no-store");
    const preview = await granted.json();
    assert.equal(isWrappedPreview(preview), true);
    assert.equal(isWrappedRevealed(preview), false);
    assert.equal(preview.personal.name, "Alice");
    assert.ok(preview.community.awards.length > 0);
    assert.ok(preview.community.awards.every(award => award.provisional === true));
    assert.ok(preview.slides.filter(slide => slide.id.startsWith("honour-")).every(slide => slide.eyebrow === "PROVISIONAL HONOURS" && slide.detail.includes("not finalized")));
    assert.deepEqual(calls, [{ playerId: "alice", now, year: 2026, preview: true }]);
    now = cutoff;
    for (const key of ["owner", "different"]) {
      const live = await (await get(key)).json();
      assert.equal(isWrappedRevealed(live), true);
      assert.equal(live.preview, undefined);
      assert.ok(live.community.awards.every(award => award.provisional === undefined));
    }
    assert.ok(calls.slice(1).every(call => call.preview === undefined));
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
});

test("annual release repeats at IST midnight; archived seasons remain valid", () => {
  const next = Date.parse("2027-12-31T18:30:00.000Z");
  assert.equal(wrappedReleaseStatus(next - 1).year, 2026);
  assert.equal(wrappedReleaseStatus(next - 1).revealed, true);
  assert.equal(wrappedStatusDelay(wrappedReleaseStatus(next - 10_000)), 10_000);
  assert.equal(wrappedReleaseStatus(next).year, 2027);
  assert.equal(wrappedReleaseStatus(next).releaseAt, next);
  assert.equal(isWrappedRevealed(wrappedReleaseStatus(next, 2026)), true);
  assert.equal(isWrappedRevealed(wrappedReleaseStatus(next - 1, 2027)), false);
  assert.equal(isWrappedPreview({ ...wrappedReleaseStatus(next - 1, 2027), preview: true }), true);
  assert.equal(isWrappedPreview({ ...wrappedReleaseStatus(next - 1, 2028), preview: true }), false);
  const third = Date.parse("2028-12-31T18:30:00.000Z");
  assert.equal(wrappedReleaseStatus(third).year, 2028);
});

test("future edition calculations, names, ball print and identity use the chosen season", () => {
  const matches = [match(1), ...Array.from({ length: 6 }, (_, i) => match(i+2, {
    date: new Date(Date.UTC(2027, 5, i+1, 12)), classification: { clubMatch: i===0, clasico: i===1 },
  })), match(10, { date: new Date("2027-12-31T18:30:00.000Z") })];
  const recap = buildWrappedRecap({year: 2027, players, matches, playerId: "alice", awards: selectAwards(players, matches, { year: 2027 })});
  assert.equal(recap.community.matches, 6);
  assert.equal(recap.personal.goals, 6);
  assert.equal(recap.community.goals, 12);
  assert.equal(recap.community.recordedAssists, 6);
  assert.equal(recap.community.clubMatches, 1);
  assert.equal(recap.community.clasicoMatches, 1);
  const model=recap.editorial.model;
  assert.equal(model.seasonImpact.find(r=>r.key==="matches").total, 6);
  assert.equal(model.seasonImpact.find(r=>r.key==="goals").own, 6);
  assert.equal(model.fingerprint.axes.find(r=>r.key==="goals").value, 1);
  assert.equal(model.rankings.goals.find(r=>r.mine).n, 6);
  assert.equal(model.matchSets.clasico.length, 1);
  assert.equal(model.matchSets.club.length, 1);
  assert.deepEqual(model.ownResults.map(r=>r.id), ["match2","match3","match4","match5","match6","match7"]);
  assert.deepEqual(model.ownResults.map(r=>r.date), ["1 Jun","2 Jun","3 Jun","4 Jun","5 Jun","6 Jun"]);
  assert.ok(model.streakTimelines.scoring.some(r=>r.mine));
  assert.ok(model.streakTimelines.winning.some(r=>r.mine));
  assert.equal(recap.keepsake[0].value, "2027");
  assert.equal(recap.keepsake.at(-1).value, "2028");
  assert.equal(recap.editorial.keepsake[0].value, "2027");
  assert.equal(recap.editorial.keepsake.at(-1).value, "2028");
  assert.ok(recap.community.awards.length > 0);
  assert.doesNotMatch(JSON.stringify(recap), /2026/);
});
