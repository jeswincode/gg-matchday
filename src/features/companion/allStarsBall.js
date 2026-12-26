// One approved carbon-fibre football, encoded at two resolutions. The theme
// changes only its material treatment, never the artwork, silhouette or physics.
export const ALL_STARS_BALL_LARGE = "/ballers-all-stars/ball-carbon-fibre.webp";
export const ALL_STARS_BALL_SMALL = "/ballers-all-stars/ball-carbon-fibre-small.webp";
export const ALL_STARS_BALL_FILTER = "brightness(1.18) saturate(1.14)";
export const ALL_STARS_BALL_GOLD_FILTER = ALL_STARS_BALL_FILTER + " hue-rotate(135deg) saturate(.75) brightness(1.65)";
export const ALL_STARS_BALL_DOM_FILTER = `var(--all-stars-ball-filter, ${ALL_STARS_BALL_FILTER})`;

export function isGoldBallTheme(root = globalThis.document?.documentElement) {
  const theme = root?.dataset || {};
  // The visible Ballers palette takes precedence over the system light/dark
  // scheme and legacy Matchday theme attributes.
  if (theme.ballersEntryTheme) return theme.ballersEntryTheme === "gold";
  if (theme.accent) return theme.accent === "gold";
  return theme.theme === "golden";
}
export function allStarsBallFilter(gold = isGoldBallTheme()) {
  return gold ? ALL_STARS_BALL_GOLD_FILTER : ALL_STARS_BALL_FILTER;
}

// Canvas textures are baked once per palette, not filtered on every frame.
// A live switch redraws the existing ball without restarting its animation.
export function watchAllStarsBallTheme(callback) {
  const root = document.documentElement;
  let last = isGoldBallTheme(root);
  const observer = new MutationObserver(() => {
    const gold = isGoldBallTheme(root);
    if (gold !== last) { last = gold; callback(gold); }
  });
  observer.observe(root, { attributes: true, attributeFilter: ["data-ballers-entry-theme", "data-accent", "data-theme"] });
  return () => observer.disconnect();
}
