import { useEffect, useState } from "react";
import { API_URL, authenticatedFetch } from "../../lib/api";
import { createRequestAbortScope } from "../../lib/requestAbortScope.js";

const endpoint = API_URL + "/presence";

export default function useBallersPresence(enabled, accountKey) {
  const [presence, setPresence] = useState(null);

  useEffect(() => {
    if (!enabled) return;
    const lifetime = new AbortController();
    let pending = false;
    async function refresh() {
      if (document.hidden || pending || lifetime.signal.aborted) return;
      pending = true;
      const { signal, dispose } = createRequestAbortScope(lifetime.signal, 8000);
      try {
        const response = accountKey
          ? await authenticatedFetch(endpoint, { method: "POST", signal })
          : await fetch(endpoint, { cache: "no-store", signal });
        if (!response.ok) throw new Error("Presence unavailable");
        const next = await response.json();
        if (!Number.isSafeInteger(next.count) || next.count < 0 || !Number.isSafeInteger(next.windowSeconds)) {
          throw new Error("Invalid presence response");
        }
        if (!lifetime.signal.aborted) {
          setPresence(previous => previous?.count === next.count && previous.windowSeconds === next.windowSeconds
            ? previous : next);
        }
      } catch {
        if (!lifetime.signal.aborted) setPresence(null);
      } finally {
        dispose();
        pending = false;
      }
    }

    void refresh();
    const timer = window.setInterval(refresh, 20_000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("online", refresh);
    return () => {
      lifetime.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("online", refresh);
    };
  }, [enabled, accountKey]);

  return presence;
}
