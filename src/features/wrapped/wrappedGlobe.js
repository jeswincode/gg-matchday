// The dual of an icosahedron yields 12 point-touching five-point stars and
// 20 six-sided white panels. Every panel is projected onto the same sphere;
// changing slides changes the viewing quaternion, not a stack of flat cards.
const PHI = (1 + Math.sqrt(5)) / 2;
const dot = (a, b) => a.reduce((value, n, index) => value + n * b[index], 0);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const add = (a, b) => a.map((n, index) => n + b[index]);
const scale = (a, n) => a.map(value => value * n);
const norm = a => scale(a, 1 / Math.hypot(...a));
const distance = (a, b) => Math.hypot(...a.map((n, index) => n - b[index]));
const mixVector = (a, b, t) => a.map((n, index) => n * (1 - t) + b[index] * t);
const vertices = [];
for (const a of [-1, 1]) for (const b of [-PHI, PHI]) vertices.push(norm([0, a, b]), norm([a, b, 0]), norm([b, 0, a]));
const edge = Math.min(...vertices.flatMap((a, i) => vertices.slice(i + 1).map(b => distance(a, b))));
const adjacent = (a, b) => Math.abs(distance(vertices[a], vertices[b]) - edge) < 1e-6;
const rawFaces = [];
for (let a = 0; a < vertices.length; a++) for (let b = a + 1; b < vertices.length; b++) for (let c = b + 1; c < vertices.length; c++) {
  if (!adjacent(a, b) || !adjacent(b, c) || !adjacent(c, a)) continue;
  const indices = [a, b, c];
  const normal = norm(add(add(vertices[a], vertices[b]), vertices[c]));
  if (dot(cross(vertices[a], vertices[b]), normal) < 0) indices.reverse();
  const panel = indices.flatMap((id, index) => {
    const corner = vertices[id];
    const previous = vertices[indices[(index + 2) % 3]];
    const next = vertices[indices[(index + 1) % 3]];
    const cut = norm(add(add(scale(corner, .67), scale(previous, .165)), scale(next, .165)));
    return [cut, norm(add(corner, next))];
  });
  rawFaces.push({ indices, normal, panel });
}

function adjacentFaces(i, j) { return rawFaces[i].indices.filter(value => rawFaces[j].indices.includes(value)).length === 2; }
function walkFaces(path) {
  if (path.length === rawFaces.length) return path;
  const last = path.at(-1);
  const neighbours = rawFaces.map((_, index) => index).filter(index => !path.includes(index) && adjacentFaces(last, index));
  for (const index of neighbours) {
    const route = walkFaces([...path, index]);
    if (route) return route;
  }
  return null;
}
const ordered = walkFaces([0]) || rawFaces.map((_, index) => index);
export const WRAPPED_FACES = ordered.map(index => rawFaces[index]);

const qNorm = q => scale(q, 1 / Math.hypot(...q));
export function multiplyRotation(a, b) {
  const [aw, ax, ay, az] = a;
  const [bw, bx, by, bz] = b;
  return [
    aw * bw - ax * bx - ay * by - az * bz,
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
  ];
}
export function axisRotation(axis, angle) { return [Math.cos(angle / 2), ...scale(axis, Math.sin(angle / 2))]; }
export function rotateVector(q, v) {
  const qv = q.slice(1);
  const t = scale(cross(qv, v), 2);
  return add(add(v, scale(t, q[0])), cross(qv, t));
}
function pointRotation(a, b) {
  const similarity = dot(a, b);
  if (similarity < -.9999) return axisRotation(norm(cross(a, Math.abs(a[0]) < .8 ? [1, 0, 0] : [0, 1, 0])), Math.PI);
  return qNorm([1 + similarity, ...cross(a, b)]);
}
export function interpolateRotation(a, b, amount) {
  let similarity = dot(a, b);
  let target = b;
  if (similarity < 0) { target = scale(b, -1); similarity = -similarity; }
  if (similarity > .9995) return qNorm(mixVector(a, target, amount));
  const theta = Math.acos(Math.min(1, similarity));
  return qNorm(add(scale(a, Math.sin((1 - amount) * theta)), scale(target, Math.sin(amount * theta))));
}
export function faceRotation(index) {
  const faceIndex = index % WRAPPED_FACES.length;
  const face = WRAPPED_FACES[faceIndex];
  const initial = pointRotation(face.normal, [0, 0, 1]);
  const top = rotateVector(initial, faceAxes[faceIndex].up);
  return multiplyRotation(axisRotation([0, 0, 1], Math.atan2(top[0], top[1])), initial);
}
export function dragRotation(rotation, dx, dy, width) {
  // A trackball increment rotates around the screen-plane axis perpendicular
  // to the drag. Applying successive increments preserves circular motion,
  // diagonal drags and roll instead of treating a gesture as a page swipe.
  const travel = Math.hypot(dx, dy);
  if (!travel) return rotation;
  const axis = [dy / travel, dx / travel, 0];
  return qNorm(multiplyRotation(axisRotation(axis, travel * Math.PI / Math.max(180, width)), rotation));
}
export function nearestWrappedSlide(rotation, count, current) {
  let index = current;
  let best = -Infinity;
  for (let i = 0; i < count; i++) {
    const facing = rotateVector(rotation, WRAPPED_FACES[i % WRAPPED_FACES.length].normal)[2];
    // If multiple slides reuse a physical panel, prefer the closest slide.
    const score = facing - Math.abs(i - current) * .00001;
    if (score > best) { best = score; index = i; }
  }
  return index;
}

