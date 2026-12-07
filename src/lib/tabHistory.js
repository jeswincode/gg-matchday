import { useEffect, useEffectEvent, useLayoutEffect } from "react";
import { matchdayUrl, readMatchdayRoute } from "./matchdayRoutes";

export function readWorkspace() {
  return readMatchdayRoute().tab === "clubs" ? "clubs" : "matchday";
}

export function readTab() {
  const route = readMatchdayRoute();
  return route.tab === "clubs" ? route.section === "bookings" ? "matches" : route.section : route.tab;
}

export function pushTab(workspace, tab) {
  const url = matchdayUrl(workspace === "clubs" ? { tab: "clubs", section: tab === "matches" ? "bookings" : tab } : { tab });
  if (url.href !== window.location.href) window.history.pushState(null, "", url);
}

export function useTabHistory(onBackForward, manageScroll = false) {
  const restore = useEffectEvent(onBackForward);
  useEffect(() => {
    const previous = window.history.scrollRestoration;
    if (manageScroll) window.history.scrollRestoration = "manual";
    const onPop = () => restore(readWorkspace(), readTab());
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      if (manageScroll) window.history.scrollRestoration = previous;
    };
  }, [manageScroll]);
}

const positions = new Map();

export function readTabScroll(id, tab) {
  return positions.get(id + ":" + tab) ?? 0;
}

export function saveTabScroll(id, tab) {
  if (id) positions.set(id + ":" + tab, window.scrollY);
}

export function useTabScroll(id, tab) {
  useLayoutEffect(() => {
    if (!id) return undefined;
    window.scrollTo({ top: readTabScroll(id, tab), behavior: "instant" });
    const save = () => saveTabScroll(id, tab);
    window.addEventListener("scroll", save, { passive: true });
    return () => window.removeEventListener("scroll", save);
  }, [id, tab]);
}
