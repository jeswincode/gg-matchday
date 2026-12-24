import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import BallersIcon from "../ballers/BallersIcon";
import { prepareWrappedCompanion } from "../companion/wrappedCompanionBridge";
import WrappedIntro from "./WrappedIntro";
import WrappedRecap from "./WrappedRecap";
import "./wrapped-dialog.css";

const tabbable = "button:not(:disabled),a[href],input:not(:disabled),[tabindex='0']";

function StoryDialog({ entry, communityName, onClose, getOrigin, restoreFocus }) {
  const dialog = useRef(null);
  const closeButton = useRef(null);
  const lease = useRef(entry.run.session);
  const lifetime = useRef({ generation: 0 });
  const [run, setRun] = useState(entry.run);
  const [phase, setPhase] = useState(entry.intro ? "intro" : "story");
  const [reduced, setReduced] = useState(entry.reduced);
  const [shareTarget, setShareTarget] = useState(null);

  function completeIntro() {
    lease.current?.release();
    lease.current = null;
    setPhase("story");
  }

  function replay() {
    if (reduced) {
      // A reduced-motion replay resets the recap without playing a shot.
      setRun(previous => ({ ...previous, replay: (previous.replay || 0) + 1 }));
      return;
    }
    lease.current?.release();
    const root = document.getElementById("root");
    const inert = root?.inert;
    // The existing Companion world must be able to discover the real dock.
    // Keep the window blocked again before the next browser paint.
    if (root) root.inert = false;
    let session;
    try { session = prepareWrappedCompanion(); }
    finally { if (root) root.inert = Boolean(inert); }
    lease.current = session;
    setRun({ session, origin: getOrigin() || entry.run.origin, ballImage: entry.run.ballImage });
    setPhase("intro");
  }

  const dismiss = useEffectEvent(onClose);
  const finish = useEffectEvent(completeIntro);
  useLayoutEffect(() => {
    const root = document.getElementById("root");
    const body = document.body;
    const previousInert = root?.inert;
    const overflow = body.style.overflow;
    const lifecycle = lifetime.current;
    const generation = ++lifecycle.generation;
    if (root) root.inert = true;
    body.style.overflow = "hidden";
    closeButton.current?.focus({ preventScroll: true });
    function keys(event) {
      if (event.key === "Escape") {
        event.preventDefault();
        dismiss();
        return;
      }
      if (event.key !== "Tab") return;
      const controls = [...(dialog.current?.querySelectorAll(tabbable) || [])].filter(node => node.getClientRects().length > 0);
      const first = controls[0];
      const last = controls.at(-1);
      if (!first || !last) return;
      if (!dialog.current?.contains(document.activeElement)) {
        event.preventDefault();
        first.focus();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", keys);
    return () => {
      document.removeEventListener("keydown", keys);
      body.style.overflow = overflow;
      if (root) root.inert = Boolean(previousInert);
      // Dev StrictMode repeats mount/cleanup. Release the live actor only
      // after a genuine unmount and leave the lease intact on the probe.
      queueMicrotask(() => {
        if (lifecycle.generation !== generation) return;
        lease.current?.release();
        lease.current = null;
        // Restore the actual ticket after inert and overflow have been
        // removed, not whichever element had focus during async opening.
        restoreFocus();
      });
    };
  }, [restoreFocus]);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const change = () => {
      setReduced(media.matches);
      if (media.matches && phase === "intro") finish();
    };
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, [phase]);
  useLayoutEffect(() => {
    if (!dialog.current?.contains(document.activeElement)) closeButton.current?.focus({ preventScroll: true });
  }, [phase]);

  return <section className="bl-wrapped-overlay" data-phase={phase} data-no-tab-swipe role="dialog" aria-modal="true"
    aria-label={`Ballers Wrapped ${entry.data.year}`} ref={dialog}>
    <header className="bl-wrapped-dialog-head">
      <button ref={closeButton} type="button" className="bl-wrapped-close" onClick={onClose} aria-label="Close Ballers Wrapped"><BallersIcon name="close" /></button>
      <strong>BALLERS<span>.</span> <small>{entry.data.preview ? "PREVIEW" : "WRAPPED"}</small></strong>
      {phase === "intro" ? <button type="button" className="bl-wrapped-skip" onClick={completeIntro}>Skip reveal</button>
        : <div className="bl-wrapped-share-slot" ref={setShareTarget} />}
    </header>
    {phase === "intro" ? <WrappedIntro run={run} onComplete={completeIntro} /> :
      <WrappedRecap key={run.replay || 0} data={entry.data} communityName={communityName} reduced={reduced} replay={replay} shareTarget={shareTarget} />}
  </section>;
}

export default function WrappedDialog(props) {
  return createPortal(<StoryDialog {...props} />, document.body);
}
