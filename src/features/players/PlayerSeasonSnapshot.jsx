import { useRef, useState } from "react";
import { rating } from "../../lib/format";
import BallersIcon from "../ballers/BallersIcon";

function SeasonNumbers({ season, ratingName, dossier }) {
  return <dl>
    {[[ratingName, rating(season?.ggRating), "leaderboard"], ["Appearances", season?.matches ?? "—", "calendar"],
      ["Goals", season?.goals ?? "—", "football"], ["Assists", season?.assists ?? "—", "boot"]].map(([label, value, icon]) =>
      <div key={icon}>{dossier && <BallersIcon name={icon} />}<dt>{label}</dt><dd>{value}</dd></div>)}
  </dl>;
}

export default function PlayerSeasonSnapshot({ titleId, seasons, ratingName, loading, error, sectionLabel, dossier = false }) {
  const strip = useRef(null);
  const [index, setIndex] = useState(0);
  const count = seasons?.length || 0;
  const current = Math.min(index, Math.max(count - 1, 0));
  const season = seasons?.[current];

  function move(step) {
    const track = strip.current;
    track.scrollBy({ left: step * track.clientWidth,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }

  return <section className={"bl-profile-season" + (dossier ? " bl-dossier-panel bl-dossier-season" : "")} aria-labelledby={titleId}>
    <div className="bl-season-heading">
      {sectionLabel && <span className="bl-season-section-label">{sectionLabel}</span>}
      {dossier ? <div><p className="eyebrow">{season ? season.year + " season" : "Season record"}</p>
        <h3 id={titleId} aria-label={season ? season.year + " season" : undefined} aria-live="polite">Season snapshot</h3></div> :
        <h3 id={titleId} aria-live="polite">{season ? season.year + " season" : "Season stats"}</h3>}
      {count > 1 && <div className="bl-season-controls" data-no-tab-swipe>
        <button type="button" disabled={!current} aria-label="Previous season summary" onClick={() => move(-1)}>
          <BallersIcon name="left" />
        </button>
        <span>{current + 1} / {count}</span>
        <button type="button" disabled={current === count - 1} aria-label="Next season summary" onClick={() => move(1)}>
          <BallersIcon name="right" />
        </button>
      </div>}
    </div>
    {loading && <p role="status">Loading player statistics…</p>}
    {error && <p role="alert">{error}</p>}
    {count > 1 ? <div ref={strip} className="bl-season-strip" data-no-tab-swipe
      onScroll={({ currentTarget }) => {
        if (currentTarget.clientWidth) setIndex(Math.round(currentTarget.scrollLeft / currentTarget.clientWidth));
      }}>
      {seasons.map(item => <div key={item.year} role="group" aria-label={String(item.year)}>
        <SeasonNumbers season={item} ratingName={ratingName} dossier={dossier} />
      </div>)}
    </div> : <SeasonNumbers season={season} ratingName={ratingName} dossier={dossier} />}
  </section>;
}

