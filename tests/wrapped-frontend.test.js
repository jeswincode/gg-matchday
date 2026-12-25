import assert from "node:assert/strict";
import test from "node:test";
import { makeWrappedDust, wrappedDustPosition, wrappedShot, groundedWrappedBall, WRAPPED_DUST, WRAPPED_SKILL_BALL_RADIUS } from "../src/features/wrapped/wrappedAnimation.js";
import { WRAPPED_FACES, faceRotation, rotateVector, interpolateRotation, dragRotation, nearestWrappedSlide, wovenCarbonFibre } from "../src/features/wrapped/wrappedGlobe.js";

test("Wrapped dust stays a distributed cloud above the dock and converges without flattening into a line", () => {
  const origin = { left: 18, top: 300, width: 350, height: 70 };
  const tiles = Array.from({ length: 5 }, (_, index) => ({ left: 12 + index * 75, right: 80 + index * 75, top: 710 }));
  const target = { x: 280, y: 701.5, radius: 8.5 };
  const dust = makeWrappedDust(origin);
  assert.ok(dust.length >= 1500);
  assert.ok(dust.length <= 2100);
  assert.ok(dust.every(p => p.x >= origin.left && p.x <= origin.left + origin.width));
  assert.equal(new Set(dust.map(p => Math.floor((p.x - origin.left) / (origin.width / 24)))).size, 24);
  assert.equal(new Set(dust.map(p => p.tile)).size, 5);
  const spread = values => Math.max(...values) - Math.min(...values);
  assert.ok(spread(dust.map(p => p.cloudHeight)) > 25);
  assert.ok(spread(dust.map(p => p.arrival)) > .9);
  const gathering = dust.map(p => wrappedDustPosition(p, WRAPPED_DUST.collectAt + 150, tiles, target));
  assert.ok(spread(gathering.map(p => p.y)) > 25, "the dust cannot collapse into a horizontal line");
  const early = dust.map(p => wrappedDustPosition(p, WRAPPED_DUST.collectAt + 250, tiles, target));
  const later = dust.map(p => wrappedDustPosition(p, WRAPPED_DUST.kickAt - 150, tiles, target));
  assert.ok(spread(later.map(p => p.x)) < spread(early.map(p => p.x)) * .2);
  for (const particle of dust) {
    const arrive = WRAPPED_DUST.collectAt - 350 + particle.arrival * 740;
    const before = wrappedDustPosition(particle, arrive - .01, tiles, target);
    const landed = wrappedDustPosition(particle, arrive, tiles, target);
    assert.ok(landed.x >= tiles[particle.tile].left && landed.x <= tiles[particle.tile].right);
    assert.ok(landed.y < tiles[particle.tile].top && landed.y > tiles[particle.tile].top - 36);
    assert.ok(Math.hypot(before.x - landed.x, before.y - landed.y) < .05, "arrival is continuous");
    const fused = wrappedDustPosition(particle, WRAPPED_DUST.kickAt, tiles, target);
    assert.ok(Math.hypot(fused.x - target.x, fused.y - target.y) < target.radius);
    assert.equal(fused.opacity, 0);
  }
});

test("Wrapped ball retains its native contact radius and accelerates into the lens", () => {
  const start = { x: 270, y: 711, radius: 8.5 }, viewport = { width: 390, height: 844 };
  const shot = time => wrappedShot(start, viewport, time);
  assert.deepEqual([shot(0).x, shot(0).y, shot(0).radius], [start.x, start.y, start.radius]);
  assert.ok(shot(.4).radius > shot(.2).radius);
  assert.ok(shot(.99).radius - shot(.9).radius > shot(.3).radius - shot(.2).radius);
  assert.ok(shot(.5).radius >= start.radius * 3);
  assert.ok(shot(.8).radius >= start.radius * 12);
  assert.equal(shot(1).x, viewport.width / 2);
  assert.equal(shot(1).y, viewport.height / 2);
  assert.ok(shot(1).radius >= Math.max(viewport.width, viewport.height / 2));
});

test("All-Stars globe has 20 unique hexagonal surfaces and contiguous face rotation", () => {
  assert.equal(WRAPPED_FACES.length, 20);
  assert.equal(new Set(WRAPPED_FACES.map(f => f.indices.slice().sort().join(","))).size, 20);
  for (const [index, face] of WRAPPED_FACES.entries()) {
    assert.equal(face.panel.length, 6);
    const orientation = faceRotation(index);
    const front = rotateVector(orientation, face.normal);
    assert.ok(Math.abs(front[0]) < 1e-7 && Math.abs(front[1]) < 1e-7 && Math.abs(front[2] - 1) < 1e-7);
    assert.equal(nearestWrappedSlide(orientation, 20, index), index);
    if (index > 0) assert.equal(face.indices.filter(i => WRAPPED_FACES[index - 1].indices.includes(i)).length, 2);
  }
  const a = faceRotation(0), b = faceRotation(1);
  assert.ok(Math.abs(Math.hypot(...interpolateRotation(a, b, .5)) - 1) < 1e-7);
  const rotated = dragRotation(a, 100, 70, 390);
  assert.ok(rotated.every(Number.isFinite));
  assert.notDeepEqual(rotated, a);
});

test("Carbon twill has perpendicular alternating bundles with a four-cell repeat", () => {
  const size = 28;
  const neutral = new Uint8ClampedArray(size * size * 4).fill(120);
  const weave = wovenCarbonFibre(neutral, size, 100);
  const at = (x, y) => weave[(y * size + x) * 4];
  // The crossing on the third cell changes the direction of the filament
  // grooves. Their contrast is higher across a bundle than along it.
  const spread = values => Math.max(...values) - Math.min(...values);
  const row = (x, y) => Array.from({ length: 7 }, (_, i) => at(x + i, y));
  const col = (x, y) => Array.from({ length: 7 }, (_, i) => at(x, y + i));
  assert.ok(spread(col(3, 0)) > spread(row(0, 3)) * 2);
  assert.ok(spread(row(14, 3)) > spread(col(17, 0)) * 2);
  assert.ok(spread(Array.from(weave.filter((_, i) => i % 4 === 0))) > 40);
  assert.ok(weave.every((value, i) => i % 4 !== 3 || value === 255));
  assert.deepEqual(weave, wovenCarbonFibre(neutral, size, 100));
});

test("the reveal ball rests on the standing support before the kick, not the raised boot", () => {
  const viewport = { width: 390, height: 844 };
  const dock = { x: 190, floor: 730 };
  for (const geometry of [
    { x: 68, y: 738, contactX: 108, contactY: 716 },
    { x: 330, y: 738, contactX: 290, contactY: 718 },
    { x: 190, y: 730, contactX: 150, contactY: 710 },
    null,
  ]) {
    const ball = groundedWrappedBall(geometry, dock, viewport);
    assert.equal(ball.radius, WRAPPED_SKILL_BALL_RADIUS);
    assert.ok(Math.abs(ball.y + ball.radius * .92 - (geometry?.y ?? dock.floor)) < .001);
    assert.equal(ball.x, geometry?.contactX ?? dock.x);
    assert.equal(wrappedShot(ball, viewport, 0).y, ball.y);
  }
});