// A keepsake can have deliberately empty faces. Use the actual physical
// indices, not the count of available highlights (the finale lives at 19).
export function nearestWrappedFace(rotation, indices, current) {
  let best = -Infinity, index = current;
  for (const candidate of indices) {
    const facing = rotateVector(rotation, WRAPPED_FACES[candidate].normal)[2];
    const score = facing - (candidate === current ? 0 : .00001);
    if (score > best) { best = score; index = candidate; }
  }
  return index;
}

// Hit-test the actual projected hexagons. A tap on a star or blank white
// surface does not accidentally reveal an unrelated story.
export function wrappedFaceAtPoint(projection, x, y, indices) {
  let hit = null, depth = -Infinity;
  function inside(points) {
    let contained = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const [ax, ay] = points[i], [bx, by] = points[j];
      if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) contained = !contained;
    }
    return contained;
  }
  for (const index of indices) {
    const face = projection.faces[index];
    if (face?.visible && face.normal[2] > depth && inside(face.points)) {
      hit = index;
      depth = face.normal[2];
    }
  }
  return hit;
}

function boundary(face, rotation) {
  const ring = face.panel.flatMap((point, index) => Array.from({ length: 7 }, (_, step) => rotateVector(rotation, norm(mixVector(point, face.panel[(index + 1) % face.panel.length], step / 7)))));
  const visible = [];
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    if (a[2] >= 0) visible.push(a);
    if ((a[2] >= 0) !== (b[2] >= 0)) visible.push(norm(mixVector(a, b, a[2] / (a[2] - b[2]))));
  }
  return visible;
}

// Choose one star centre as geographic north. No hexagon centre is at a
// pole, so every label has a well-defined meridian. Project that same
// north direction onto each face's tangent plane, exactly like labels
// printed on a globe. The axes stay fixed in ball space while dragging;
// settling aligns the selected face and its own geographic up to the camera.
export const WRAPPED_NORTH = Object.freeze(norm([0, -1, PHI]));
const faceAxes = WRAPPED_FACES.map(face => {
  const up = norm(add(WRAPPED_NORTH, scale(face.normal, -dot(WRAPPED_NORTH, face.normal))));
  return { up, right: cross(up, face.normal) };
});

export function projectWrappedGlobe(viewport, rotation, view = {}) {
  const { width, height } = viewport;
  const x = view.x ?? width / 2;
  const y = view.y ?? height / 2;
  const radius = view.radius ?? Math.max(width * 1.32, height * .68);
  const faces = WRAPPED_FACES.map((face, index) => {
    const normal = rotateVector(rotation, face.normal);
    // The stage canvas and the printed editorial face use exactly this
    // projected boundary (including the clipped back limb of the sphere).
    const points = boundary(face, rotation).map(point => [x + point[0] * radius, y - point[1] * radius]);
    const right = rotateVector(rotation, faceAxes[index].right);
    const up = rotateVector(rotation, faceAxes[index].up);
    // Screen +y is downward, unlike the world-space sphere. With a face
    // upright and front-facing this matrix is identity; on its way around
    // the ball it rotates and foreshortens with the body's quaternion.
    const matrix = [right[0], -right[1], -up[0], up[1], normal[0] * radius, -normal[1] * radius];
    const visible = normal[2] > .001 && points.length >= 3 &&
      Math.max(...points.map(point => point[0])) >= 0 && Math.min(...points.map(point => point[0])) <= width &&
      Math.max(...points.map(point => point[1])) >= 0 && Math.min(...points.map(point => point[1])) <= height;
    return { normal, points, matrix, visible };
  });
  return { x, y, radius, faces };
}

