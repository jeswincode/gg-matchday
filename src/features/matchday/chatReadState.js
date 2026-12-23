// Chat has no server read receipts. Store a minimal, account/community-scoped
// cursor on this browser; never store messages or infer identity from names.
export function latestChatEntry(entries, now = Date.now()) {
  if (!Array.isArray(entries)) return null;
  let latest = null;
  for (const entry of entries) {
    const time = Number(entry.createdAt);
    if (!Number.isFinite(time) || time <= 0 || !entry.id ||
        (entry.expiresAt && Number(entry.expiresAt) <= now)) continue;
    const candidate = { time, id: String(entry.id) };
    if (!latest || candidate.time > latest.time ||
        (candidate.time === latest.time && candidate.id > latest.id)) latest = candidate;
  }
  return latest;
}

function chatKey(session) {
  const account = session?.get("account");
  const community = session?.get("community");
  return account && community ? "ballers-chat-read:" + JSON.stringify([community, account]) : null;
}

function previousCursor(session, storage) {
  const memory = session?.get("chat-read");
  const key = chatKey(session);
  try {
    const stored = key && JSON.parse(storage?.getItem(key) || "null");
    if (stored && Number.isFinite(stored.time) && typeof stored.id === "string" &&
        (!memory || stored.time > memory.time || (stored.time === memory.time && stored.id > memory.id))) return stored;
  } catch { /* Storage may be blocked in this browser. */ }
  return memory || null;
}

export function hasUnreadChat(session, entries, now = Date.now(), storage) {
  if (!chatKey(session)) return false;
  const latest = latestChatEntry(entries, now);
  const read = previousCursor(session, storage);
  return Boolean(latest && (!read || latest.time > read.time || (latest.time === read.time && latest.id > read.id)));
}

export function markChatRead(session, entries, now = Date.now(), storage) {
  const key = chatKey(session);
  const latest = latestChatEntry(entries, now);
  const current = previousCursor(session, storage);
  if (!key || !latest || (current && (latest.time < current.time ||
      (latest.time === current.time && latest.id <= current.id)))) return;
  session.set("chat-read", latest);
  try { storage?.setItem(key, JSON.stringify(latest)); } catch { /* Memory fallback. */ }
}

export function chatStorage() {
  try { return window.localStorage; } catch { return null; }
}
