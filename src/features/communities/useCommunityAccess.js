import { useCallback, useEffect, useEffectEvent, useRef } from "react";
import { communityPages, communityRequest } from "./communityApi";
import { auth } from "../../firebase";
import { createEntrySessionRecovery } from "./entrySession";

const wakeWindow = 68_000;
const ordinaryWindow = 12_000;
const backoff = [1000, 3000];
const startupBackoff = [5000, 10_000, 20_000];

function transient(error) {
  return error.retryable || error.code === "auth/network-request-failed";
}

// One deadline per stage, including token acquisition, backoff and all directory pages.
async function readStage(read, parent, duration, startup) {
  parent.throwIfAborted();
  const controller = new AbortController();
  const signal = AbortSignal.any([parent, controller.signal]);
  const timeout = window.setTimeout(() => controller.abort(new DOMException("Timed out", "TimeoutError")), duration);
  let delay;
  const aborted = new Promise((_, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason), { once: true });
  });
  try {
    for (let attempt = 0; ; attempt++) {
      signal.throwIfAborted();
      try {
        return await Promise.race([read(signal), aborted]);
      } catch (error) {
        if (!startup || signal.aborted || !transient(error) || attempt >= backoff.length) throw error;
        await Promise.race([new Promise(resolve => { delay = window.setTimeout(resolve, backoff[attempt]); }), aborted]);
      }
    }
  } finally {
    window.clearTimeout(timeout);
    window.clearTimeout(delay);
  }
}

export default function useCommunityAccess({ onMemberships, onStartup, onError }) {
  const requestRefresh = useRef(null);
  const accept = useEffectEvent(onMemberships);
  const report = useEffectEvent(onStartup);
  const reportError = useEffectEvent(onError);

  useEffect(() => {
    let disposed = false;
    let current = null;
    let established = false;
    let terminal = false;
    let refreshQueued = false;
    let offline = !navigator.onLine;
    let retryAt = Infinity;
    let retryTimer;
    let failures = 0;

    function scheduleRetry() {
      const delay = startupBackoff[Math.min(failures++, startupBackoff.length - 1)];
      retryAt = Date.now() + delay;
      retryTimer = window.setTimeout(checkStartup, delay);
    }

    function checkStartup() {
      if (!established && !current && !disposed && !document.hidden && !offline && Date.now() >= retryAt) {
        void load("waiting");
      }
    }

    async function load(phase = "connecting") {
      if (disposed || terminal || current) return;
      if (offline) {
        if (!established) report({ phase: "offline" });
        return;
      }
      window.clearTimeout(retryTimer);
      retryAt = Infinity;
      const startup = !established;
      current = new AbortController();
      const { signal } = current;
      if (startup) report({ phase });
      const recover = createEntrySessionRecovery(() => auth?.currentUser);
      try {
        // /me synchronizes founding membership. Never start a directory read before it succeeds.
        const me = await readStage(s => recover(sig => communityRequest("/me", { signal: sig }), s), signal,
          startup ? wakeWindow : ordinaryWindow, startup);
        signal.throwIfAborted();
        const memberships = await readStage(s => recover(sig => communityPages("/directory", sig), s), signal, ordinaryWindow, startup);
        signal.throwIfAborted();
        established = true;
        if (startup) report({ phase: "ready" });
        accept(me, memberships);
      } catch (error) {
        if (disposed || signal.aborted || error.name === "AbortError") return;
        if (error.status === 401 || ["auth/user-token-expired", "auth/invalid-user-token", "auth/user-disabled"].includes(error.code)) {
          terminal = true;
          report({ phase: "expired" });
        } else if (error.status === 403) {
          terminal = true;
          report({ phase: "denied" });
        } else if (startup) {
          // Continue with capped backoff, even after the initial stage deadline or
          // an unexpected server response. Authentication failures remain terminal.
          report({ phase: "waiting" });
          scheduleRetry();
        } else {
          reportError("Couldn’t refresh your community access. Try again.");
        }
      } finally {
        current = null;
        if (refreshQueued && !disposed && !terminal && !offline) {
          refreshQueued = false;
          void load("waiting");
        }
      }
    }

    function check() {
      if (!document.hidden && !offline && established) void load("refresh");
      else checkStartup();
    }
    function disconnect() {
      offline = true;
      current?.abort();
      window.clearTimeout(retryTimer);
      if (!established) report({ phase: "offline" });
    }
    function reconnect() {
      if (!offline) return;
      offline = false;
      if (current) refreshQueued = true;
      else void load("waiting");
    }
    requestRefresh.current = () => {
      // A mutation during a background read needs a fresh snapshot after that read.
      if (current) refreshQueued = true;
      else void load();
    };
    // Avoid starting a discarded request during Strict Mode's effect setup check.
    queueMicrotask(() => void load());
    const timer = window.setInterval(check, 20_000);
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", checkStartup);
    window.addEventListener("online", reconnect);
    window.addEventListener("offline", disconnect);
    return () => {
      disposed = true;
      requestRefresh.current = null;
      current?.abort();
      window.clearInterval(timer);
      window.clearTimeout(retryTimer);
      document.removeEventListener("visibilitychange", checkStartup);
      window.removeEventListener("focus", check);
      window.removeEventListener("online", reconnect);
      window.removeEventListener("offline", disconnect);
    };
  }, []);

  return useCallback(() => requestRefresh.current?.(), []);
}
