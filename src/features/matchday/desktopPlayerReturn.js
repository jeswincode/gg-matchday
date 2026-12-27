// A profile can unmount its originating chapter. Keep the local list viewport
// as well as the page position already recorded by the route owner.
const scrollArea = ".gg-table-scroll, .player-list, .ballers-rank-list ol";

export function playerOrigin(control) {
  const key = control?.closest("[data-player-origin]")?.dataset.playerOrigin;
  if (!key) return null;
  const list = control.closest(scrollArea);
  return { key, top: list?.scrollTop, left: list?.scrollLeft };
}

export function restorePlayerOrigin(origin, pageTop) {
  const controller = new AbortController();
  const observer = new MutationObserver(restore);
  const timeout = window.setTimeout(cancel, 5000);
  function cancel() {
    observer.disconnect();
    controller.abort();
    window.clearTimeout(timeout);
  }
  function restore() {
    const row = document.querySelector(`[data-player-origin="${CSS.escape(origin.key)}"]`);
    const control = row?.matches("button,input") ? row : row?.querySelector("button");
    if (!control) return;
    cancel();
    if (origin.top != null) {
      control.closest(scrollArea)?.scrollTo({ top: origin.top, left: origin.left, behavior: "instant" });
    }
    window.scrollTo({ top: pageTop, behavior: "instant" });
    control.focus({ preventScroll: true });
  }
  for (const type of ["pointerdown", "keydown", "wheel"]) {
    document.addEventListener(type, cancel, { capture: true, passive: true, signal: controller.signal });
  }
  observer.observe(document.getElementById("root"), { childList: true, subtree: true });
  restore();
  return cancel;
}
