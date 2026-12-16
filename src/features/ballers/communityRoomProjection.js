export const floorLevel = Math.sin(-.20);
export const floorRingCenter = .43;

const plateAngle = 1.02;

export function communityRoomLens({ width, height, headroom }) {
  const arenaHeight = height + headroom;
  const plateHeight = Math.min(400, Math.max(210, height * .49));
  const focal = Math.max(arenaHeight * .74, width * .37);
  const centerY = arenaHeight * .49 - headroom;
  const floorAnchor = height * .575 + plateHeight / 2;
  const centerDepth = -floorLevel * focal / (floorAnchor - centerY);
  const radius = centerDepth * .39;
  return {
    width, plateHeight, focal, centerY, centerDepth, radius,
    step: radius * plateAngle * focal / centerDepth,
  };
}

export function projectCommunityPlate(offset, room, pitch) {
  // Follow a far edge on the existing floor so the center sits higher than the sides.
  const angle = Math.max(-1.5, Math.min(1.5, offset * plateAngle));
  const z = room.centerDepth - .22 - room.radius * (1 - Math.cos(angle));
  const depth = .22 + z * Math.cos(pitch) + floorLevel * Math.sin(pitch);
  const up = floorLevel * Math.cos(pitch) - z * Math.sin(pitch);
  const scale = .82 ** (Math.abs(angle) / plateAngle);
  const x = Math.sin(angle) * room.radius * room.focal / depth;
  const beyondRing = Math.max(0, Math.abs(offset) - 1.3) * Math.sign(offset) * room.width;
  return {
    "--bl-arc-x": x + beyondRing + "px",
    "--bl-arc-floor": room.centerY - up * room.focal / depth + "px",
    "--bl-arc-yaw": -angle * 24 + "deg",
    "--bl-arc-scale": scale,
    "--bl-arc-order": Math.max(1, 100 - Math.round(Math.abs(offset) * 18)),
  };
}
