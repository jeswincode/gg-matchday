import assert from "node:assert/strict";
import { test } from "node:test";
import { buildWrappedRecap } from "../server/services/wrappedRecap.js";
import { selectAwards } from "../server/services/statistics.js";
import { WRAPPED_RELEASE_AT } from "../shared/wrappedRelease.js";
import { isCinematicWrapped } from "../src/features/wrapped/wrappedCinematicData.js";

const players = [
  { _id: "ada", name: "Ada", position: "ST" },
  { _id: "ben", name: "Ben", position: "CM" },
  { _id: "cam", name: "Cam", position: "GK" },
  { _id: "dee", name: "Dee", position: "CB" },
];
const event = (player, type, count) => Array.from({ length: count }, () => ({ player, type }));
function game(number, {
  a = { ada: 0, ben: 0 }, b = { cam: 0, dee: 0 }, assists = {},
  own = {}, rating = {}, date = new Date(Date.UTC(2026, 8, number, 12)),
  clasico = false, club = false, name = clasico ? "El Clásico" : "Football Match",
  closed = false, potm = null, stored = [99, 99], ...other
} = {}) {
  const parts = (side, table) => Object.keys(table).map(player => ({
    player, team: side, ownGoals: own[player] || 0, rating: rating[player] ?? 7,
    ratingSystem: "gg-v3", defensivePerformance: 7.4,
  }));
  return {
    _id: `game-${number}`, date, name, teamA: { label: "North", score: stored[0] },
    teamB: { label: "South", score: stored[1] },
    participants: [...parts("A", a), ...parts("B", b)],
    events: [...Object.entries({ ...a, ...b }).flatMap(([p, n]) => event(p, "goal", n)),
      ...Object.entries(assists).flatMap(([p, n]) => event(p, "assist", n))],
    classification: { clasico, clubMatch: club }, votingClosed: closed, motmWinner: potm,
    ...other,
  };
}
const chapter = (recap, id) => recap.chapters.find(c => c.id === id);

test("cinematic clean sweeps count actual five-goal winning-team totals, not stored scores, own goals, or uncredited events", () => {
  const fixtures = [
    game(1, { a: { ada: 5, ben: 0 }, b: { cam: 2, dee: 0 } }),
    game(2, { a: { ada: 0, ben: 5 }, b: { cam: 2, dee: 0 }, clasico: true }),
    game(3, { a: { ada: 5, ben: 0 }, b: { cam: 4, dee: 0 } }),
    game(4, { a: { ada: 4, ben: 0 }, b: { cam: 2, dee: 0 }, own: { dee: 1 } }), // 4 + opponent own goal != five-goal solo sweep
    game(5, { a: { ada: 5, ben: 1 }, b: { cam: 2, dee: 0 } }), // six team goals
    game(6, { a: { ada: 5, ben: 0 }, b: { cam: 3, dee: 2 } }), // draw
    game(7, { stored: [5, 2] }), // legacy fallback with no individual goals
    game(8, { a: { ada: 5, ben: 0 }, b: { cam: 2, dee: 0 }, date: new Date(WRAPPED_RELEASE_AT) }), // new season
    game(9, { a: { ada: 0, ben: 5 }, b: { cam: 2, dee: 0 }, date: new Date("2025-12-31T18:29:59.999Z") }),
    game(10, { a: { ada: 0, ben: 0 }, b: { cam: 2, dee: 0 }, events: [...event("ghost", "goal", 5), ...event("cam", "goal", 2)] }),
  ];
  const result = buildWrappedRecap({ players, matches: fixtures, playerId: "ada" });
  const rare = result.community.cleanSweeps;
  assert.equal(result.community.matches, 8);
  assert.equal(rare.count, 3);
  assert.equal(rare.playerCount, 2);
  assert.deepEqual(rare.players.map(p => [p.name, p.count]), [["Ada", 2], ["Ben", 1]]);
  assert.deepEqual(rare.matches.map(m => [m.matchId, m.winningSide, m.goals, m.scoreA, m.scoreB]), [
    ["game-1", "A", 5, 5, 2], ["game-2", "A", 5, 5, 2], ["game-3", "A", 5, 5, 4],
  ]);
  assert.equal(result.community.draws, 1);
  assert.equal(result.community.ownGoals, 1);
  assert.equal(result.community.goals, fixtures.slice(0, 7).reduce((n, _m, i) => n + [7, 7, 9, 7, 8, 10, 7][i], 2));
  assert.equal(chapter(result, "sweeps").beats[1].value, "5");
  assert.equal(chapter(result, "sweeps").beats[1].style, "tokens");
  assert.equal(chapter(result, "sweeps").beats[2].value, "3");
  assert.ok(chapter(result, "sweeps").beats.some(b => b.headline === "Ada" && b.value === "2×"));
  assert.ok(chapter(result, "sweeps").beats.some(b => b.headline === "Ben" && b.value === "1×"));
  assert.ok(chapter(result, "sweeps").beats.flatMap(b => b.items || []).some(i => i.detail.includes("5 goals")));
  assert.ok(isCinematicWrapped(result));
});

