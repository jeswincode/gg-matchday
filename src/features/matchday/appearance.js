import { useEffect, useState } from "react";

const media = "(prefers-color-scheme: light)";

export function useAppearance() {
  const [preferences, setPreferences] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("gg-appearance"));
      if (saved && ["system", "light", "dark"].includes(saved.mode)) return saved;
    } catch { /* Use system defaults when storage is unavailable. */ }
    return { mode: "system", gold: document.documentElement.dataset.accent === "gold", gaffer: true, companion: true };
  });
  useEffect(() => {
    const scheme = window.matchMedia(media);
    const apply = () => {
      const light = preferences.mode === "light" || (preferences.mode === "system" && scheme.matches);
      document.documentElement.dataset.theme = light ? "golden" : "dark";
      document.documentElement.dataset.accent = preferences.gold ? "gold" : "pitch";
    };
    apply();
    try { localStorage.setItem("gg-appearance", JSON.stringify(preferences)); } catch { /* Session preference still works. */ }
    scheme.addEventListener("change", apply);
    return () => scheme.removeEventListener("change", apply);
  }, [preferences]);
  return [preferences, (key, value) => setPreferences(current => ({ ...current, [key]: value }))];
}
