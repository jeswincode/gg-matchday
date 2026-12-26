import assert from "node:assert/strict";
import test from "node:test";
import { CLUB_SLOTS, distance, FACILITIES, pathToClub, pathToFacility, SPAWN } from "../src/features/community-world/worldGeometry.js";

test("every campus facility has a finite bounded walking path from the plaza", () => {
  for (const [id, facility] of Object.entries(FACILITIES)) {
    const path = pathToFacility(SPAWN, id);
    assert.ok(path.length >= 2, id);
    assert.deepEqual(path[0], SPAWN);
    assert.deepEqual(path.at(-1), facility.door);
    assert.ok(path.every(point => point.length === 2 && point.every(value => Number.isFinite(value) && value >= 0 && value <= 1)));
    assert.ok(path.slice(1).reduce((sum, point, index) => sum + distance(path[index], point), 0) > 0);
  }
});

test("each of four modular clubhouse slots has an independent door and route", () => {
  const doors = new Set();
  for (let slot = 0; slot < CLUB_SLOTS.length; slot++) {
    const path = pathToClub(SPAWN, slot);
    assert.deepEqual(path[0], SPAWN);
    assert.deepEqual(path.at(-1), CLUB_SLOTS[slot].door);
    doors.add(JSON.stringify(path.at(-1)));
  }
  assert.equal(doors.size, 4);
  assert.deepEqual(pathToClub(SPAWN, 10), []);
});
