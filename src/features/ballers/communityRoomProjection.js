export const floorLevel = Math.sin(-.20);
export const floorRingCenter = .43;

const plateAngle = .48;

export function communityRoomLens({ width, height, headroom }) {
  const arenaHeight = height + headroom;
  const plateHeight = Math.min(388, Math.max(206, height * .475));
  const focal = Math.max(arenaHeight * .72, width * .37);
  const centerY = arenaHeight * .511 - headroom;
  const centerDepth = .22 + floorRingCenter;
  const footY = centerY - floorLevel * focal / centerDepth + Math.min(68, arenaHeight * .107);
  const step = width * .59;
  const radius = step * centerDepth / (focal * Math.sin(plateAngle) + step * (1 - Math.cos(plateAngle)));
  return { width, plateHeight, focal, centerY, radius, step, footY };
}

export function projectCommunityPlate(offset, room) {
  // The featured plate stands over the center of the arena's painted floor rings.
  const angle = Math.max(-.83, Math.min(.83, offset * plateAngle));
  const depth = .22 + floorRingCenter - room.radius * (1 - Math.cos(angle));
  const scale = .90 ** (Math.abs(angle) / plateAngle);
  const x = Math.sin(angle) * room.radius * room.focal / depth;
  const beyondRing = Math.max(0, Math.abs(offset) - 1.3) * Math.sign(offset) * room.width;
  return {
    "--bl-arc-x": x + beyondRing + "px",
    "--bl-arc-floor": room.centerY - floorLevel * room.focal / depth + "px",
    "--bl-arc-yaw": -angle * 20 + "deg",
    "--bl-arc-scale": scale,
    "--bl-arc-order": Math.max(1, 100 - Math.round(Math.abs(offset) * 18)),
  };
}
