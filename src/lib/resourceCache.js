// One short-lived, memory-only cache for workspace-scoped GETs. A request
// owns just its own key; invalidating another resource must not invalidate
// the useful result, and a discarded request may never refill its old key.
export function createResourceCache({ ttl = 15_000, maxEntries = 180, now = Date.now } = {}) {
  const cache = new Map();
  const pending = new Map();

  function forget(key) {
    cache.delete(key);
    pending.delete(key);
  }

  function invalidate(prefixes) {
    const matches = path => !prefixes || prefixes.some(prefix => (
      path === prefix || path.startsWith(prefix + "/") || path.startsWith(prefix + "?")
    ));
    for (const entries of [cache, pending]) {
      for (const [key, entry] of entries) {
        if (matches(entry.path)) entries.delete(key);
      }
    }
  }

  function remember(key, path, value) {
    // Bound both stale pagination/filter results and total retained data. The
    // insertion order is updated on each hit so frequently used pages stay warm.
    const clock = now();
    for (const [oldKey, entry] of cache) {
      if (entry.until <= clock) cache.delete(oldKey);
    }
    cache.set(key, { path, value, until: clock + ttl });
    while (cache.size > maxEntries) cache.delete(cache.keys().next().value);
  }

  function read(key, path, load, { share = true, store = true, fresh = false } = {}) {
    if (fresh) forget(key);
    if (!share || fresh) return Promise.resolve().then(load);
    const hit = cache.get(key);
    if (store && hit?.until > now()) {
      cache.delete(key);
      cache.set(key, hit);
      return Promise.resolve(hit.value);
    }
    cache.delete(key);
    const running = pending.get(key);
    if (running) return running.task;

    const entry = { path };
    entry.task = Promise.resolve().then(load).then(value => {
      if (store && pending.get(key) === entry) remember(key, path, value);
      return value;
    }).finally(() => {
      if (pending.get(key) === entry) pending.delete(key);
    });
    pending.set(key, entry);
    return entry.task;
  }

  return { read, invalidate };
}
