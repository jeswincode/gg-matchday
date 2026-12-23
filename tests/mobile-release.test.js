import { formationsForSize, formationSlots } from "../src/features/clubs/clubPitch.js";
import { CLUB_FORMATIONS_4, CLUB_FORMATIONS_5, CLUB_FORMATIONS_6 } from "../server/config/clubsRules.js";
import test from "node:test";
import assert from "node:assert/strict";
import { formations, lineupPositions, selectSquad } from "../src/lib/formations.js";
import { buildStatistics, inPeriod, sortOverall, sortOffensive, selectAwards } from "../server/services/statistics.js";
import { calculateGGRating, calculateOffensiveRating, calculateDefensiveRating } from "../server/services/ratings/core.js";

const layouts = {
  "4-3-3": "LW ST RW/CM CM/CDM/LB CB CB RB/GK",
  "4-4-2": "ST ST/LM CM CM RM/LB CB CB RB/GK",
  "4-2-3-1": "ST/LM CAM RM/CDM CDM/LB CB CB RB/GK",
  "4-2-4": "LW ST ST RW/CM CM/LB CB CB RB/GK",
  "3-5-2": "ST ST/CAM/LM CM CM RM/CB CB CB/GK",
  "3-4-3": "LW ST RW/LM CM CM RM/CB CB CB/GK",
  "4-1-4-1": "ST/LM CM CM RM/CDM/LB CB CB RB/GK",
};

test("every XI shape has the expected lines and one unique player per slot", () => {
  assert.deepEqual(Object.keys(formations), Object.keys(layouts));
  for (const [name, expected] of Object.entries(layouts)) {
    const lines = Map.groupBy(formations[name], slot => slot.y);
    assert.equal([...lines.values()].map(line => line.map(slot => slot.position).join(" ")).join("/"), expected);
    assert.deepEqual([...lines.keys()], [...lines.keys()].sort((a, b) => a - b));
    for (const line of lines.values()) line.forEach((slot, i) => {
      assert.equal(slot.x, 100 * ((i + 1) / (line.length + 1)));
    });
    const roster = expected.split(/[ /]/).map((p, i) => ({ _id: String(i), preferredPositions: [p] }));
    const { starting, bench } = selectSquad([...roster, { _id: "unknown", preferredPositions: [] }], [], name);
    assert.equal(starting.length, 11);
    assert.equal(new Set(starting.map(s => s.player._id)).size, 11);
    assert.deepEqual(bench.map(p => p._id), ["unknown"]);
  }
});

test("duplicate roster IDs cannot fill two slots or duplicate a substitute", () => {
  const player = { _id: "a", preferredPositions: ["CB", "GK"] };
  const reserve = { _id: "b", preferredPositions: [] };
  const { starting, bench } = selectSquad([player, { ...player }, reserve, reserve], [], "4-4-2");
  assert.deepEqual(starting.map(s => s.player._id), ["a"]);
  assert.deepEqual(bench.map(p => p._id), ["b"]);
  assert.deepEqual(lineupPositions({ position: "centre-forward" }), ["ST"]);
  assert.deepEqual(lineupPositions({ position: "unknown" }), []);
});

test("equal positional ratings use stable IDs and a higher rated specialist takes the slot", () => {
  const players = ["c", "a"].map(_id => ({ _id, preferredPositions: ["GK"] }));
  const pick = stats => selectSquad(players, stats, "4-3-3").starting[0].player._id;
  assert.equal(pick([]), "a");
  assert.equal(pick([{ playerId: "c", ggRating: 7.01 }, { playerId: "a", ggRating: 7 }]), "c");
});

test("hand-calculated season and corrected match agree with the rating pipeline", () => {
  const roster = [{ _id: "p", name: "A" }, { _id: "q", name: "B" }, { _id: "unused", name: "Reserve" }];
  const games = Array.from({ length: 5 }, (_, i) => ({
    _id: String(i), name: "El Clásico", date: "2026-01-0" + (i + 1),
    participants: [{ player: "p", team: "A", rating: 8, defensivePerformance: 7 }, { player: "q", team: "B" }],
    events: [{ type: "goal", player: "p" }],
  }));
  const season = inPeriod([...games, { date: "2025-12-31T18:29:59Z" }, { date: "2026-12-31T18:30:00Z" }], 2026);
  const stats = matches => buildStatistics(roster, matches).find(s => s.playerId === "p");
  assert.equal(stats([]).ggRating, null);
  assert.equal(stats(games.slice(0, 4)).ggRating, null);
  assert.equal(stats(games.slice(0, 2)).defensiveRating, null);
  assert.equal(buildStatistics(roster, games).find(s => s.playerId === "q").ggRating, null);
  assert.equal(season.length, 5);
  const player = stats(season);
  // All wins, 1 goal per appearance, no assists. Defence = 7 × .7 + 10 × .25 + 10 × .05.
  const attack = 6.5 * (1 - Math.exp(-1));
  const raw = .4 * 8 + .2 * (attack + 7.9 + 10);
  assert.ok(Math.abs(calculateOffensiveRating({ goalRate: 1 }) - attack) < 1e-10);
  assert.ok(Math.abs(calculateDefensiveRating({ defensivePerformanceAverage: 7, defensiveCleanSheetRate: 1 }) - 7.9) < 1e-10);
  assert.ok(Math.abs(raw - 7.601756726477125) < 1e-10);
  assert.equal(player.ggRating, 7.60);
  assert.equal(player.wins, 5);
  assert.equal(player.rank, 1);
  assert.equal(selectAwards(roster, season.slice(0, 3), { year: 2026, month: 1 }).find(a => a.type === "player").value, 7.6);
  season[4].events[0].player = "q";
  const corrected = stats(season);
  // 4 wins, 1 loss, 4 clean sheets, 4 goals and 5 appearances.
  assert.deepEqual([corrected.goals, corrected.matches, corrected.cleanSheets, corrected.resultScore], [4, 5, 4, 8]);
  assert.equal(corrected.ggRating, 7.00);
  assert.deepEqual(stats(season), corrected);
  assert.equal(calculateGGRating({ ...player, averageRating: null }), null);
});

test("unrounded attack is compared before goals, overall ties use performance then stable identity", () => {
  const a = { playerId: "a", name: "Same", ggRating: 7, averageRating: 7, offensiveRating: 6.111, goals: 4 };
  const b = { ...a, playerId: "b", offensiveRating: 6.112, goals: 3 };
  assert.equal(sortOffensive(a, b) > 0, true);
  assert.equal(sortOverall(a, b) < 0, true);
  assert.equal(sortOverall(a, { ...b, averageRating: 7.001 }) > 0, true);
});

test("each server-approved club formation renders its advertised lines in roster order", () => {
  for (const expected of [CLUB_FORMATIONS_4, CLUB_FORMATIONS_5, CLUB_FORMATIONS_6]) {
    const size = expected[0].split("-").reduce((sum, n) => sum + Number(n), 0);
    assert.deepEqual(formationsForSize(size), expected);
    for (const name of expected) {
      const slots = [...formationSlots[name]];
      let previous = 100;
      for (const count of name.split("-").map(Number)) {
        const line = slots.splice(0, count);
        assert.equal(line.length, count);
        for (const [i, { x, y }] of line.entries()) {
          assert.ok(x >= 10 && x <= 90 && y >= 10 && y <= 90);
          assert.ok(!i || line[i - 1].x < x);
          assert.ok(Math.abs(y - line[0].y) <= 8 && y < previous);
        }
        previous = Math.min(...line.map(slot => slot.y));
      }
      assert.equal(slots.length, 0);
    }
  }
});
