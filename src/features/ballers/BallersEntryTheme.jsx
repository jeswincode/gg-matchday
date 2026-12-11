import BallersIcon from "./BallersIcon";

export default function BallersEntryTheme({ theme, onTheme }) {
  return <div className="bl-theme-switch" role="group" aria-label="Ballers theme">
    <button type="button" className="bl-round-action" aria-label="Dark" title="Dark theme"
      aria-pressed={theme === "dark"} onClick={() => onTheme("dark")}><BallersIcon name="moon" /></button>
    <button type="button" className="bl-round-action" aria-label="Gold" title="Gold theme"
      aria-pressed={theme === "gold"} onClick={() => onTheme("gold")}><BallersIcon name="sun" /></button>
  </div>;
}
