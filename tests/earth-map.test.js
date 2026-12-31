import test from "node:test";
import assert from "node:assert/strict";
import { mapFor, facilities, routeTo, territory } from "../shared/earthMap.js";
import { cityPoint, cityTile } from "../src/features/earth/riverfront.js";
import { streetPoint, streetTile } from "../shared/riverfront.js";
import { project, unproject } from "../src/features/earth/paint.js";

for (const zone of ["world", "district:4", ...Object.keys(facilities), "room:private", "club:team"]) {
  test("Earth • reachable entrances and collision-free routes in " + zone, () => {
    for (const count of [0, 1, 2, 3, 4, 5]) {
      const map = mapFor(zone, count);
      assert(map.walkable(map.spawn));
      for (const o of map.objects) {
        assert(!map.walkable(o), o.kind);
        if (!o.id) continue;
        assert.deepEqual(
          map.riverfront
            ? streetTile(...streetPoint(o.x, o.y))
            : map.city
              ? cityTile(...cityPoint(o.x, o.y))
              : unproject(...project(o.x, o.y)),
          {
            x: o.x,
            y: o.y,
          },
        );
        const path = routeTo(map, map.spawn, o.door);
        assert(path, o.id + " must be reachable");
        let previous = map.spawn;
        for (const step of path) {
          assert(map.walkable(step));
          assert.equal(Math.abs(previous.x - step.x) + Math.abs(previous.y - step.y), 1);
          previous = step;
        }
        assert.deepEqual(previous, o.door);
      }
    }
  });
}
test("Earth • water, obstacles, invalid targets and territory determinism", () => {
  const city = mapFor("world");
  for (const target of [
    { x: 20, y: 37 },
    { x: 26, y: 29 },
    { x: -1, y: 0 },
    { x: 5.2, y: 12 },
    { x: NaN, y: 0 },
  ])
    assert.equal(routeTo(city, city.spawn, target), null);
  assert(routeTo(city, city.spawn, { x: 11, y: 38 }));
  assert(!routeTo(city, { x: 26, y: 30 }, { x: 26, y: 25 }, 5));
  const first = territory("aaaaaaaa");
  assert.deepEqual(["bbbbbbbb", "aaaaaaaa"].map(territory)[1], first);
});

test("Earth • street and bridge hit testing inverts the city projection", () => {
  const city = mapFor("world");
  for (let x = 1; x < city.width; x++)
    for (let y = 1; y < city.height; y++) {
      if (city.walkable({ x, y })) {
        assert.deepEqual(streetTile(...streetPoint(x, y)), { x, y });
        assert.ok(routeTo(city, city.spawn, { x, y }), "isolated tile " + x + "," + y);
      }
    }
});

test("East Arch crosses only via the deck and the stadium route runs behind HQ", () => {
  const city = mapFor("world");
  const path = routeTo(city, city.spawn, { x: 53, y: 26 });
  assert.deepEqual(
    path.filter((t) => t.x >= 47).map((p) => p.y),
    Array(7).fill(26),
  );
  for (const [x, y] of [
    [1520, 710],
    [1020, 913],
    [1260, 815],
    [818, 665],
    [795, 510],
    [850, 235],
  ]) {
    assert.equal(city.walkable(streetTile(x, y)), false);
  }
  const [hq, stadium] = ["hq", "stadium"].map((id) => city.objects.find((o) => o.id === id).door);
  assert.deepEqual(streetPoint(hq.x, hq.y), [810, 580]);
  assert.deepEqual(streetPoint(stadium.x, stadium.y), [840, 360]);
  assert(routeTo(city, hq, stadium).some((t) => t.y === 15 && t.x >= 26 && t.x <= 29));
});
