import { useEffect, useId, useLayoutEffect, useRef } from "react";
import { CommunityTotals } from "./CommunityPicker";
import { MatchdayHero } from "../matchday/MatchdayJournal";

const durations = { approach: 630, cover: 760, exit: 300 };

export default function BallersArrival({ arrival, advance, cancel, theme, brand }) {
  const { community, source, destination, totals, phase } = arrival;
  const stage = useRef(null);
  const mosaic = useId();
  useLayoutEffect(() => {
    if (phase === "approach") return;
    const hero = document.querySelector("[data-ballers-matchday-hero]");
    if (!hero) return;
    const update = () => {
      const rect = hero.getBoundingClientRect();
      for (const key of ["width", "height"]) {
        stage.current?.style.setProperty("--arrival-hero-" + key, rect[key] + "px");
      }
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(hero);
    observer.observe(hero.closest(".bl-matchday-shell"));
    return () => observer.disconnect();
  }, [phase]);
  useEffect(() => {
    if (!durations[phase]) return;
    const timeout = window.setTimeout(() => advance(phase), durations[phase] + 80);
    return () => window.clearTimeout(timeout);
  }, [phase, advance]);

  useEffect(() => {
    function keydown(event) {
      if (event.key === "Escape") cancel();
    }
    document.addEventListener("keydown", keydown);
    return () => document.removeEventListener("keydown", keydown);
  }, [cancel]);

  const x = destination.x;
  const y = Math.max(4, Math.min(destination.y, innerHeight - destination.height - 4));
  const variables = {
    "--arrival-duration": (durations[phase] || 0) + "ms",
    "--arrival-left": x + "px",
    "--arrival-top": y + "px",
    "--arrival-width": destination.width + "px",
    "--arrival-height": destination.height + "px",
    "--arrival-dx": source.x - x + "px",
    "--arrival-dy": source.y - y + "px",
    "--arrival-sx": source.width / destination.width,
    "--arrival-sy": source.height / destination.height,
    "--arrival-scale": Math.min(destination.width / innerWidth, destination.height / innerHeight),
    "--arrival-pixel-filter": "url(#" + mosaic + ")",
  };

  return <div className="bl-arrival" ref={stage} data-phase={phase} data-portrait={arrival.mobile || undefined} style={variables}
    onAnimationEnd={event => {
      const name = { approach: "bl-arrival-rise", cover: "bl-arrival-zoom", exit: "bl-arrival-exit" }[phase];
      if (event.animationName === name) advance(phase);
    }}>
    <div className="bl-arrival-card" aria-hidden="true">
      <span>{community.brand.monogram}</span>
      <div>
        <strong>{community.brand.name}</strong>
        <CommunityTotals totals={totals} />
      </div>
      {phase !== "approach" && <section className="bl-arrival-hero">
        {phase === "cover" && <svg className="bl-arrival-filter" width="0" height="0" aria-hidden="true">
          <filter id={mosaic} x="0" y="0" width="100%" height="100%" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
            <feFlood x="4" y="4" width="2" height="2" />
            <feComposite x="0" y="0" width="13" height="13" operator="in" in2="SourceGraphic" />
            <feTile result="tiles" />
            <feComposite in="SourceGraphic" in2="tiles" operator="in" />
            <feMorphology operator="dilate" radius="6" />
          </filter>
        </svg>}
        <div className="bl-arrival-content">
          <MatchdayHero brand={brand} theme={theme} interactive={false} />
          {phase === "cover" && <div className="bl-arrival-mosaic"><MatchdayHero brand={brand} theme={theme} interactive={false} /></div>}
        </div>
      </section>}
    </div>
    <div className="bl-arrival-status">
      <p role="status">Opening {community.brand.name}…</p>
      {phase === "waiting" && <button type="button" className="bl-button" onClick={cancel}>Back to communities</button>}
    </div>
  </div>;
}
