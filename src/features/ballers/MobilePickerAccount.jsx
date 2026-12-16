import { useId, useRef } from "react";
import BallersIcon from "./BallersIcon";
import { ballersThemes } from "./entryAppearance";

export default function MobilePickerAccount({ name, theme, onTheme, onProfile, onSignOut }) {
  const id = useId();
  const menu = useRef(null);
  const initials = name?.trim().split(/\s+/).slice(0, 2)
    .map(word => Array.from(word)[0]?.toLocaleUpperCase()).join("");
  function openProfile() {
    menu.current?.hidePopover();
    onProfile();
  }

  return <>
    <button type="button" className="bl-picker-avatar" aria-label="Ballers account" popoverTarget={id}>
      {initials || <BallersIcon name="profile" />}
    </button>
    <div className="bl-picker-account" popover="auto" id={id} ref={menu} role="group" aria-label="Ballers account">
      <div className="bl-picker-account-themes" role="group" aria-label="Ballers theme">
        {Object.entries(ballersThemes).map(([key, { label, icon }]) =>
          <button key={key} type="button" aria-pressed={key === theme} onClick={() => onTheme(key)}>
            <BallersIcon name={icon} />{label}
          </button>)}
      </div>
      {onProfile && <button type="button" aria-haspopup="dialog" onClick={openProfile}>Account profile settings</button>}
      <a href="/">Ballers home</a>
      <button type="button" onClick={onSignOut}>Sign out</button>
    </div>
  </>;
}
