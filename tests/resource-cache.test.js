import assert from "node:assert/strict";
import test from "node:test";
import { createResourceCache } from "../src/lib/resourceCache.js";

function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

test("parallel readers share a GET; invalidating another family preserves the warm result", async () => {
  const cache = createResourceCache();
  const load = deferred();
  let calls = 0;
  const read = () => cache.read("current:/clubs", "/clubs", () => { calls++; return load.promise; });
  const a = read();
  const b = read();
  cache.invalidate(["/stats", "/matches"]);
  load.resolve({ revision: 1 });
  assert.deepEqual(await a, { revision: 1 });
  assert.deepEqual(await b, { revision: 1 });
  assert.deepEqual(await read(), { revision: 1 });
  assert.equal(calls, 1, "navigation should reuse the unaffected Clubs result");
});

test("a discarded in-flight result cannot replace the newer result or pending ownership", async () => {
  const cache = createResourceCache();
  const old = deferred();
  const current = deferred();
  const stale = cache.read("current:/matches?limit=50", "/matches?limit=50", () => old.promise);
  cache.invalidate(["/matches"]);
  const latest = cache.read("current:/matches?limit=50", "/matches?limit=50", () => current.promise);
  old.resolve("old match");
  assert.equal(await stale, "old match");
  // The old promise has finished, but must not remove the new pending GET.
  let duplicates = 0;
  const duplicate = cache.read("current:/matches?limit=50", "/matches?limit=50", () => { duplicates++; });
  current.resolve("new match");
  assert.equal(await latest, "new match");
  assert.equal(await duplicate, "new match");
  assert.equal(duplicates, 0);
  assert.equal(await cache.read("current:/matches?limit=50", "/matches?limit=50", () => "wrong"), "new match");
});

test("no-store reads bypass cached and pending results and cannot warm the cache", async () => {
  const cache = createResourceCache();
  const read = (load, options) => cache.read("clubs", "/clubs", load, options);
  assert.equal(await read(() => "cached"), "cached");
  assert.equal(await read(() => "manual retry", { fresh: true }), "manual retry");
  const old = deferred();
  const pending = read(() => old.promise);
  assert.equal(await read(() => "fresh server response", { fresh: true }), "fresh server response");
  old.resolve("obsolete request");
  assert.equal(await pending, "obsolete request");
  assert.equal(await read(() => "fresh navigation"), "fresh navigation");
  assert.equal(await read(() => "wrong"), "fresh navigation");
});

test("independent abortable requests do not share or overwrite the canonical read", async () => {
  const cache = createResourceCache();
  const load = deferred();
  const slow = cache.read("guest", "/clubs", () => load.promise, { share: false });
  const fresh = await cache.read("guest", "/clubs", () => "canonical");
  load.resolve("old data");
  await slow;
  assert.equal(fresh, "canonical");
  assert.equal(await cache.read("guest", "/clubs", () => "wrong"), "canonical");
});

test("cache remains scoped, bounded, and expiring", async () => {
  let now = 10;
  const cache = createResourceCache({ ttl: 5, maxEntries: 2, now: () => now });
  const read = (key, value) => cache.read(key, "/stats", () => value);
  assert.equal(await read("workspace-a:player-1", "first"), "first");
  assert.equal(await read("workspace-b:player-1", "second"), "second");
  assert.equal(await read("workspace-a:player-1", "wrong"), "first");
  assert.equal(await read("workspace-a:player-2", "third"), "third");
  assert.equal(await read("workspace-b:player-1", "reloaded"), "reloaded");
  now += 6;
  assert.equal(await read("workspace-a:player-2", "expired"), "expired");
  cache.invalidate();
  assert.equal(await read("workspace-a:player-2", "cleared"), "cleared");
});

test("chat/notifications can share simultaneous reads but not retain stale data", async () => {
  const cache = createResourceCache();
  const load = deferred();
  const first = cache.read("chat", "/chat", () => load.promise, { store: false });
  const second = cache.read("chat", "/chat", () => "wrong", { store: false });
  load.resolve("message");
  assert.equal(await first, "message");
  assert.equal(await second, "message");
  assert.equal(await cache.read("chat", "/chat", () => "new message", { store: false }), "new message");
});
