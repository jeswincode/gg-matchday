import { useCallback, useEffect, useEffectEvent, useRef } from "react";
import { communityPages, communityRequest } from "./communityApi";

const wakeWindow = 68_000;
const ordinaryWindow = 12_000;
const backoff = [1000, 3000];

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
    let refreshQueued = false;
    let offline = !navigator.onLine;
    let retryAt = Infinity;
    let failedStage;

    function retry() {
      if (!established && !current && !disposed) void load("retrying");
    }

    async function load(phase = "connecting") {
      if (disposed || current) return;
      if (offline) {
        if (!established) report({ phase: "offline", retry });
        return;
      }
      retryAt = Infinity;
      const startup = !established;
      current = new AbortController();
      const { signal } = current;
      const background = phase === "refresh";
      if (startup) report(background
        ? { phase: "failed", stage: failedStage, retry, checking: true }
        : { phase, retry });
      let stage = "account";
      try {
        // /me synchronizes founding membership. Never start a directory read before it succeeds.
        const me = await readStage(s => communityRequest("/me", { signal: s }), signal,
          startup ? wakeWindow : ordinaryWindow, startup && !background);
        signal.throwIfAborted();
        stage = "directory";
        const memberships = await readStage(s => communityPages("/directory", s), signal, ordinaryWindow, startup && !background);
        signal.throwIfAborted();
        established = true;
        if (startup) report({ phase: "ready" });
        accept(me, memberships);
      } catch (error) {
        if (disposed || signal.aborted) return;
        if (error.status === 401 || ["auth/user-token-expired", "auth/invalid-user-token", "auth/user-disabled"].includes(error.code)) {
          report({ phase: "expired" });
        } else if (error.status === 403) {
          report({ phase: "denied" });
        } else if (startup) {
          // Keep the original visible-page checks, but do not repeatedly announce a failed probe.
          if (transient(error) || error.name === "TimeoutError") retryAt = Date.now() + 10_000;
          failedStage = background ? failedStage : stage;
          report({ phase: "failed", stage: failedStage, retry });
        } else {
          reportError("Couldn’t refresh your community access. Try again.");
        }
      } finally {
        current = null;
        if (refreshQueued && !disposed && !offline) {
          refreshQueued = false;
          void load("retrying");
        }
      }
    }

    function check() {
      if (!document.hidden && !offline && (established || Date.now() >= retryAt)) void load("refresh");
    }
    function disconnect() {
      offline = true;
      current?.abort();
      if (!established) report({ phase: "offline", retry });
    }
    function reconnect() {
      if (!offline) return;
      offline = false;
      if (current) refreshQueued = true;
      else void load("retrying");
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
    window.addEventListener("online", reconnect);
    window.addEventListener("offline", disconnect);
    return () => {
      disposed = true;
      requestRefresh.current = null;
      current?.abort();
      window.clearInterval(timer);
      window.removeEventListener("focus", check);
      window.removeEventListener("online", reconnect);
      window.removeEventListener("offline", disconnect);
    };
  }, []);

  return useCallback(() => requestRefresh.current?.(), []);
}
