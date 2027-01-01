import { requestEarth } from "../earth/entrance";
import { useLayoutEffect, useRef, useState } from "react";
import Modal from "../../components/Modal";
import useCommunityWorldRelease from "./useCommunityWorldRelease";
import "./mobile-world-gift.css";

const historyKey = "home-arcade-world";

function SealedGift({ momentsRegion }) {
  const parcel = useRef(null);
  useLayoutEffect(() => {
    const region = momentsRegion?.current;
    if (!region) return;
    const syncSize = () => {
      // Match the actual ticket, not the title or the fanned-out deck.
      const ticket = region.querySelector(".bl-moments li[data-depth='0'] button");
      if (ticket?.offsetHeight && ticket.offsetWidth) {
        parcel.current?.style.setProperty("--gift-ticket-height", `${ticket.offsetHeight}px`);
        parcel.current?.style.setProperty("--gift-ticket-width", `${ticket.offsetWidth}px`);
      } else if (!ticket) {
        parcel.current?.style.removeProperty("--gift-ticket-height");
        parcel.current?.style.removeProperty("--gift-ticket-width");
      }
    };
    syncSize();
    const observer = new ResizeObserver(syncSize);
    observer.observe(region);
    return () => observer.disconnect();
  }, [momentsRegion]);
  return <div ref={parcel} className="bl-world-entrance bl-world-sealed" role="img"
    aria-label="Sealed New Year gift. Opens 1 January at 12:00 AM IST.">
    <span className="bl-world-gift" aria-hidden="true">
      <span className="bl-gift-object">
        <span className="bl-gift-front" />
        <span className="bl-gift-ribbon">
          <span className="bl-gift-ribbon-tail bl-gift-ribbon-tail-left" />
          <span className="bl-gift-ribbon-tail bl-gift-ribbon-tail-right" />
          <span className="bl-gift-bow bl-gift-bow-left" />
          <span className="bl-gift-bow bl-gift-bow-right" />
          <span className="bl-gift-bow-knot" />
        </span>
        <span className="bl-gift-tag">
          <svg viewBox="0 0 24 24" fill="none"><rect x="6" y="10" width="12" height="10" rx="2" stroke="currentColor" strokeWidth="1.5" /><path d="M9 10V7a3 3 0 1 1 6 0v3M12 14v2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
          <span><strong>SEALED</strong><small>1 Jan · 12:00 AM IST</small></span>
        </span>
      </span>
    </span>
  </div>;
}

export default function MobileWorldEntrance({ active, theme, momentsRegion }) {
  const revealed = useCommunityWorldRelease(active);
  const opener = useRef(null);
  const [entry, setEntry] = useState(() => window.history.state?.directory === historyKey ? window.history.state : null);
  const open = revealed && active && Boolean(entry) && window.history.state?.directory === historyKey;
  const art = "/floodlights/arcade-world-" + (theme === "gold" ? "gold" : "dark") + ".webp";

  // A pre-release history entry is never permission to see the artwork.
  // Strip a stale entry before the gift can be revealed, including Forward.
  useLayoutEffect(() => {
    function sealHistoryEntry() {
      if (revealed === false && window.history.state?.directory === historyKey) {
        const state = { ...window.history.state };
        delete state.directory;
        window.history.replaceState(state, "");
      }
    }
    const onPop = () => {
      sealHistoryEntry();
      setEntry(revealed !== false && window.history.state?.directory === historyKey ? window.history.state : null);
    };
    sealHistoryEntry();
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [revealed]);

  function show() {
    if (!revealed || !active) return;
    opener.current?.focus({ preventScroll: true });
    if (window.history.state?.directory !== historyKey) {
      window.history.pushState({ directory: historyKey }, "");
    }
    setEntry(window.history.state);
  }

  function close() {
    if (window.history.state?.directory === historyKey) window.history.back();
    else setEntry(null);
  }

  // Before the boundary, no console image, dialog or interactive opener is
  // mounted, so tapping the parcel and history tricks reveal nothing.
  if (!revealed) return <SealedGift momentsRegion={momentsRegion} />;

  return <>
    <button ref={opener} type="button" className="bl-world-entrance" data-world-revealed
      aria-label="Open Community World"
      aria-haspopup="dialog" aria-expanded={open} onClick={()=>requestEarth(show)}>
      <img className="bl-world-console" src={art} alt="" loading="lazy" decoding="async" draggable={false} />
    </button>
    {open && <Modal title="Community World" showBrand={false} className="bl-world-preview" onClose={close} closeLabel="Close Community World" closeIcon="×">
      <div className="bl-world-arrival">
        <div className="bl-world-flight" aria-hidden="true">
          <img src={art} alt="" draggable={false} />
        </div>
        <div className="bl-world-arrival-copy">
          <h3>Coming soon</h3>
          <p>The Community World is still being built.</p>
        </div>
      </div>
    </Modal>}
  </>;
}
