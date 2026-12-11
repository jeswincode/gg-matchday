export function scrollMatchdaySection(id, instant = false) {
  const target = document.getElementById(id);
  if (!target?.getClientRects().length || target.closest("[inert], [hidden]")) return false;
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: "start", behavior: instant || matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  return true;
}
