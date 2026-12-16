export const floorLevel = Math.sin(-.20);
export const floorRingCenter = .43;

const plateAngle = .48;
const plateDepth = .366;

export function communityRoomLens({ width, height, headroom }) {
  const arenaHeight = height + headroom;
  const plateHeight = Math.min(400, Math.max(210, height * .49));
  // Match the static arena camera so plates and floor details share one projection.
  const focal = Math.max(arenaHeight * .74, width * .37);
  const centerY = arenaHeight * .49 - headroom;
  const centerDepth = .22 + plateDepth;
  const step = width * .59;
  const radius = step * centerDepth / (focal * Math.sin(plateAngle) + step * (1 - Math.cos(plateAngle)));
  return { width, plateHeight, focal, centerY, radius, step };
}

export function projectCommunityFloor(offset, room) {
  const angle = Math.max(-.83, Math.min(.83, offset * plateAngle));
  const depth = .22 + plateDepth - room.radius * (1 - Math.cos(angle));
  return {
    x: Math.sin(angle) * room.radius * room.focal / depth,
    y: room.centerY - floorLevel * room.focal / depth,
    angle,
  };
}

export function projectCommunityPlate(offset, room) {
  const { x, y, angle } = projectCommunityFloor(offset, room);
  const scale = .85 ** (Math.abs(angle) / plateAngle);
  const beyondRing = Math.max(0, Math.abs(offset) - 1.3) * Math.sign(offset) * room.width;
  return {
    "--bl-arc-x": x + beyondRing + "px",
    "--bl-arc-floor": y + "px",
    "--bl-arc-yaw": -angle * 30 + "deg",
    "--bl-arc-scale": scale,
    "--bl-arc-order": Math.max(1, 100 - Math.round(Math.abs(offset) * 18)),
  };
}
