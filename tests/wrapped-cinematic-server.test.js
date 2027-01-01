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
  assert.equal(result.personal.archetype.title, "The Winning Difference");
  assert.match(result.personal.archetype.detail, /won 9 of 10 matches/);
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
  assert.equal(result.keepsake[19].title, result.personal.archetype.title);
  assert.equal(new Set(result.keepsake.map(face => face.title + " / " + face.value + " / " + face.detail)).size, 20);
  assert.ok(result.chapters.flatMap(c => c.beats).every(b => b.value === undefined || typeof b.value === "string"));
  assert.ok(!chapter(result, "community").beats.some(b => b.headline === "Draws on the record"));
  assert.equal(result.community.draws,0);
  assert.ok(!chapter(result,"personal").beats.find(b=>b.headline==="Your results").items.some(i=>i.label==="Drawn"));
  for (const f of result.keepsake.filter(f => f.chapterId !== "opening")) {
    assert.ok(Number.isInteger(f.beatIndex) && f.beatIndex >= 0 && f.beatIndex < chapter(result, f.chapterId).beats.length);
  }
  const goalsFace = result.keepsake.find(f => f.title === "Your goals");
  const duoFace = result.keepsake.find(f => f.title === "Best teammate");
  assert.equal(goalsFace.value, String(result.personal.goals));
  assert.equal(chapter(result, goalsFace.chapterId).beats[goalsFace.beatIndex].headline, "Goals on the record");
  assert.equal(chapter(result, duoFace.chapterId).beats[duoFace.beatIndex].headline, "Your winning combination");
  assert.ok(result.keepsake.some(f => f.title === "Your 3+ goal matches" && f.value === "6"));
  assert.ok(result.keepsake.some(f => f.title === "Your win streak" && f.value === String(result.personal.winningRun.count)));
  assert.ok(result.keepsake.some(f => f.title === "Your assists" && f.value === String(result.personal.assists)));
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
  assert.equal(partial.personal.archetype.title, "Instant Impact");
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

test("large tied sets keep bounded summary examples and full evidence on each relevant reveal", () => {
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
  const reveal=(id,title)=>chapter(result,id).beats.find(b=>b.headline===title);
  assert.equal(reveal("perfect","The perfect ten").groups[0].rows.length,12);
  assert.equal(reveal("sweeps","Clean sweeps").groups[1].rows.length,12);
  assert.equal(reveal("thrillers","Most goals in one match").groups[0].rows.length,12);
  assert.equal(reveal("thrillers","The biggest margin").groups[0].rows.length,12);
  for (const id of ["perfect","sweeps","thrillers"]) {
    assert.ok(chapter(result,id).beats.filter(b=>b.groups).every(b=>b.inline && b.value));
    assert.ok(!chapter(result,id).beats.some(b=>b.headline==="The matchday record"||b.headline==="Every clean sweep"||b.headline==="Your standout matches"));
  }
  for (const [id,title] of [["thrillers","Most goals in one match"],["perfect","The perfect ten"],["sweeps","Clean sweeps"]]) {
    const f=result.keepsake.find(x=>x.chapterId===id);
    assert.equal(chapter(result,id).beats[f.beatIndex].headline,title);
  }
  assert.ok(result.chapters.every(c => c.beats.length <= 20));
  assert.ok(isCinematicWrapped(result));
});

