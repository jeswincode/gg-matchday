import { useLayoutEffect, useRef } from "react";
import Modal from "../../components/Modal";
import { platformBrand, WorkspaceBrand } from "./WorkspaceBrand";
import { destinationName, entryUrl } from "./entryDestination";

export function Destination({ creating = false, signedIn = false }) {
  const name = destinationName(entryUrl());
  if (!name) return null;
  return <div className="bl-entry-destination">
    <svg aria-hidden="true" viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="1.7">
      <rect x="5" y="10" width="14" height="11" rx="3" /><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3" />
    </svg>
    <span>{signedIn ? "Continue to " : creating ? "Create an account to continue to " : "Sign in to continue to "}{name}</span>
  </div>;
}

function EntryBar({ label, onClose }) {
  const bar = useRef(null);
  useLayoutEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const backdrop = bar.current.closest(".gg-backdrop");
    let frame;
    function fit() {
      backdrop.style.setProperty("--entry-height", viewport.height + "px");
      backdrop.style.setProperty("--entry-top", viewport.offsetTop + "px");
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const field = document.activeElement;
        if (!backdrop.contains(field) || !field.matches("input")) return;
        const rect = field.getBoundingClientRect();
        if (rect.top < bar.current.getBoundingClientRect().bottom || rect.bottom > viewport.offsetTop + viewport.height) {
          field.scrollIntoView({ block: "center", behavior: "instant" });
        }
      });
    }
    fit();
    viewport.addEventListener("resize", fit);
    viewport.addEventListener("scroll", fit);
    return () => {
      cancelAnimationFrame(frame);
      viewport.removeEventListener("resize", fit);
      viewport.removeEventListener("scroll", fit);
    };
  }, []);
  return <div ref={bar} className="bl-entry-bar">
    <span className="bl-auth-mark">BALLERS<span>.</span></span>
    <button type="button" aria-label={label} onClick={onClose}>
      {label === "Close sign-in" ? "Close" : label}<span aria-hidden="true">×</span>
    </button>
  </div>;
}

export default function EntryPanel({ children, title, onClose, closeLabel = "Close sign-in", deferDialog, standalone = true }) {
  if (deferDialog) return null;
  return <WorkspaceBrand.Provider value={platformBrand}>
    <Modal title={title} onClose={onClose} showBrand={false}
      topBar={<EntryBar label={closeLabel} onClose={onClose} />}
      className={"bl-auth-dialog" + (standalone ? " bl-entry-standalone" : "")}>
      <div className="bl-entry-content">{children}</div>
    </Modal>
  </WorkspaceBrand.Provider>;
}
