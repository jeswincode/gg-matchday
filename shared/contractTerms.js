// IST has a fixed offset. Preserve wall time and milliseconds across month ends.
const offset = 330 * 60000;
const local = date => new Date(+new Date(date) + offset);
export const reviewDeadline = now => new Date(+now + 7 * 86400000);
export function rollingExpiry(start) {
  const d = local(start);
  const month = d.getUTCMonth() + 2;
  const last = new Date(Date.UTC(d.getUTCFullYear(), month + 1, 0)).getUTCDate();
  return new Date(d.setUTCMonth(month, Math.min(last, d.getUTCDate())) - offset);
}
export function returnEligibleAt(exit) {
  const d = local(exit);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - d.getUTCMonth() % 2 + 2, 1) - offset);
}
export const recallThreshold = size => Math.ceil(size * 0.75);