test("new cinematic milestones use IST matchdays, normalized outcomes and credited evidence without guessing assists", () => {
  const fixtures = [
    // These are different UTC dates but one Indian matchday.
    game(1, { date: new Date("2026-09-14T18:40:00.000Z"), a: { ada: 3, ben: 2 }, b: { cam: 4, dee: 0 }, assists: { ada: 2, ben: 3 }, clasico: true }),
    game(2, { date: new Date("2026-09-15T00:15:00.000Z"), a: { ada: 5, ben: 0 }, b: { cam: 0, dee: 0 }, own: { dee: 1 }, assists: { ben: 2 }, clasico: true }),
    game(3, { date: new Date("2026-09-15T12:00:00.000Z"), a: { ada: 2, ben: 3 }, b: { cam: 1, dee: 2 }, assists: { ada: 3 }, clasico: true }),
    game(4, { date: new Date("2026-09-16T12:00:00.000Z"), a: { ada: 0, ben: 3 }, b: { cam: 2, dee: 1 } }),
    game(5, { date: new Date("2026-09-17T12:00:00.000Z"), a: { ada: 1, ben: 0 }, b: { cam: 1, dee: 0 } }),
    game(6, { date: new Date("2026-09-18T12:00:00.000Z"), a: { ada: 2 }, b: { ben: 3, cam: 0, dee: 0 } }),
  ];
  const result = buildWrappedRecap({ players, matches: fixtures, playerId: "ada", awards: selectAwards(players, fixtures, { year: 2026 }) });
  assert.deepEqual(result.community.matchdays, {
    count: 4, peak: { date: "15 Sept", matches: 3, goals: 23, assists: 10, total: 23, ties: 1 },
  });
  assert.equal(result.community.oneGoalMatches, 2);
  assert.equal(result.community.shutoutWins, 1);
  assert.equal(result.community.goals, 36);
  assert.equal(result.community.creditedGoals, 35);
  assert.equal(result.community.hatTricks.count, 6);
  assert.equal(result.community.hatTricks.playerCount, 3);
  assert.deepEqual(result.community.hatTricks.leaders.map(p => [p.name, p.count]), [["Ben", 3], ["Ada", 2], ["Cam", 1]]);
  assert.equal(result.personal.creditedGoals, 13);
  assert.equal(result.personal.communityGoalShare, 37.14);
  assert.equal(result.personal.fiveContributionMatches, 3);
  assert.deepEqual(result.personal.peakContributionDay, {
    date: "15 Sept", matches: 3, goals: 10, assists: 5, total: 15, ties: 1,
  });
  assert.equal(result.personal.winningRun.count, 3);
  const pair = result.personal.bestTeammate;
  assert.equal(pair.name, "Ben");
  assert.equal(pair.matchesTogether, 5);
  assert.equal(pair.bothScored, 2);
  assert.equal(pair.sharedTeamGoals, 20);
  assert.equal(pair.combinedGoals, 19);
  assert.equal(pair.teamGoalShare, 95);
  assert.equal(pair.winningRun.count, 3);
  assert.equal(result.community.cleanSweeps.count, 0, "five credited goals plus opponent own goal are not an all-five sweep");
  for (const [id, title, value] of [
    ["months", "Highest-scoring matchday", "23"],
    ["thrillers", "Just one goal in it", "2"],
    ["thrillers", "Nothing got past them", "1"],
    ["streaks", "The three-goal club", "6"],
    ["contributions", "Your share of the goals", "37.14%"],
    ["contributions", "Your biggest contribution day", "15"],
    ["duo", "Both on target", "2"],
    ["duo", "Your share of team goals", "95%"],
    ["duo", "Your winning run together", "3"],
  ]) assert.ok(chapter(result, id).beats.some(b => b.headline === title && b.value === value), title);
  assert.equal(result.keepsake[0].faceIndex, 0);
  assert.equal(result.keepsake.at(-1).faceIndex, 19);
  for (const face of result.keepsake.slice(1)) assert.ok(chapter(result, face.chapterId)?.beats[face.beatIndex], face.title);
  assert.ok(isCinematicWrapped(result));
});

test("Hall of Fame awards build sequential suspense and authoritative payoffs, without preview winners on the tease", () => {
  const fixtures = Array.from({ length: 6 }, (_, i) =>
    game(i + 1, { clasico: true, a: { ada: 3, ben: 2 }, b: { cam: 1, dee: 0 }, assists: { ada: 2, ben: 1 } }));
  const awards = selectAwards(players, fixtures, { year: 2026 });
  assert.equal(awards.length, 6);
  for (const preview of [false, true]) {
    const result = buildWrappedRecap({ players, matches: fixtures, playerId: "ada", awards, preview });
    const honour = chapter(result, "honours");
    assert.equal(honour.title, "Hall of Fame");
    const expectedLabel = preview ? "PROVISIONAL HONOURS" : "SEASON HONOURS";
    assert.equal(honour.beats[0].headline, "Hall of Fame");
    assert.equal(honour.beats[0].value, undefined);
    for (const [i, award] of result.community.awards.entries()) {
      const reveal = honour.beats[i * 2 + 2], tease = honour.beats[i * 2 + 1];
      assert.equal(tease.style, "tease");
      assert.equal(tease.headline, award.title);
      assert.equal(tease.eyebrow, expectedLabel);
      assert.equal(tease.value, undefined);
      assert.equal(tease.items, undefined);
      assert.ok(!tease.detail.includes(award.playerName));
      assert.equal(reveal.style, "stat");
      assert.equal(reveal.headline, award.title);
      assert.equal(reveal.value, award.playerName);
      assert.equal(reveal.eyebrow, expectedLabel);
      assert.ok(reveal.detail.includes(String(award.value)));
      assert.equal(reveal.detail.includes("not finalized"), preview);
      assert.equal(reveal.detail.includes("finalized season honour"), !preview);
    }
    assert.ok(honour.beats.length <= 20);
    const face = result.keepsake.find(f => f.chapterId === "honours");
    assert.equal(honour.beats[face.beatIndex].headline,"The honours board");
    assert.equal(honour.beats[face.beatIndex].groups[0].rows.length,6);
    assert.equal(face.value,String(result.personal.awards.length));
    assert.equal(face.eyebrow, preview ? expectedLabel : "YOUR HONOURS");
    assert.ok(isCinematicWrapped(result));
  }
});