test("duo, scoring streak, tied best ratings, all season chapters and the opposite pole keepsake derive from match evidence", () => {
  const fixtures = [
    game(1, { a: { ada: 5, ben: 0 }, b: { cam: 2, dee: 0 }, assists: { ben: 5 }, rating: { ada: 10 }, closed: true, potm: "ada" }),
    game(2, { a: { ada: 2, ben: 3 }, b: { cam: 2, dee: 2 }, assists: { ada: 3, ben: 2 }, rating: { ada: 10 }, clasico: true }),
    game(3, { a: { ada: 3, ben: 2 }, b: { cam: 4, dee: 0 }, assists: { ada: 2, ben: 3 }, rating: { ada: 10 }, clasico: true, club: true }),
    game(4, { a: { ada: 4, ben: 0 }, b: { cam: 5, dee: 0 }, assists: { ada: 1, ben: 2 }, rating: { ada: 8 } }),
    // Ada scores at a game Ben didn't play; the pair numbers must not include it.
    game(5, { a: { ada: 3 }, b: { cam: 0, dee: 1 }, assists: { ada: 1 }, rating: { ada: 9 } }),
    // Ben appears as an opponent; not a shared-team appearance or pair goal.
    game(6, { a: { ada: 3 }, b: { ben: 2, cam: 0 }, assists: { ada: 1, ben: 1 }, rating: { ada: 10 }, club: true }),
    // Ada misses this match; her personal scoring streak does not break.
    game(7, { a: { ben: 1 }, b: { cam: 2, dee: 0 } }),
    game(8, { a: { ada: 2, ben: 1 }, b: { cam: 1, dee: 1 }, assists: { ada: 3, ben: 1 }, rating: { ada: 10 } }),
    game(9, { a: { ada: 1, ben: 2 }, b: { cam: 1, dee: 0 }, assists: { ada: 1, ben: 1 }, rating: { ada: 10 } }),
    // Score-only legacy appearance breaks the evidence of a scoring streak.
    game(10, { stored: [5, 2] }),
    game(11, { a: { ada: 3, ben: 0 }, b: { cam: 1, dee: 1 }, assists: { ada: 1 } }),
  ];
  // Restrict rival player teammate competition: Ada+Ben still agree across
  // most shared-team games (7 wins of 8, not counting opponents or absence).
  const result = buildWrappedRecap({ players, matches: fixtures, playerId: "ada", awards: selectAwards(players, fixtures, { year: 2026 }) });
  assert.equal(result.personal.name, "Ada");
  assert.equal(result.personal.matches, 10);
  assert.equal(result.personal.longestScoringStreak, 8);
  assert.equal(result.personal.threeGoalMatches, 6);
  assert.equal(result.personal.bestMatches.rating, 10);
  assert.equal(result.personal.bestMatches.count, 6);
  assert.equal(result.personal.bestMatches.perfectCount, 6);
  assert.equal(result.personal.bestMatches.matches.length, 6);
  assert.equal(result.personal.bestMatches.matches[0].matchId, "game-1");
  assert.equal(result.personal.bestTeammate.name, "Ben");
  assert.equal(result.personal.bestTeammate.matchesTogether, 8);
  assert.equal(result.personal.bestTeammate.winsTogether, 7);
  assert.equal(result.personal.bestTeammate.winRate, 87.5);
  assert.equal(result.personal.bestTeammate.playerGoals, 20);
  assert.equal(result.personal.bestTeammate.teammateGoals, 8);
  assert.equal(result.personal.bestTeammate.combinedGoals, 28);
  assert.equal(result.personal.bestTeammate.playerAssists, 11);
  assert.equal(result.personal.bestTeammate.teammateAssists, 14);
  assert.equal(result.personal.bestTeammate.combinedAssists, 25);
  const night = result.personal.bestTeammate.night;
  assert.equal(result.personal.bestTeammate.scoringNights, 2);
  // Two tied total goals+assists; same classification and earliest date.
  assert.equal(night.matchId, "game-2");
  assert.equal(night.playerGoals + night.teammateGoals, 5);
  assert.equal(night.playerAssists + night.teammateAssists, 5);
  assert.equal(result.personal.archetype.title, "The Game Breaker");
  assert.equal(result.community.clubMatches, 2);
  assert.equal(result.community.clasicoMatches, 2);
  assert.equal(result.community.dualMatches, 1);
  assert.equal(result.community.clasicoGoals, 18);
  for (const id of ["community", "months", "thrillers", "sweeps", "streaks", "personal", "contributions", "perfect", "duo", "duo-night", "rivalries", "honours", "identity"]) {
    assert.ok(chapter(result, id), id);
  }
  assert.equal(result.keepsake.length, 20);
  assert.deepEqual(result.keepsake.map(x => x.faceIndex), Array.from({ length: 20 }, (_, i) => i));
  assert.equal(result.keepsake[0].chapterId, "opening");
  assert.equal(result.keepsake[0].value, "2026");
  assert.equal(result.keepsake[19].chapterId, "identity");
  assert.equal(result.keepsake[19].value, "2027");
  assert.equal(result.keepsake[19].title, "The Game Breaker");
  assert.equal(new Set(result.keepsake.map(face => face.title + " / " + face.value + " / " + face.detail)).size, 20);
  assert.ok(result.chapters.flatMap(c => c.beats).every(b => b.value === undefined || typeof b.value === "string"));
  assert.ok(chapter(result, "community").beats.some(b => b.headline === "Draws on the record" && b.value === "0"));
  for (const f of result.keepsake.filter(f => f.chapterId !== "opening")) {
    assert.ok(Number.isInteger(f.beatIndex) && f.beatIndex >= 0 && f.beatIndex < chapter(result, f.chapterId).beats.length);
  }
  const goalsFace = result.keepsake.find(f => f.title === "Goals on the record");
  const duoFace = result.keepsake.find(f => f.title === "Wins together");
  assert.equal(chapter(result, goalsFace.chapterId).beats[goalsFace.beatIndex].headline, "Goals on the record");
  assert.equal(chapter(result, duoFace.chapterId).beats[duoFace.beatIndex].headline, "Wins together");
  assert.ok(isCinematicWrapped(result));
});

