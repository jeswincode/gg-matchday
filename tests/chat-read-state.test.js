import { test } from "node:test";
import assert from "node:assert/strict";
import { hasUnreadChat, latestChatEntry, markChatRead } from "../src/features/matchday/chatReadState.js";
const session = (account = "memberA", community = "communityA") => new Map([["account", account], ["community", community]]);
const entry = (time, id = "a", expiresAt = 100000) => ({ createdAt: time, id, expiresAt });
const storage = () => {
  const values = new Map();
  return { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) };
};

test("chat cursor is scoped by account and community, persists locally, and detects new entries", () => {
  const store = storage(), first = session(), messages = [entry(1000), entry(1010, "b")];
  assert.equal(hasUnreadChat(first, messages, 2000, store), true);
  markChatRead(first, messages, 2000, store);
  assert.equal(hasUnreadChat(first, messages, 2000, store), false);
  assert.equal(hasUnreadChat(session(), messages, 2000, store), false);
  assert.equal(hasUnreadChat(session("memberB"), messages, 2000, store), true);
  assert.equal(hasUnreadChat(session("memberA", "communityB"), messages, 2000, store), true);
  assert.equal(hasUnreadChat(first, [...messages, entry(1010, "c")], 2000, store), true);
  assert.equal(hasUnreadChat(first, [...messages, entry(1020, "a")], 2000, store), true);
  // A stale payload cannot roll the cursor backwards.
  markChatRead(first, [entry(900)], 2000, store);
  assert.equal(hasUnreadChat(session(), messages, 2000, store), false);
});

test("expired, invalid and unavailable messages do not display an unread badge", () => {
  assert.equal(latestChatEntry([entry(100, "a", 500), { createdAt: "bad", id: "b" }], 1000), null);
  assert.equal(hasUnreadChat(session(), [entry(100, "a", 500)], 1000, storage()), false);
  assert.equal(hasUnreadChat(session(), undefined, 1000, storage()), false);
  assert.equal(hasUnreadChat(new Map(), [entry(100)], 1000, storage()), false);
});

test("read cursor falls back to session memory when localStorage is blocked", () => {
  const memory = session(), blocked = { getItem: () => { throw Error("blocked"); }, setItem: () => { throw Error("blocked"); } };
  markChatRead(memory, [entry(100)], 1000, blocked);
  assert.equal(hasUnreadChat(memory, [entry(100)], 1000, blocked), false);
});