test("personalized monthly pairs, ranked ties, own rows and all evidence derive from scoped match records", () => {
  const roster = [...players, { _id:"absent",name:"Absent" }];
  const fixtures = [
    game(1,{a:{ada:3,ben:2},b:{cam:1,dee:0},assists:{ada:2}}),
    game(2,{a:{ben:5},b:{cam:0,dee:0}}),
    game(3,{a:{ada:0,cam:3},b:{ben:0,dee:0},date:new Date("2026-10-01T12:00:00Z")}),
    game(4,{a:{ada:3,ben:0},b:{cam:3,dee:1},date:new Date("2026-10-02T12:00:00Z")}),
    game(5,{a:{ada:3,ben:0},b:{cam:0,dee:0},date:new Date(WRAPPED_RELEASE_AT)}),
  ];
  const recap=buildWrappedRecap({players:roster,matches:fixtures,playerId:"ada"});
  assert.equal(recap.personal.matches,3);
  const months=chapter(recap,"months").beats.find(b=>b.style==="months");
  assert.deepEqual(months.items.map(i=>[i.value,i.personal]),[["2","1"],["2","2"]]);
  assert.equal(months.personal.value,"3/4");
  const boards=chapter(recap,"streaks").beats.flatMap(b=>b.groups||[]);
  const hats=boards.find(g=>g.label.startsWith("3+")).rows;
  assert.deepEqual(hats.map(r=>[r.label,r.value,r.rank,r.mine]),[["Ada","2",1,true],["Cam","2",1,false],["Ben","1",3,false]]);
  const scoring=boards.find(g=>g.label.startsWith("Scoring streak")).rows;
  assert.equal(scoring.find(r=>r.mine).value,"1");
  const wins=boards.find(g=>g.label.startsWith("Winning streak")).rows;
  assert.equal(wins.find(r=>r.mine).value,"2");
  const streak=chapter(recap,"streaks");
  assert.ok(streak.beats.some(b=>b.headline==="Who kept winning, game after game?" && b.style==="tease" && b.value===undefined && b.groups===undefined));
  assert.ok(!streak.beats.some(b=>b.headline==="The streaks leaderboard"));
  assert.equal(streak.beats.find(b=>b.headline==="The three-goal club").personal.value,"2");
  assert.ok(streak.beats.find(b=>b.headline==="The three-goal club").personal.detail.includes("share the community record"));
  assert.ok(streak.beats.filter(b=>b.groups).every(b=>b.inline));
  assert.equal(chapter(recap,"community").beats.find(b=>b.headline==="Assists on the record").personal.value,"2");
  const unlinked=buildWrappedRecap({players:roster,matches:fixtures});
  assert.ok(unlinked.chapters.every(c=>c.beats.every(b=>!b.personal)));
  assert.ok(unlinked.chapters.flatMap(c=>c.beats).flatMap(b=>b.groups||[]).flatMap(g=>g.rows).every(r=>!r.mine));
  const absent=buildWrappedRecap({players:roster,matches:fixtures,playerId:"absent"});
  assert.equal(chapter(absent,"streaks").beats.find(b=>b.headline==="The three-goal club").personal.value,"0");
  assert.equal(chapter(absent,"months").beats.find(b=>b.style==="months").items[0].personal,"0");
  assert.ok([recap,unlinked,absent].every(isCinematicWrapped));
});
