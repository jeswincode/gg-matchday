import { useEffect, useId, useRef, useState } from "react";
import BallersIcon from "./BallersIcon";
import { ballersThemes } from "./entryAppearance";

export default function MobilePickerAccount({ name, theme, onTheme, onProfile, onSignOut }) {
  const id = useId();
  const menu = useRef(null);
  const trigger = useRef(null);
  // Native popovers arrived after Chrome 106. Without the API, the browser
  // renders the popover as an always-visible ordinary div.
  const nativePopover = typeof HTMLElement.prototype.showPopover === "function";
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (nativePopover || !open) return;
    function dismiss(event) {
      if (!menu.current?.contains(event.target) && !trigger.current?.contains(event.target)) setOpen(false);
    }
    function escape(event) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setOpen(false);
      trigger.current?.focus({ preventScroll: true });
    }
    document.addEventListener("pointerdown", dismiss, true);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", dismiss, true);
      document.removeEventListener("keydown", escape);
    };
  }, [nativePopover, open]);
  const initials = name?.trim().split(/\s+/).slice(0, 2)
    .map(word => Array.from(word)[0]?.toLocaleUpperCase()).join("");
  function openProfile() {
    if (nativePopover) menu.current?.hidePopover();
    else setOpen(false);
    onProfile();
  }

  return <>
    <button type="button" className="bl-picker-avatar" aria-label="Ballers account" ref={trigger}
      popoverTarget={nativePopover ? id : undefined} aria-controls={id}
      aria-expanded={nativePopover ? undefined : open}
      onClick={nativePopover ? undefined : () => setOpen(value => !value)}>
      {initials || <BallersIcon name="profile" />}
    </button>
    <div className="bl-picker-account" popover={nativePopover ? "auto" : undefined} hidden={!nativePopover && !open} id={id} ref={menu} role="group" aria-label="Ballers account">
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
