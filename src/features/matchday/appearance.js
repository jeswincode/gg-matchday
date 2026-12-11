import { useEffect, useState } from "react";
import { setBallersFavicon } from "../ballers/entryAppearance";

const media = "(prefers-color-scheme: light)";

export function useAppearance(mobile) {
  const [preferences, setPreferences] = useState(() => {
    let gold = document.documentElement.dataset.accent === "gold";
    try {
      const saved = JSON.parse(localStorage.getItem("gg-appearance"));
      if (saved && ["system", "light", "dark"].includes(saved.mode)) return saved;
      gold ||= localStorage.getItem("gg-theme") === "golden";
    } catch { /* Use system defaults when storage is unavailable. */ }
    return { mode: "system", gold, gaffer: true, companion: true };
  });
  const [desktopTheme, setDesktopTheme] = useState(() => {
    try { return localStorage.getItem("gg-theme") === "golden" ? "golden" : "dark"; }
    catch { return "dark"; }
  });

  useEffect(() => {
    if (mobile) return;
    document.documentElement.dataset.theme = desktopTheme;
    delete document.documentElement.dataset.accent;
    const icon = document.getElementById("gg-favicon");
    if (document.documentElement.hasAttribute("data-ballers")) setBallersFavicon(desktopTheme);
    else if (icon) icon.href = desktopTheme === "golden" ? icon.dataset.gold : icon.dataset.dark;
  }, [desktopTheme, mobile]);

  useEffect(() => {
    try { localStorage.setItem("gg-appearance", JSON.stringify(preferences)); } catch { /* Session preference still works. */ }
    if (!mobile) return;
    const scheme = window.matchMedia(media);
    const apply = () => {
      const light = preferences.mode === "light" || (preferences.mode === "system" && scheme.matches);
      document.documentElement.dataset.theme = light ? "golden" : "dark";
      document.documentElement.dataset.accent = preferences.gold ? "gold" : "pitch";
      const icon = document.getElementById("gg-favicon");
      if (document.documentElement.hasAttribute("data-ballers")) setBallersFavicon(preferences.gold ? "gold" : "dark");
      else if (icon) icon.href = preferences.gold ? icon.dataset.gold : icon.dataset.dark;
    };
    apply();
    scheme.addEventListener("change", apply);
    return () => scheme.removeEventListener("change", apply);
  }, [mobile, preferences]);
  function changeDesktopTheme(theme) {
    setDesktopTheme(theme);
    try { localStorage.setItem("gg-theme", theme); } catch { /* Session preference still works. */ }
  }
  return [preferences, (key, value) => setPreferences(current => ({ ...current, [key]: value })), desktopTheme, changeDesktopTheme];
}
