import { seasonStart } from "./seasonCalendar.js";

export const WRAPPED_YEAR = 2026;
export const WRAPPED_RELEASE_AT = +seasonStart(WRAPPED_YEAR + 1);

export function wrappedReleaseStatus(now = Date.now()) {
  return {
    revealed: Number.isFinite(now) && now >= WRAPPED_RELEASE_AT,
    releaseAt: WRAPPED_RELEASE_AT,
    serverNow: now,
    year: WRAPPED_YEAR,
  };
}

// The server, not the device's clock, is the source of release authority.
export function isWrappedRevealed(status) {
  return status?.revealed === true && status.year === WRAPPED_YEAR &&
    status.releaseAt === WRAPPED_RELEASE_AT && Number.isFinite(status.serverNow) &&
    status.serverNow >= WRAPPED_RELEASE_AT;
}

// Private previews arrive only in an authenticated, no-store server
// response. A public `revealed` flag is never forged to bypass the cutoff.
export function isWrappedPreview(status) {
  return status?.preview === true && status.revealed === false && status.year === WRAPPED_YEAR &&
    status.releaseAt === WRAPPED_RELEASE_AT && Number.isFinite(status.serverNow) &&
    status.serverNow < WRAPPED_RELEASE_AT;
}

export function wrappedStatusDelay(status) {
  if (status?.releaseAt !== WRAPPED_RELEASE_AT || status.year !== WRAPPED_YEAR ||
      !Number.isFinite(status.serverNow)) return 60_000;
  if (status.serverNow >= WRAPPED_RELEASE_AT) return 60_000;
  return Math.max(1_000, Math.min(15 * 60_000, WRAPPED_RELEASE_AT - status.serverNow));
}
