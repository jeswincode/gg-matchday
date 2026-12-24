import assert from "node:assert/strict";
import test from "node:test";

const turn = () => new Promise(resolve => setImmediate(resolve));
const flush = async () => { for (let i = 0; i < 4; i++) await turn(); };

test("live updates do not retry or fetch hidden/offline data, and reconnect immediately on return", async t => {
  const descriptors = Object.fromEntries(["window", "document", "navigator"]
    .map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  const window = new EventTarget();
  const document = new EventTarget();
  document.hidden = false;
  const navigator = { onLine: true };
  let id = 0;
  const timers = new Map();
  window.setTimeout = (callback, delay) => { timers.set(++id, { callback, delay }); return id; };
  window.clearTimeout = token => timers.delete(token);
  window.setInterval = window.setTimeout;
  window.clearInterval = window.clearTimeout;
  for (const [key, value] of Object.entries({ window, document, navigator })) {
    Object.defineProperty(globalThis, key, { configurable: true, value });
  }

  let connections = 0;
  let stream;
  let release;
  const invalidated = [];
  t.mock.module("../src/lib/api.js", {
    exports: {
      API_URL: "http://unit.test/api",
      invalidateResources: paths => invalidated.push(paths),
      authenticatedFetch: async (_url, { signal }) => {
        connections++;
        if (connections === 1) return new Response(null, { status: 503 });
        return new Promise(resolve => {
          release = () => resolve(new Response(new ReadableStream({
            start(controller) {
              stream = controller;
              signal.addEventListener("abort", () => {
                try { controller.close(); } catch { /* Already closed. */ }
              }, { once: true });
            },
          })));
        });
      },
    },
  });

  let stop;
  try {
    const { subscribeToLiveUpdates } = await import("../src/lib/liveData.js");
    const playerUpdates = [];
    stop = subscribeToLiveUpdates("/live/profile-updates", ["matchday"], id => playerUpdates.push(id));
    await flush();
    assert.equal(connections, 1);
    assert.ok([...timers.values()].some(timer => timer.delay === 1_000));
    document.hidden = true;
    document.dispatchEvent(new Event("visibilitychange"));
    assert.deepEqual([...timers.values()].map(timer => timer.delay), [20_000]);
    window.dispatchEvent(new Event("online"));
    await flush();
    assert.equal(connections, 1);
    assert.equal(invalidated.length, 0);

    document.hidden = false;
    document.dispatchEvent(new Event("visibilitychange"));
    window.dispatchEvent(new Event("online"));
    await flush();
    assert.equal(connections, 2, "foreground event reconnects without waiting for backoff");
    assert.ok(invalidated.length >= 1);
    release();
    await flush();
    const encode = text => new TextEncoder().encode(text);
    stream.enqueue(encode("event: ready\ndata: {}\n\n"));
    await flush();
    document.hidden = true;
    document.dispatchEvent(new Event("visibilitychange"));
    invalidated.length = 0;
    const playerId = "65a000000000000000000002";
    stream.enqueue(encode('event: data-updated\ndata: ["matchday"]\n\n' +
      'event: profile-updated\ndata: {"playerId":"' + playerId + '"}\n\n'));
    await flush();
    assert.equal(invalidated.length, 0);
    assert.deepEqual(playerUpdates, []);

    document.hidden = false;
    navigator.onLine = false;
    document.dispatchEvent(new Event("visibilitychange"));
    await flush();
    assert.equal(invalidated.length, 0);
    navigator.onLine = true;
    window.dispatchEvent(new Event("online"));
    await flush();
    assert.equal(connections, 2, "existing connection is retained");
    assert.equal(invalidated.length, 1, "missed matchday resources are revalidated");
    assert.ok(invalidated[0].includes("/players") && invalidated[0].includes("/matches"));
    stream.enqueue(encode('event: profile-updated\ndata: {"playerId":"' + playerId + '"}\n\n'));
    await flush();
    assert.deepEqual(playerUpdates, [playerId], "foreground profile event is delivered");
  } finally {
    stop?.();
    await flush();
    for (const [key, descriptor] of Object.entries(descriptors)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
});
