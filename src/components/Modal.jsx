import { createPortal } from "react-dom";
import { useEffect, useEffectEvent, useId, useLayoutEffect, useRef, useState } from "react";
import { useWorkspaceBrand } from "../features/communities/WorkspaceBrand.jsx";

const tabbable = "button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href],[tabindex='0']";
const exitDuration = 145;

export default function Modal({ title, onClose, children, className = "", closeLabel = "Close dialog", closeIcon, showBrand = true, headerActions }) {
  const { name } = useWorkspaceBrand();
  const dialogRef = useRef(null);
  const heading = useId();
  const [closing, setClosing] = useState(false);
  const didClose = useRef(false);

  function completeClose() {
    if (didClose.current) return;
    didClose.current = true;
    onClose();
  }
  const finishClose = useEffectEvent(completeClose);

  function dismiss() {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) completeClose();
    else setClosing(true);
  }

  const closeFromKeyboard = useEffectEvent(dismiss);

  useEffect(() => {
    if (!closing) return;
    const timer = window.setTimeout(finishClose, exitDuration + 35);
    return () => window.clearTimeout(timer);
  }, [closing]);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    const prior = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog?.querySelector("button")?.focus();

    function handleKey(event) {
      if (event.key === "Escape") closeFromKeyboard();
      if (event.key !== "Tab" || !dialog) return;
      const controls = [...dialog.querySelectorAll(tabbable)].filter(node => node.offsetParent !== null);
      const first = controls[0];
      const last = controls.at(-1);
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    }

    document.addEventListener("keydown", handleKey);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener("keydown", handleKey);
      if (prior?.isConnected && (document.activeElement === document.body || dialog?.contains(document.activeElement))) {
        prior.focus({ preventScroll: true });
      }
    };
  }, []);

  const modal = (
    <div className="gg-backdrop" data-closing={closing ? "" : undefined} style={{ "--signature-dialog-exit": exitDuration + "ms" }}
      onMouseDown={event => event.target === event.currentTarget && dismiss()}>
      <section ref={dialogRef} className={`gg-modal ${className}`.trim()} role="dialog" aria-modal="true" aria-labelledby={heading}
        onAnimationEnd={event => {
          if (closing && event.target === event.currentTarget && event.animationName === "signature-dialog-out") completeClose();
        }}>
        <header className="gg-modal-head">
          <div>{showBrand && <p className="eyebrow">{name.toUpperCase()}</p>}<h2 id={heading}>{title}</h2></div>
          {headerActions ? <div className="ballers-modal-actions">
            <button type="button" className="secondary-button" aria-label={closeLabel} onClick={dismiss}>{closeIcon ?? "×"}</button>
            {headerActions}
          </div> : <button type="button" className="secondary-button" aria-label={closeLabel} onClick={dismiss}>{closeIcon ?? (closeLabel === "Close dialog" ? "×" : closeLabel)}</button>}
        </header>
        {children}
      </section>
    </div>
  );
  return typeof document === "undefined" ? modal : createPortal(modal, document.body);
}
