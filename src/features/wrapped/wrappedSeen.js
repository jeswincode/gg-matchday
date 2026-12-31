import { validWrappedYear, isWrappedRevealed } from "../../../shared/wrappedRelease.js";

// Scope contains the authenticated community, account and linked player.
// Persist only a boolean flag on this device; never persist recap statistics.
const prefix = "gg-wrapped-seen-v1:";
const memory = new Set();
export function wrappedSeenKey(scope, year) {
  return typeof scope === "string" && scope.length > 0 && validWrappedYear(year)
    ? prefix + JSON.stringify([scope, year]) : null;
}
function publishedKey(scope, recap) {
  return recap && !recap.preview && isWrappedRevealed(recap) ? wrappedSeenKey(scope, recap.year) : null;
}
export function hasSeenWrapped(scope, recap, storage) {
  const key = publishedKey(scope, recap);
  if (!key) return false;
  try { return (storage ?? globalThis.localStorage)?.getItem(key) === "1" || memory.has(key); }
  catch { return memory.has(key); }
}
export function markWrappedSeen(scope, recap, storage) {
  const key = publishedKey(scope, recap);
  if (!key) return;
  if (memory.size >= 128 && !memory.has(key)) memory.delete(memory.values().next().value);
  memory.add(key);
  try { (storage ?? globalThis.localStorage)?.setItem(key, "1"); }
  catch { /* A blocked/quota-full browser can still revisit in this session. */ }
}