// Make a seamless two-dimensional tile from a pure material patch. A smooth
// overlap of four quadrants makes opposite edges meet at the same sampled
// position; no repeated patch boundaries or mirrored checker blocks. Keeping
// the texture small also preserves the fine carbon fibre weave at close zoom.
export function seamlessMaterialTile(source, size, contrast, lift) {
  const width = size * 2;
  const means = [0, 0, 0];
  for (let i = 0; i < source.length; i += 4) {
    for (let channel = 0; channel < 3; channel++) means[channel] += source[i + channel];
  }
  for (let channel = 0; channel < 3; channel++) means[channel] /= width * width;
  const output = new Uint8ClampedArray(size * size * 4);
  const smooth = t => t * t * (3 - 2 * t);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = smooth(x / size);
    const v = smooth(y / size);
    const first = (y * width + x) * 4;
    const right = first + size * 4;
    const below = first + size * width * 4;
    const opposite = below + size * 4;
    const target = (y * size + x) * 4;
    for (let c = 0; c < 3; c++) {
      const material =
        source[opposite + c] * (1 - u) * (1 - v) +
        source[below + c] * u * (1 - v) +
        source[right + c] * (1 - u) * v +
        source[first + c] * u * v;
      // Retain the sampled weave and palette, but flatten patch-scale
      // specular contrast. The globe's broad sheen supplies the lighting.
      output[target + c] = Math.min(246, means[c] + lift[c]) + (material - means[c]) * contrast;
    }
    output[target + 3] = 255;
  }
  return output;
}

// A 2-over/2-under carbon twill: perpendicular woven bundles, with each
// adjacent row offset by one bundle. Use a whole number of four-bundle
// repeats so the shallow specular filament grooves tile without a seam.
// The approved asset provides the colour; macro shading and seams belong
// to the projected globe rather than the tiny repeated material.
export function wovenCarbonFibre(source, size, strength) {
  const out = new Uint8ClampedArray(source.length);
  const bundle = size / 4;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const row = Math.floor(y / bundle);
    const col = Math.floor(x / bundle);
    const horizontal = (row + col) % 4 < 2;
    const across = ((horizontal ? y : x) % bundle + .5) / bundle;
    const along = ((horizontal ? x : y) % bundle + .5) / bundle;
    const arc = Math.pow(Math.sin(across * Math.PI), .66);
    // Two adjacent crossings form a single uninterrupted fibre bundle.
    const crossing = ((row + col) % 4) % 2;
    const ends = Math.sin((crossing + along) * Math.PI / 2);
    const filament = Math.cos(across * Math.PI * 8) * .055;
    const highlight = (horizontal ? .025 : -.045) + .60 * arc + .075 * ends + filament - .43;
    const index = (y * size + x) * 4;
    for (let c = 0; c < 3; c++) {
      out[index + c] = source[index + c] + highlight * strength * (c === 2 ? 1.1 : 1);
    }
    out[index + 3] = 255;
  }
  return out;
}

