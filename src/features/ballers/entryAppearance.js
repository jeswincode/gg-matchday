function storedAppearance() {
  try {
    const preferences = JSON.parse(localStorage.getItem("gg-appearance"));
    return preferences && typeof preferences === "object" && !Array.isArray(preferences) ? preferences : {};
  } catch {
    return {};
  }
}

export function readEntryTheme(mobile) {
  try {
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
    const gold = theme === "gold";
    localStorage.setItem("gg-theme", gold ? "golden" : "dark");
    localStorage.setItem("gg-appearance", JSON.stringify({ ...storedAppearance(), mode: "dark", gold }));
  } catch {
    // The current entry screen can still use the selected palette.
  }
}
