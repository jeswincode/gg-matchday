import { useEffect, useState } from "react";
import { authenticatedFetch, matchdayApiBase } from "../../lib/api";

export function requestEarth(fallback) {
  const event = new CustomEvent("ballers:earth", { cancelable: true, detail: fallback });
  if (window.dispatchEvent(event)) fallback?.();
}

export function useEarthEntrance(account) {
  const [open, setOpen] = useState(false);
  const [resume, remember] = useState(null);
  useEffect(() => {
    if (!account) return;
    let pending, source, disposed = false;
    const scope = matchdayApiBase();
    async function check(event, direct = false) {
      event?.preventDefault();
      if (pending || disposed) return;
      const request = new AbortController();
      pending = request;
      source = document.activeElement;
      source?.setAttribute("aria-busy", "true");
      const timer = setTimeout(() => request.abort(), 8000);
      let playable = false;
      try {
        const response = await authenticatedFetch(scope + "/world/access", {
          cache: "no-store",
          signal: request.signal,
        });
        playable = response.ok && (await response.json()).playable === true;
      } catch {
        /* Keep the existing entrance closed. */
      } finally {
        clearTimeout(timer);
        source?.removeAttribute("aria-busy");
      }
      if (pending !== request || matchdayApiBase() !== scope) return;
      pending = null;
      if (!playable) {
        event?.detail?.();
        return;
      }
      if (history.state?.directory !== "ballers-earth") {
        remember(direct ? "world" : null);
        history.pushState({ ...history.state, directory: "ballers-earth" }, "");
      }
      setOpen(true);
    }
    function pop() {
      pending?.abort();
      pending = null;
      if (history.state?.directory === "ballers-earth") void check();
      else {
        setOpen(false);
        source?.focus({ preventScroll: true });
      }
    }
    // An admitted kingdom selected from the atlas changes workspace first,
    // then re-enters through the same authoritative entrance check.
    const destination = new URL(location.href);
    if (destination.searchParams.get("earth") === "1") {
      queueMicrotask(() => {
        if (disposed) return;
        destination.searchParams.delete("earth");
        history.replaceState(history.state, "", destination);
        void check(undefined, true);
      });
    }
    window.addEventListener("ballers:earth", check);
    window.addEventListener("popstate", pop);
    return () => {
      disposed = true;
      window.removeEventListener("ballers:earth", check);
      window.removeEventListener("popstate", pop);
      pending?.abort();
      pending = null;
    };
  }, [account]);
  return { open: !!account && open, resume, remember, hide: () => setOpen(false) };
}
