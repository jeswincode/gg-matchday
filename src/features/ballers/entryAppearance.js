export const ballersThemes = {
  dark: { label: "Dark", icon: "moon", mark: "/ballers-arcade-crest-dark.v1.svg", words: ["#392450", "#654486", "#847096", "#ab79db"] },
  gold: { label: "Gold", icon: "sun", mark: "/ballers-arcade-crest-gold.v1.svg", words: ["#513d21", "#846037", "#968053", "#b8a961"] },
};

function themeId(theme) {
  if (theme === "golden") return "gold";
  return Object.hasOwn(ballersThemes, theme) ? theme : "dark";
}

function storedAppearance() {
  try {
    const preferences = JSON.parse(localStorage.getItem("gg-appearance"));
    return preferences && typeof preferences === "object" && !Array.isArray(preferences) ? preferences : {};
  } catch {
    return {};
  }
}

export function ballersMark(theme) {
  return ballersThemes[themeId(theme)].mark;
}

export function applyEntryTheme(theme) {
  document.documentElement.dataset.ballersEntryTheme = themeId(theme);
  const icon = document.getElementById("gg-favicon");
  if (icon) icon.href = ballersMark(theme);
}

export function readEntryTheme(mobile) {
  try {
    const saved = localStorage.getItem("gg-ballers-theme");
    if (Object.hasOwn(ballersThemes, saved)) return saved;
    if (mobile) {
      const preferences = storedAppearance();
      if (typeof preferences.gold === "boolean") return preferences.gold ? "gold" : "dark";
    }
    return localStorage.getItem("gg-theme") === "golden" ? "gold" : "dark";
  } catch {
    return "dark";
  }
}

export function saveEntryTheme(theme) {
  try {
    theme = themeId(theme);
    const gold = theme === "gold";
    localStorage.setItem("gg-ballers-theme", theme);
    localStorage.setItem("gg-theme", gold ? "golden" : "dark");
    const appearance = storedAppearance();
    localStorage.setItem("gg-appearance", JSON.stringify({ mode: "dark", ...appearance, gold }));
  } catch {
    // The current entry screen can still use the selected palette.
  }
}
