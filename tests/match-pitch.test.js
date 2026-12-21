import { test } from "node:test";
import assert from "node:assert/strict";
import { matchPlayers, matchFormation, creditedScorers } from "../src/features/matches/matchPitch.js";
import { formations } from "../src/lib/formations.js";

const roster = roles => roles.map((s, i) => ({ id: String(i), positions: s ? s.split("/") : [] }));
const layout = team => matchFormation(team).rows.map(row => row.map(p => p.id));

test("match shapes place each recorded XI in its exact Ballers positions", () => {
  for (const [shape, slots] of Object.entries(formations)) {
    const team = roster(slots.map(slot => slot.position));
    const result = matchFormation(team.reverse());
    assert.equal(result.name, shape);
    const expected = [...Map.groupBy(slots, slot => slot.y).values()].reverse();
    assert.deepEqual(result.rows.map(row => row.map(p => p.positions[0])), expected.map(row => row.map(slot => slot.position)));
  }
});

test("smaller sides preserve specialists and use a secondary role for conflicts", () => {
  const team = roster(["ST/CB", "GK", "ST"]);
  assert.deepEqual(layout(team), [["1"], ["0"], ["2"]]);
  assert.deepEqual(layout(team.reverse()), [["1"], ["0"], ["2"]]);
  assert.deepEqual(layout(roster(["GK", "ST/GK", "CB"])), [["0"], ["2"], ["1"]]);
  assert.deepEqual(layout(roster(["CM/GK", "CB", "ST"])), [["0"], ["1"], ["2"]]);
  assert.deepEqual(layout(roster(["CB", "CM", "ST"])), [["0"], ["1"], ["2"]]);
});

test("a small side with no striker uses the alternate winger over a defensive midfielder", () => {
  const team = roster(["GK", "LB/CB/RB", "CM/LW/LM", "CDM/LB/RB/CB/CM"]);
  assert.deepEqual(layout(team), [["0"], ["1", "3"], ["2"]]);
  const other = roster(["CB/LB/RB/CDM/CM", "CAM/CM/ST/RW/LW/RM/LM/CDM", "CDM/CM", "ST/LW"]);
  assert.deepEqual(layout(other), [["0"], ["1", "2"], ["3"]]);
});

test("match data uses stable IDs, current primary and alternate roles, and recorded goal minutes", () => {
  const match = {
    participants: [{ player: { _id: "1", name: "One" }, team: "A", ownGoals: 1 },
      { player: "2", team: "B" }, { player: "2", team: "B" }, { player: null, team: "A" }],
    events: [{ type: "goal", player: "1", minute: 72 }, { type: "goal", player: { _id: "1" }, minute: 4 },
      { type: "assist", player: "2" }],
  };
  const players = matchPlayers(match, [{ _id: "2", position: "RWB", preferredPositions: ["CB"] },
    { _id: "1", position: "Left wing", preferredPositions: ["CF", "LW"] }, { _id: "3", position: "GK" }]);
  assert.deepEqual(players.map(p => p.positions), [["LW", "ST"], ["RB", "CB"]]);
  assert.deepEqual(players[0].minutes, [4, 72]);
  assert.equal(players[1].assists, 1);
  assert.equal(creditedScorers(players, "A")[0].count, 2);
  assert.deepEqual(creditedScorers(players, "B").map(s => [s.player.id, s.count, s.own]), [["1", 1, true]]);
});

test("empty, uneven, unrated and oversized teams retain every player without duplicates", () => {
  for (let n = 0; n <= 18; n++) for (const keeper of [false, true]) {
    const team = roster(Array.from({ length: n }, (_, i) => !i && keeper ? "GK" : i % 2 ? "" : "CB/CM"));
    const { rows } = matchFormation(team);
    assert.equal(rows.flat().length, n);
    assert.deepEqual(new Set(rows.flat()), new Set(team));
    assert.ok(rows.every(row => row.length > 0 && row.length <= 4));
  }
});
