// Calendar periods in Ballers use Indian Standard Time, independent of device timezone.
export const SEASON_TIME_ZONE = "Asia/Kolkata";
const OFFSET = 330 * 60_000;
const local = value => new Date(+new Date(value) + OFFSET);
export const seasonYear = (value = new Date()) => local(value).getUTCFullYear();
export const seasonMonth = (value = new Date()) => local(value).getUTCMonth() + 1;
export const seasonStart = (year, month = 1) => new Date(Date.UTC(year, month - 1, 1) - OFFSET);
export const nextSeasonMidnight = (value = new Date()) => {
  const d = local(value);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1) - OFFSET);
};
export const isClosedPeriod = (year, month, now = new Date()) =>
  +now >= +(month ? seasonStart(year, month + 1) : seasonStart(year + 1));