export function globeTextures(context, image, filter, gold = false) {
  if (!image || !image.complete || !image.naturalWidth) return null;
  const size = 28;
  function material(x, y, span, contrast, lift, adjustment, weaveStrength) {
    const sample = document.createElement("canvas");
    sample.width = sample.height = size * 2;
    const sampleContext = sample.getContext("2d", { willReadFrequently: true });
    if (!sampleContext) return null;
    sampleContext.imageSmoothingQuality = "high";
    sampleContext.filter = adjustment;
    sampleContext.drawImage(image, image.naturalWidth * x, image.naturalHeight * y,
      image.naturalWidth * span, image.naturalHeight * span, 0, 0, sample.width, sample.height);
    const pixels = sampleContext.getImageData(0, 0, sample.width, sample.height).data;
    const tile = document.createElement("canvas");
    tile.width = tile.height = size;
    const tileContext = tile.getContext("2d");
    if (!tileContext) return null;
    const texture = wovenCarbonFibre(seamlessMaterialTile(pixels, size, contrast, lift), size, weaveStrength);
    tileContext.putImageData(new ImageData(texture, size, size), 0, 0);
    return context.createPattern(tile, "repeat");
  }
  // The approved image's central violet star and upper white panel have
  // verified, fully interior material patches. Neither includes a seam,
  // neighbouring panel or sphere edge. Use the same selected material filter
  // and preserve subtle white weave without clipping white highlights.
  return {
    purple: material(.46, .45, .12, .12, gold ? [11, 13, 4] : [-29, -13, -23], filter, 103),
    white: material(.54, .21, .10, .12, [13, 13, 16], "none", 13),
  };
}

export function drawWrappedGlobe(ctx, viewport, rotation, textures, projection = projectWrappedGlobe(viewport, rotation), gold = false) {
  const { width, height } = viewport;
  if (!(width > 0 && height > 0)) return;
  const { x, y, radius, faces } = projection;
  ctx.clearRect(0, 0, width, height);
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.clip();

  // Move the fine twill with the ball during a drag or face rotation, not
  // like a stationary screen overlay. A bounded offset avoids loss of
  // fidelity at the pole where the projected texture basis gets narrow.
  const materialAxis = rotateVector(rotation, [1, 0, 0]);
  const materialOrigin = rotateVector(rotation, [0, 0, 1]);
  const textureMatrix = new DOMMatrix()
    .translate(x + materialOrigin[0] * 24, y - materialOrigin[1] * 24)
    .rotate(Math.atan2(-materialAxis[1], materialAxis[0]) * 180 / Math.PI);
  textures?.purple?.setTransform(textureMatrix);
  textures?.white?.setTransform(textureMatrix);
  ctx.fillStyle = textures?.purple || (gold ? "#b68b41" : "#843cc0");
  ctx.fillRect(0, 0, width, height);
  for (const { points, normal } of faces) {
    if (points.length < 3) continue;
    ctx.beginPath();
    points.forEach(([a, b], i) => {
      if (i === 0) ctx.moveTo(a, b);
      else ctx.lineTo(a, b);
    });
    ctx.closePath();
    const brightness = Math.max(.1, dot(normal, norm([-.25, .5, 1])));
    ctx.fillStyle = textures?.white || "#f0eef4";
    ctx.fill();
    // Raised, pearl-white panels receive individually oriented highlights.
    // The double seam gives the star points a tangible molded edge.
    const light = ctx.createLinearGradient(x - radius * .34, y - radius * .52,
      x + radius * .24, y + radius * .58);
    light.addColorStop(0, "rgba(255,255,255,.17)");
    light.addColorStop(.59, "rgba(255,255,255,0)");
    light.addColorStop(1, (gold ? "rgba(43,27,8," : "rgba(27,14,46,") + (.10 + (1 - brightness) * .24) + ")");
    ctx.fillStyle = light;
    ctx.fill();
    ctx.strokeStyle = gold ? "rgba(40,24,6,.72)" : "rgba(24,10,39,.72)";
    ctx.lineWidth = Math.max(2.4, width * .007);
    ctx.stroke();
    ctx.strokeStyle = gold ? "rgba(255,228,172,.60)" : "rgba(237,212,255,.60)";
    ctx.lineWidth = Math.max(.7, width * .0022);
    ctx.stroke();
  }

  const sheen = ctx.createRadialGradient(x - radius * .20, y - radius * .35, radius * .035, x, y, radius);
  sheen.addColorStop(0, gold ? "rgba(255,242,203,.27)" : "rgba(254,234,255,.27)");
  sheen.addColorStop(.31, gold ? "rgba(255,242,203,.09)" : "rgba(254,234,255,.09)");
  sheen.addColorStop(.53, "rgba(255,255,255,0)");
  sheen.addColorStop(.80, gold ? "rgba(43,27,8,.23)" : "rgba(21,6,42,.23)");
  sheen.addColorStop(1, gold ? "rgba(20,12,4,.62)" : "rgba(9,2,21,.62)");
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}
