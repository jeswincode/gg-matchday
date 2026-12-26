// All map locations are normalized so desktop and mobile share the same positions.
export const WIDTH = 1536;
export const HEIGHT = 1024;
export const SPAWN = [0.498, 0.695];
export const FACILITIES = {
  district: { name: "Club district", label: [0.308, 0.198], door: [0.319, 0.275] },
  stadium: { name: "Stadium", label: [0.652, 0.300], door: [0.641, 0.407] },
  hq: { name: "Headquarters", label: [0.315, 0.475], door: [0.309, 0.576] },
  plaza: { name: "Plaza", label: [0.500, 0.535], door: [0.5, 0.665] },
  arcade: { name: "Arcade", label: [0.316, 0.746], door: [0.325, 0.878] },
  training: { name: "Training ground", label: [0.710, 0.785], door: [0.706, 0.869] },
};
const nodes = {
  spawn: SPAWN, left: [0.399, 0.646], mid: [0.461, 0.487], upper: [0.482, 0.390],
  upper2: [0.443, 0.31], stadiumWalk: [0.564, 0.385], east: [0.595, 0.653],
  east2: [0.702, 0.57], east3: [0.733, 0.457], low1: [0.468, 0.776],
  low2: [0.395, 0.824], low3: [0.532, 0.768], low4: [0.616, 0.832],
  ...Object.fromEntries(Object.entries(FACILITIES).map(([id, facility]) => [id, facility.door])),
};
const edges = [
  ["spawn", "plaza"], ["spawn", "left"], ["left", "hq"], ["hq", "mid"],
  ["mid", "upper"], ["upper", "upper2"], ["upper2", "district"],
  ["upper", "stadiumWalk"], ["stadiumWalk", "stadium"], ["spawn", "east"],
  ["east", "east2"], ["east2", "east3"], ["east3", "stadium"], ["spawn", "low1"],
  ["low1", "low2"], ["low2", "arcade"], ["spawn", "low3"], ["low3", "low4"], ["low4", "training"],
];
export const CLUB_SLOTS = [
  { label: [0.327, 0.218], door: [0.345, 0.333] },
  { label: [0.706, 0.238], door: [0.694, 0.350] },
  { label: [0.310, 0.685], door: [0.322, 0.806] },
  { label: [0.706, 0.690], door: [0.705, 0.805] },
];
export function distance(a, b) {
  return Math.hypot((a[0] - b[0]) * WIDTH, (a[1] - b[1]) * HEIGHT);
}
export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}
function nearestNode(point) {
  return Object.keys(nodes).reduce((best, key) => distance(point, nodes[key]) < distance(point, nodes[best]) ? key : best, "spawn");
}
export function pathToFacility(point, id) {
  if (!nodes[id] || !FACILITIES[id]) return [];
  const start = nearestNode(point);
  const work = [[start]];
  const seen = new Set([start]);
  while (work.length) {
    const path = work.shift();
    const last = path.at(-1);
    if (last === id) return [point, ...path.map(key => nodes[key])];
    for (const [a,b] of edges) {
      const next = a === last ? b : b === last ? a : null;
      if (next && !seen.has(next)) {
        seen.add(next);
        work.push([...path, next]);
      }
    }
  }
  return [];
}
export function pathToClub(point, slot) {
  const entrance = CLUB_SLOTS[slot]?.door;
  if (!entrance) return [];
  const lower = [0.50, 0.610];
  const west = [0.386, 0.405];
  const east = [0.611, 0.385];
  if (slot === 0) return [point, lower, [0.405, 0.585], west, entrance];
  if (slot === 1) return [point, lower, [0.60, 0.585], east, entrance];
  if (slot === 2) return [point, lower, [0.42, 0.731], entrance];
  return [point, lower, [0.60, 0.738], entrance];
}
