import BallersHeaderAction from "./BallersHeaderAction";

export default function BallersEntryTheme({ theme, onTheme }) {
  return <div className="bl-theme-switch" role="group" aria-label="Ballers theme">
    <BallersHeaderAction icon="moon" label="Dark" preview="Dark theme" pressed={theme === "dark"} onClick={() => onTheme("dark")} />
    <BallersHeaderAction icon="sun" label="Gold" preview="Gold theme" pressed={theme === "gold"} onClick={() => onTheme("gold")} />
  </div>;
}
