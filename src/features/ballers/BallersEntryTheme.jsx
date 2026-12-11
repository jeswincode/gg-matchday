export default function BallersEntryTheme({ theme, onTheme }) {
  return <div className="bl-theme-switch" role="group" aria-label="Ballers theme">
    <button type="button" aria-pressed={theme === "dark"} onClick={() => onTheme("dark")}>Dark</button>
    <button type="button" aria-pressed={theme === "gold"} onClick={() => onTheme("gold")}>Gold</button>
  </div>;
}
