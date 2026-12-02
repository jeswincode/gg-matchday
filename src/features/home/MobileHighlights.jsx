import { useRef, useState } from "react";
import { useMatchClubs } from "../ballers/useMatchClubs";
import MobileMatchTile from "../ballers/MobileMatchTile";

const views = ["Recent matches", "Featured match"];

export default function MobileHighlights({ community, matches, loading, error, onRetry, onMatch, onMatches, news }) {
  const [active, setActive] = useState(0);
  const { clubsForMatch } = useMatchClubs();
  const rail = useRef(null);
  const recent = matches.slice(0, 4);
  const emptyMessage = loading ? "Loading matches…" : error ? "Couldn’t load matches." : "No matches recorded yet.";
  const featured = matches.slice(0, 8).reduce((best, match) => {
    const goals = match.teamA.score + match.teamB.score;
    return !best || goals > best.teamA.score + best.teamB.score ? match : best;
  }, null);

  function showPage(index) {
    const slider = rail.current;
    if (!slider) return;
    slider.scrollTo({ left: index * slider.clientWidth,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }

  return <section className="ballers-highlights" aria-label="Matchday highlights">
    <div className="ballers-highlights-top">
      <img src="/ballers-mark.png" alt="" width="32" height="30" />
      <div className="ballers-highlight-tabs" role="group" aria-label="Highlight view">
        {views.map((view, index) => <button key={view} type="button" aria-pressed={active === index}
          onClick={() => showPage(index)}>{view}</button>)}
      </div>
    </div>
    <div className="ballers-highlight-rail" ref={rail} data-no-tab-swipe onScroll={event => {
      const { scrollLeft, clientWidth } = event.currentTarget;
      if (clientWidth) setActive(Math.min(1, Math.max(0, Math.round(scrollLeft / clientWidth))));
    }}>
      <div className="ballers-highlight-page" inert={active !== 0 || undefined}>
        <h2 className="ballers-display-heading">{community}</h2>
        {recent.length ? <ol className="ballers-tile-stack">
          {recent.map(match => <li key={match._id}><MobileMatchTile match={match} clubs={clubsForMatch(match._id)} onOpen={() => onMatch(match._id)} /></li>)}
        </ol> : <p role={error ? "alert" : "status"}>{emptyMessage}</p>}
        {error && <button type="button" className="secondary-button" onClick={onRetry}>Retry Matchday data</button>}
        <button type="button" className="text-button" onClick={onMatches}>See all matches</button>
        {news}
      </div>
      <div className="ballers-highlight-page ballers-highlight-featured" inert={active !== 1 || undefined}>
        <h2 className="ballers-display-heading">The Best Football <em>Match</em></h2>
        {featured ? <>
          <p className="ballers-highlight-label">Highest-scoring recent match</p>
          <div className="ballers-highlight-goals" aria-label={`${featured.teamA.score} goals for ${featured.teamA.label}, ${featured.teamB.score} for ${featured.teamB.label}`}>
            <span style={{ flexGrow: featured.teamA.score }} /><span style={{ flexGrow: featured.teamB.score }} />
          </div>
          <dl className="ballers-highlight-teams">
            {[featured.teamA, featured.teamB].map((team, index) => <div key={index}><dt>{team.label}</dt><dd>{team.score} goals</dd></div>)}
          </dl>
          <MobileMatchTile match={featured} clubs={clubsForMatch(featured._id)} onOpen={() => onMatch(featured._id)} />
          <button className="ballers-highlight-cta" type="button" onClick={() => onMatch(featured._id)}>View match details</button>
        </> : <>
          <p role={error ? "alert" : "status"}>{emptyMessage}</p>
          {error && <button type="button" className="secondary-button" onClick={onRetry}>Retry Matchday data</button>}
        </>}
      </div>
    </div>
  </section>;
}