test("no evidence means no invented names or personal achievements; club gaps and preview honours stay truthful", () => {
  const empty = buildWrappedRecap({ players, matches: [], playerId: "ada" });
  assert.equal(empty.personal.archetype, null);
  assert.deepEqual(empty.chapters.map(c => c.id), ["identity"]);
  assert.deepEqual(empty.keepsake.map(f => f.faceIndex), [0, 19]);
  assert.equal(empty.keepsake.find(f => f.faceIndex === 19).scope, "community");
  assert.ok(isCinematicWrapped(empty));
  const unlinked = buildWrappedRecap({
    players, matches: [game(1, { stored: [5, 2] })], playerId: "not-a-player", clubDataComplete: false,
  });
  assert.equal(unlinked.personal, null);
  assert.equal(unlinked.community.clubMatches, null);
  assert.equal(chapter(unlinked, "sweeps"), undefined);
  assert.equal(chapter(unlinked, "streaks"), undefined);
  assert.equal(chapter(unlinked, "rivalries"), undefined);
  assert.equal(chapter(unlinked, "duo"), undefined);
  assert.equal(chapter(unlinked, "honours"), undefined);
  assert.ok(unlinked.chapters.every(c => c.scope === "community"));
  assert.ok(isCinematicWrapped(unlinked));
  const partial = buildWrappedRecap({
    players, matches: [game(1, { a: { ada: 2 }, b: { ben: 2 } })], playerId: "ada", preview: true,
    awards: [{ type: "player", year: 2026, player: "ada", playerName: "Ada", value: 8.32, metric: "ggRating" },
      { type: "offensive", year: 2026, month: 6, player: "ben", playerName: "Ben", value: 9.9, metric: "offensiveRating" }],
  });
  assert.equal(partial.community.awards.length, 1);
  assert.ok(partial.community.awards[0].provisional);
  assert.equal(partial.personal.archetype.title, "The Rising Baller");
  assert.ok(chapter(partial, "personal").beats.some(b => b.headline === "Your average match rating"));
  assert.ok(chapter(partial, "honours").beats.every(b => b.eyebrow === "PROVISIONAL HONOURS"));
  assert.ok(chapter(partial, "honours").beats.flatMap(b => b.items || []).every(i => i.detail.includes("not finalized")));
  assert.ok(!partial.keepsake.some(f => f.eyebrow === "SEASON HONOURS"));
  assert.ok(isCinematicWrapped(partial));
  const unrated = buildWrappedRecap({
    players, playerId: "ada", matches: [game(1, { a: { ada: 1 }, b: { ben: 0 },
      participants: [{ player: "ada", team: "A", rating: null }, { player: "ben", team: "B", rating: null }] })],
  });
  assert.equal(unrated.personal.ggRating, null);
  assert.equal(unrated.personal.averageRating, null);
  assert.equal(chapter(unrated, "perfect"), undefined);
  assert.ok(!chapter(unrated, "personal").beats.some(b => /rating/i.test(b.headline)));
});

