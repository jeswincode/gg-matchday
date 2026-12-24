import { clamp } from "./companionWorld.js";

const footprint = 15;
const near = 6;

export function readPitch(room) {
  const element = room.pitch;
  if (!element) return null;
  const rect = element.getBoundingClientRect();
  // Geometry is relative to the entire pitch, not its currently visible
  // viewport slice. Scrolling during a tour cannot change a player's target.
  const left = rect.left + footprint;
  const right = rect.right - footprint;
  const top = rect.top + footprint;
  const bottom = rect.bottom - footprint;
  if (right - left < 65 || bottom - top < 65) return null;
  const visible = { left: Math.max(left, room.left + footprint),
    right: Math.min(right, room.right - footprint), top: Math.max(top, room.playTop + footprint),
    bottom: Math.min(bottom, room.playBottom - footprint) };

  const cards = [...element.querySelectorAll("[data-companion-pitch-slot] > :first-child")]
    .map(card => ({ box: card.getBoundingClientRect(), spot: card.parentElement.dataset }));
  const bounds = { left, right, top, bottom };
  const standable = ([x, y]) => x >= left && x <= right && y >= top && y <= bottom &&
    !cards.some(({ box }) => x > box.left - footprint && x < box.right + footprint &&
      y > box.top - footprint && y < box.bottom + footprint);
  const players = cards.flatMap(({ box, spot }) => {
    if (!spot.companionPlayer) return [];
    const x = (box.left + box.right) / 2;
    const y = (box.top + box.bottom) / 2;
    const candidates = [[x, box.bottom + footprint + near], [x, box.top - footprint - near],
      [box.left - footprint - near, y], [box.right + footprint + near, y]];
    const point = candidates.find(standable);
    return point ? [{ id: spot.companionPlayer, note: spot.companionNote, x: point[0], y: point[1], faceX: x, faceY: y }] : [];
  });
  const visiblePlayers = players.filter(player => player.x >= visible.left && player.x <= visible.right &&
    player.y >= visible.top && player.y <= visible.bottom);
  function entryAt(x, y) {
    const point = [clamp(x, visible.left, visible.right), clamp(y, visible.top, visible.bottom)];
    if (standable(point) || !visiblePlayers.length) return { x: point[0], y: point[1] };
    const distance = player => Math.hypot(player.x - point[0], player.y - point[1]);
    return visiblePlayers.reduce((nearest, player) => distance(player) < distance(nearest) ? player : nearest);
  }
  return { ...bounds, visible, visiblePlayers, rect, players, element, entryAt, formation: element.dataset.companionPitch,
    lineupSize: cards.filter(({ spot }) => spot.companionPlayer).length };
}

export function walkOnPitch(from, to, progress) {
  const t = clamp(progress, 0, 1);
  const eased = t * t * (3 - 2 * t);
  return { x: from.x + (to.x - from.x) * eased, y: from.y + (to.y - from.y) * eased };
}

export function pitchHeading(dx, dy) {
  return Math.atan2(dx, -dy) * 180 / Math.PI;
}
