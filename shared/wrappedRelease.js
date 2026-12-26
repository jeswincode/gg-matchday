import { seasonStart, seasonYear } from "./seasonCalendar.js";

// The first Wrapped edition. Kept as a default for pure/offline builders.
export const WRAPPED_YEAR = 2026;
export const WRAPPED_RELEASE_AT = +seasonStart(WRAPPED_YEAR + 1);
export const validWrappedYear = year => Number.isInteger(year) && year >= WRAPPED_YEAR && year <= 2100;
export const wrappedReleaseAt = year => validWrappedYear(year) ? +seasonStart(year + 1) : NaN;
export const latestWrappedYear = (now = Date.now()) => Math.max(WRAPPED_YEAR, seasonYear(now) - 1);

export function wrappedReleaseStatus(now = Date.now(), year = latestWrappedYear(now)) {
  const releaseAt = wrappedReleaseAt(year);
  return { revealed: Number.isFinite(now) && Number.isFinite(releaseAt) && now >= releaseAt, releaseAt, serverNow: now, year };
}

function validStatus(status) {
  return validWrappedYear(status?.year) && status.releaseAt === wrappedReleaseAt(status.year) && Number.isFinite(status.serverNow);
}
export function isWrappedRevealed(status) {
  return validStatus(status) && status.revealed === true && status.serverNow >= status.releaseAt;
}
export function isWrappedPreview(status) {
  return validStatus(status) && status.preview === true && status.revealed === false &&
    status.year === seasonYear(status.serverNow) && status.serverNow < status.releaseAt;
}
export function wrappedStatusDelay(status) {
  if (!validStatus(status)) return 60_000;
  const boundary = status.revealed ? wrappedReleaseAt(latestWrappedYear(status.serverNow) + 1) : status.releaseAt;
  return Math.max(1_000, Math.min(15 * 60_000, (boundary || status.serverNow + 60_000) - status.serverNow));
}
