// The Community World entrance is revealed at New Year's midnight in India.
export const COMMUNITY_WORLD_RELEASE_AT = Date.parse("2027-01-01T00:00:00+05:30");

export function communityWorldReleaseStatus(now = Date.now()) {
  return {
    releaseAt: COMMUNITY_WORLD_RELEASE_AT,
    serverNow: now,
    revealed: Number.isFinite(now) && now >= COMMUNITY_WORLD_RELEASE_AT,
  };
}

// Only the authoritative server response permits displaying the entrance.
// A device clock, cached old result or invalid timestamp cannot open it early.
export function isCommunityWorldRevealed(status) {
  return status?.revealed === true
    && status.releaseAt === COMMUNITY_WORLD_RELEASE_AT
    && Number.isFinite(status.serverNow)
    && status.serverNow >= COMMUNITY_WORLD_RELEASE_AT;
}

export function communityWorldStatusDelay(status) {
  if (status?.releaseAt !== COMMUNITY_WORLD_RELEASE_AT || !Number.isFinite(status?.serverNow)) return 60_000;
  const remaining = COMMUNITY_WORLD_RELEASE_AT - status.serverNow;
  if (remaining <= 0) return 60_000;
  return Math.max(1_000, Math.min(remaining, 15 * 60_000));
}
