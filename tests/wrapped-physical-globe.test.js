import assert from "node:assert/strict";
import test from "node:test";
import {
  WRAPPED_FACES, WRAPPED_NORTH, faceRotation, dragRotation, nearestWrappedSlide, projectWrappedGlobe, interpolateRotation, rotateVector,
} from "../src/features/wrapped/wrappedGlobe.js";

const view = { width: 390, height: 844 };
const close = (a, b, epsilon = 1e-7) => Math.abs(a - b) < epsilon;

test("every permanent label has exactly the same upright geometry as its ball face at rest", () => {
  assert.equal(WRAPPED_FACES.length, 20);
  for (const viewport of [{ width: 320, height: 568 }, view, { width: 430, height: 932 }]) {
    for (let index = 0; index < WRAPPED_FACES.length; index++) {
      const projection = projectWrappedGlobe(viewport, faceRotation(index));
      const face = projection.faces[index];
      assert.equal(projection.faces.length, 20);
      assert.ok(face.visible);
      assert.ok(face.points.length >= 6);
      assert.ok(face.matrix.every((value, i) => close(value, [1, 0, 0, 1, 0, 0][i])));
      const xs = face.points.map(point => point[0]);
      const ys = face.points.map(point => point[1]);
      assert.ok(Math.min(...xs) < viewport.width / 2 && Math.max(...xs) > viewport.width / 2);
      assert.ok(Math.min(...ys) < viewport.height / 2 && Math.max(...ys) > viewport.height / 2);
      WRAPPED_FACES[index].panel.forEach((corner, i) => {
        const rotated = rotateVector(faceRotation(index), corner);
        const expected = [projection.x + rotated[0] * projection.radius, projection.y - rotated[1] * projection.radius];
        assert.ok(close(face.points[i * 7][0], expected[0]) && close(face.points[i * 7][1], expected[1]));
      });
    }
  }
});

test("intermediate rotation moves and foreshortens permanent labels, including a vertical first-card drag", () => {
  const start = faceRotation(0);
  const vertical = dragRotation(start, 0, -160, view.width);
  const horizontal = dragRotation(start, -160, 0, view.width);
  const diagonal = dragRotation(start, -130, 130, view.width);
  const destinations = [vertical, horizontal, diagonal].map(orientation => nearestWrappedSlide(orientation, 20, 0));
  assert.equal(new Set(destinations).size, 3);
  assert.ok(destinations.every(index => index !== 0));
  for (const orientation of [dragRotation(start, 0, -65, view.width), vertical, horizontal, diagonal]) {
    const { faces } = projectWrappedGlobe(view, orientation);
    assert.ok(faces.filter(face => face.visible).length >= 2);
    for (const face of faces.filter(face => face.visible)) {
      const [a,b,c,d,x,y] = face.matrix;
      assert.ok(face.matrix.every(Number.isFinite));
      assert.ok(close(a * d - b * c, face.normal[2]));
      assert.ok(Number.isFinite(x) && Number.isFinite(y));
      assert.ok(face.points.every(point => point.every(Number.isFinite)));
      if (face.normal[2] < .8) assert.ok(a * d - b * c < .8);
    }
  }
  // Partial turns between any two selected labels continue to expose the
  // same set of physical faces: no changing chart identities are needed.
  const midway = projectWrappedGlobe(view, interpolateRotation(start, faceRotation(destinations[0]), .5));
  assert.ok(midway.faces.filter(face => face.visible).length >= 2);
});

test("trackball accumulates curved drags and never settles on an unpopulated face", () => {
  const start = faceRotation(0);
  let spun = start;
  for (const [dx, dy] of [[80,0],[0,80],[-80,0],[0,-80]]) spun = dragRotation(spun, dx, dy, view.width);
  const dot = spun.reduce((sum, n, i) => sum + n * start[i], 0);
  assert.ok(Math.abs(dot) < .9999, "a closed drag loop still rotates a physical trackball");
  for (const populated of [1, 3, 9, 20]) {
    for (const orientation of [spun, dragRotation(start, -130, 130, view.width), faceRotation(19)]) {
      const index = nearestWrappedSlide(orientation, populated, 0);
      assert.ok(index >= 0 && index < populated);
      const facing = projectWrappedGlobe(view, orientation).faces.slice(0, populated).map(face => face.normal[2]);
      assert.ok(facing[index] >= Math.max(...facing) - .00021);
    }
  }
});

test("all printed labels align with one geographic north pole, including neighbours of the players face", () => {
  for (let i = 0; i < WRAPPED_FACES.length; i++) {
    const rotation = faceRotation(i);
    const north = rotateVector(rotation, WRAPPED_NORTH);
    assert.ok(close(north[0], 0));
    assert.ok(north[1] > .5);
    // Under any fixed globe orientation, each face's projected up is
    // precisely the tangent component of the SAME geographic north.
    const arbitrary = dragRotation(rotation, 47, -82, view.width);
    const projected = projectWrappedGlobe(view, arbitrary);
    const pole = rotateVector(arbitrary, WRAPPED_NORTH);
    projected.faces.forEach(({ normal, matrix }) => {
      const along = normal.reduce((sum, value, j) => sum + value * pole[j], 0);
      const tangent = pole.map((value, j) => value - along * normal[j]);
      const length = Math.hypot(...tangent);
      assert.ok(close(-matrix[2], tangent[0] / length));
      assert.ok(close(matrix[3], tangent[1] / length));
    });
  }
  const players = projectWrappedGlobe(view, faceRotation(2));
  const below = players.faces.filter(face => face.visible && face.normal[1] < -.3);
  assert.ok(below.length > 0);
  assert.ok(below.every(face => face.matrix[3] > 0), "nearby prints below the players face are upright too");
});
