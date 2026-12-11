import { useEffect } from "react";
import { CommunityTotals } from "./CommunityPicker";

const durations = { approach: 680, cover: 540, exit: 420 };

export default function BallersArrival({ arrival, advance, cancel }) {
  const { community, source, destination, totals, phase } = arrival;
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
  const scale = Math.max(innerWidth / destination.width, innerHeight / destination.height) * 1.15;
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
    "--arrival-zoom": scale,
    "--arrival-cx": innerWidth / 2 - x - destination.width / 2 + "px",
    "--arrival-cy": innerHeight / 2 - y - destination.height / 2 + "px",
  };

  return <div className="bl-arrival" data-phase={phase} style={variables}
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
    </div>
    <div className="bl-arrival-status">
      <p role="status">Opening {community.brand.name}…</p>
      {phase === "waiting" && <button type="button" className="bl-button" onClick={cancel}>Back to communities</button>}
    </div>
  </div>;
}
