import BallersHeaderAction from "./BallersHeaderAction";
import { ballersThemes } from "./entryAppearance";

export default function BallersEntryTheme({ theme, onTheme }) {
  return <div className="bl-theme-switch" role="group" aria-label="Ballers theme">
    {Object.entries(ballersThemes).map(([id, { icon, label }]) =>
      <BallersHeaderAction key={id} icon={icon} label={label} preview={label + " theme"} pressed={theme === id} onClick={() => onTheme(id)} />)}
  </div>;
}
