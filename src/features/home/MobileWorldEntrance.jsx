import { useLayoutEffect, useRef } from "react";
import "./mobile-world-gift.css";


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

export default function MobileWorldEntrance({ active, theme, momentsRegion, revealed, onOpen }) {
  useLayoutEffect(() => {
    function clearLegacyEntry() {
      if (window.history.state?.directory !== "home-arcade-world") return;
      const state = { ...window.history.state };
      delete state.directory;
      window.history.replaceState(state, "");
    }
    clearLegacyEntry();
    window.addEventListener("popstate", clearLegacyEntry);
    return () => window.removeEventListener("popstate", clearLegacyEntry);
  }, []);
  const art = "/floodlights/arcade-world-" + (theme === "gold" ? "gold" : "dark") + ".webp";
  if (!revealed) return <SealedGift momentsRegion={momentsRegion} />;
  return <button type="button" className="bl-world-entrance" data-world-revealed
    aria-label="Open Community World" aria-haspopup="dialog" disabled={!active} onClick={onOpen}>
    <img className="bl-world-console" src={art} alt="" loading="lazy" decoding="async" draggable={false} />
  </button>;
}
