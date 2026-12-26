import { createPortal } from "react-dom";
import { useEffect, useEffectEvent, useId, useLayoutEffect, useRef, useState } from "react";
import { useWorkspaceBrand } from "../features/communities/WorkspaceBrand.jsx";

const tabbable = "button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href],[tabindex='0']";
const exitDuration = 145;

function SheetBody({ children }) {
  const bodyRef = useRef(null);
  const [canExpand, setCanExpand] = useState(false);
  const [expanded, setExpanded] = useState(false);

  useLayoutEffect(() => {
    const body = bodyRef.current;
    const measure = () => setCanExpand(body.scrollHeight > body.clientHeight + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(body);
    observer.observe(body.firstElementChild);
    return () => observer.disconnect();
  }, []);

  return <div className="mc-sheet-content" data-expanded={expanded || undefined}>
    {(canExpand || expanded) && <button type="button" className="text-button mc-sheet-expand" aria-expanded={expanded}
      onClick={() => setExpanded(value => !value)}>{expanded ? "Show less" : "Expand sheet"}</button>}
    <div className="mc-sheet-body" ref={bodyRef}><div className="mc-sheet-inner">{children}</div></div>
  </div>;
}

export default function Modal({
  title, onClose, children, className = "", closeLabel = "Close dialog", closeIcon, showBrand = true,
  topBar, headerActions, headerLeading, titleAs: Title = "h2", initialFocusId, bottomSheet = false, dockSwipe = false,
}) {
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
    const preferred = initialFocusId && document.getElementById(initialFocusId);
    if (preferred && dialog?.contains(preferred)) preferred.focus();
    else if (bottomSheet) {
      if (!dialog?.contains(document.activeElement)) dialog?.querySelector("button")?.focus({ preventScroll: true });
    } else dialog?.querySelector("button")?.focus();

    function handleKey(event) {
      if (dialog.closest("[inert]") || dialog.querySelector("dialog[open]")) return;
      if (event.key === "Escape") closeFromKeyboard();
      if (event.key !== "Tab" || !dialog) return;
      const controls = [...dialog.querySelectorAll(tabbable)].filter(node => node.offsetParent !== null ||
        // You's real Companion can be viewport-fixed via a native scroll
        // anchor. Keep it in this dialog's keyboard cycle without admitting
        // hidden/offscreen actors or altering other dialogs.
        (dialog.classList.contains("bl-mobile-you--profile") && node.matches(".gg-companion-token, .gg-companion-actions button") &&
          node.getClientRects().length && !node.closest("[inert], [hidden]") && getComputedStyle(node).visibility === "visible"));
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
  }, [bottomSheet, initialFocusId]);

  const modal = (
    <div className={bottomSheet ? "gg-backdrop mc-sheet-backdrop" : "gg-backdrop"} data-closing={closing ? "" : undefined} style={{ "--signature-dialog-exit": exitDuration + "ms" }}
      onMouseDown={event => event.target === event.currentTarget && dismiss()}>
      <section ref={dialogRef} className={`gg-modal ${bottomSheet ? "mc-bottom-sheet " : ""}${className}`.trim()} role="dialog" aria-modal="true" aria-labelledby={heading}
        data-dock-swipe={dockSwipe ? "" : undefined}
        onAnimationEnd={event => {
          if (closing && event.target === event.currentTarget && event.animationName === "signature-dialog-out") completeClose();
        }}>
        {topBar}
        <header className="gg-modal-head">
          {headerLeading}
          <div>{showBrand && <p className="eyebrow">{name.toUpperCase()}</p>}<Title id={heading}>{title}</Title></div>
          {topBar ? null : headerActions ? <div className="ballers-modal-actions">
            <button type="button" className="secondary-button" aria-label={closeLabel} onClick={dismiss}>{closeIcon ?? (bottomSheet ? "Close" : "×")}</button>
            {headerActions}
          </div> : <button type="button" className="secondary-button" aria-label={closeLabel} onClick={dismiss}>{closeIcon ?? (closeLabel === "Close dialog" ? (bottomSheet ? "Close" : "×") : closeLabel)}</button>}
        </header>
        {bottomSheet ? <SheetBody>{children}</SheetBody> : children}
      </section>
    </div>
  );
  return typeof document === "undefined" ? modal : createPortal(modal, document.body);
}
