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
  const face = WRAPPED_FACES[index % WRAPPED_FACES.length];
  const initial = pointRotation(face.normal, [0, 0, 1]);
  const top = rotateVector(initial, face.panel[0]);
  return multiplyRotation(axisRotation([0, 0, 1], Math.atan2(top[0], top[1])), initial);
}
export function dragRotation(rotation, dx, dy, width) {
  const yaw = axisRotation([0, 1, 0], dx * Math.PI / Math.max(180, width));
  const pitch = axisRotation([1, 0, 0], dy * Math.PI / Math.max(180, width));
  return qNorm(multiplyRotation(pitch, multiplyRotation(yaw, rotation)));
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

export function globeTextures(context, image, filter) {
  if (!image || !image.complete || !image.naturalWidth) return null;
  const crop = (x, y, span) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 96;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.filter = filter;
    const box = image.naturalWidth * span;
    ctx.drawImage(image, image.naturalWidth * x, image.naturalHeight * y, box, box, 0, 0, 96, 96);
    return context.createPattern(canvas, "repeat");
  };
  // These two interior samples retain the actual woven carbon-fibre material
  // and approved violet/white colours rather than synthesising replacement art.
  return { purple: crop(.466, .438, .065), white: crop(.44, .20, .065) };
}

export function drawWrappedGlobe(ctx, viewport, rotation, textures) {
  const { width, height } = viewport;
  if (!(width > 0 && height > 0)) return;
  const x = width / 2;
  const y = height / 2;
  const radius = Math.max(width * 1.32, height * .68);
  ctx.clearRect(0, 0, width, height);
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.clip();

  ctx.fillStyle = textures?.purple || "#9842dc";
  ctx.fillRect(0, 0, width, height);
  for (const face of WRAPPED_FACES) {
    const points = boundary(face, rotation);
    if (points.length < 3) continue;
    ctx.beginPath();
    points.forEach((point, i) => {
      const a = x + point[0] * radius;
      const b = y - point[1] * radius;
      if (i === 0) ctx.moveTo(a, b);
      else ctx.lineTo(a, b);
    });
    ctx.closePath();
    const normal = rotateVector(rotation, face.normal);
    const brightness = Math.max(.1, dot(normal, norm([-.25, .5, 1])));
    ctx.fillStyle = textures?.white || "#f0eef4";
    ctx.fill();
    ctx.fillStyle = "rgba(21,11,34," + (1 - brightness) * .28 + ")";
    ctx.fill();
    ctx.strokeStyle = "#512482";
    ctx.lineWidth = Math.max(1.2, width * .004);
    ctx.stroke();
  }

  const sheen = ctx.createRadialGradient(x - radius * .26, y - radius * .37, radius * .04, x, y, radius);
  sheen.addColorStop(0, "rgba(254,230,255,.22)");
  sheen.addColorStop(.52, "rgba(255,255,255,0)");
  sheen.addColorStop(.84, "rgba(16,4,39,.12)");
  sheen.addColorStop(1, "rgba(9,2,21,.55)");
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}
