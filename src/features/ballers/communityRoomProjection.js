export const floorLevel = Math.sin(-.20);
export const floorRingCenter = .43;
export const communityRingRadius = .44;

const centerDepth = .22 + floorRingCenter + communityRingRadius;
const plateAngle = 1.02;

export function communityRoomLens(width, height) {
  const plateHeight = Math.min(400, Math.max(210, height * .49));
  const focal = Math.max(height * .74, width * .37);
  const floorAnchor = height * .575 + plateHeight / 2;
  return {
    width, plateHeight, focal, floorAnchor,
    centerY: floorAnchor + floorLevel * focal / centerDepth,
    step: communityRingRadius * plateAngle * focal / centerDepth,
  };
}

export function projectCommunityPlate(offset, room) {
  // The far edge makes the center of the ring sit higher than its sides.
  const angle = Math.max(-1.5, Math.min(1.5, offset * plateAngle));
  const depth = .22 + floorRingCenter + communityRingRadius * Math.cos(angle);
  const scale = .82 ** (Math.abs(angle) / plateAngle);
  const x = Math.sin(angle) * communityRingRadius * room.focal / depth;
  const beyondRing = Math.max(0, Math.abs(offset) - 1.3) * Math.sign(offset) * room.width;
  return {
    "--bl-arc-x": x + beyondRing + "px",
    "--bl-arc-floor": room.centerY - floorLevel * room.focal / depth + "px",
    "--bl-arc-yaw": -angle * 24 + "deg",
    "--bl-arc-scale": scale,
    "--bl-arc-order": Math.max(1, 100 - Math.round(Math.abs(offset) * 18)),
  };
}
