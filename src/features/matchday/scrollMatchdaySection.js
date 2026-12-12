export function scrollMatchdaySection(id, instant = false) {
  const target = document.getElementById(id);
  if (!target?.getClientRects().length || target.closest("[inert], [hidden]")) return false;
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: "start", behavior: instant || matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  return true;
}

export function holdGroupedSectionPosition(id) {
  const target = document.getElementById(id);
  const workspace = target?.closest("[data-grouped-page]");
  if (!workspace) return null;

  const position = () => target.getBoundingClientRect().top + window.scrollY;
  let top = position();
  const observer = new ResizeObserver(() => {
    if (!target.isConnected || document.activeElement !== target) return stop();
    const next = position();
    if (Math.abs(next - top) < 1) return;
    top = next;
    target.scrollIntoView({ block: "start", behavior: "instant" });
  });
  const events = ["wheel", "pointerdown", "keydown"];
  function stop() {
    observer.disconnect();
    for (const event of events) window.removeEventListener(event, stop, true);
  }

  observer.observe(workspace);
  for (const event of events) window.addEventListener(event, stop, { capture: true, passive: true });
  return stop;
}