test("large tied sets keep the true totals and bounded examples without oversized story pages", () => {
  const fixtures = Array.from({ length: 12 }, (_, i) =>
    game(i + 1, { a: { ada: 5, ben: 0 }, b: { cam: 0, dee: 0 }, rating: { ada: 10 }, assists: { ben: 3 } }));
  const result = buildWrappedRecap({ players, matches: fixtures, playerId: "ada" });
  assert.equal(result.community.highestScoringMatches.count, 12);
  assert.equal(result.community.highestScoringMatches.matches.length, 6);
  assert.equal(result.community.biggestWins.count, 12);
  assert.equal(result.community.cleanSweeps.count, 12);
  assert.equal(result.community.cleanSweeps.matches.length, 6);
  assert.equal(result.community.cleanSweeps.players[0].count, 12);
  assert.equal(result.personal.bestMatches.count, 12);
  assert.equal(result.personal.bestMatches.perfectCount, 12);
  assert.equal(result.personal.bestMatches.matches.length, 6);
  assert.ok(chapter(result, "perfect").beats.some(b => b.detail?.includes("6 of 12")));
  assert.ok(chapter(result, "sweeps").beats.some(b => b.detail?.includes("6 of 12")));
  assert.ok(chapter(result, "thrillers").beats.some(b => b.detail?.includes("of 12")));
  assert.ok(isCinematicWrapped(result));
});
