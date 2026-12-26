import { useLayoutEffect, useRef } from "react";
import { flushSync } from "react-dom";
import { inboxTitles } from "../../lib/matchdayRoutes";

export function mobileDestination(route) {
  if (route.fixture || route.ballot) return "sheet";
  if (route.panel === "account") return "tab";
  if (route.panel) return inboxTitles[route.panel] || ["settings", "wrapped-archive"].includes(route.panel) ? "detail" : "sheet";
  if (route.match || route.player || route.highlight || route.action || route.tab === "players") return "detail";
  if (route.tab === "clubs" && (route.club || route.section !== "overview")) return "detail";
  return ["awards", "honours", "votes", "clasico"].includes(route.section) ? "detail" : "tab";
}

// Snapshots are short-lived, scoped to this workspace, and never stored in history.
// A newer navigation invalidates even a capture whose update callback hasn't run.
export function useMobileNavigation() {
  const pending = useRef(null);
  useLayoutEffect(() => () => {
    pending.current?.skipTransition();
    pending.current = null;
    delete document.documentElement.dataset.ballersMotion;
  }, []);

  return function navigate(direction, commit) {
    const root = document.documentElement;
    pending.current?.skipTransition();
    pending.current = null;
    delete root.dataset.ballersMotion;
    if (!direction || !document.startViewTransition ||
        !matchMedia("(max-width: 767px) and (prefers-reduced-motion: no-preference)").matches) {
      commit();
      return;
    }

    root.dataset.ballersMotion = direction;
    const transition = document.startViewTransition(() => {
      if (pending.current === transition) flushSync(commit);
    });
    pending.current = transition;
    // Skipping before the snapshot is ready rejects ready even when the
    // navigation finishes normally. The update itself is tracked by finished.
    transition.ready.catch(error => {
      if (error.name !== "AbortError") console.warn("Page transition unavailable", error);
    });
    transition.finished.finally(() => {
      if (pending.current !== transition) return;
      pending.current = null;
      delete root.dataset.ballersMotion;
    });
  };
}
