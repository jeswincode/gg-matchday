import { useEffect, useRef, useState } from "react";
import { matchPerformers, matchPlayerId } from "../../../shared/matchPerformers.js";
import { matchDateKey } from "../../lib/date";
import { date } from "../../lib/format";
import BallersIcon from "../ballers/BallersIcon";
import { Scoreboard } from "../matches/Scoreboard";
import "./matchday-editorial.css";

function MatchDate({ value }) {
  const day = matchDateKey(value);
  return day && <time dateTime={day}>{date(value)}</time>;
}

function matchTitle(match) {
  return match.name || "Football Match";
}

function ReportBody({ body }) {
  return body.split(/\n\s*\n/).map((paragraph, index) => <p key={index}>{paragraph}</p>);
}

function Leaders({ label, leaders, unit, empty }) {
  const count = leaders[0]?.count;
  return <div>
    <dt>{leaders.length > 1 ? `Joint ${label.toLowerCase()}` : label}</dt>
    <dd>{count ? <><strong>{leaders.map(player => player.name || "Player unavailable").join(", ")}</strong>
      <span>{count} {unit}{count === 1 ? "" : "s"}{leaders.length > 1 ? " each" : ""}</span></> : empty}</dd>
  </div>;
}

export function MatchdayMoment({ match, story, players, loading, error, onRetry, onMatch }) {
  if (!match) return <div className="bl-editorial-notice">
    <p role={error ? "alert" : "status"}>{loading ? "Loading latest result…" : error || "No matches recorded yet."}</p>
    {error && <button className="secondary-button" type="button" onClick={onRetry}>Retry loading matches</button>}
  </div>;
  const { scorers, assisters, winner } = matchPerformers(match, players);
  const recap = story?.body || story?.summary;

  return <div className="bl-editorial-moment" data-journal-reveal="">
    <div className="bl-editorial-scoreboard">
      <div className="bl-editorial-meta"><span>Full time</span><MatchDate value={match.date} /></div>
      <h3>{matchTitle(match)}</h3>
      <Scoreboard match={match} pixel />
      <button type="button" className="bl-editorial-link" onClick={() => onMatch(match._id)}>Match details <BallersIcon name="right" /></button>
    </div>
    <dl className="bl-editorial-performers">
      <Leaders label="Top scorer" leaders={scorers} unit="goal" empty="No goals recorded" />
      <Leaders label="Top assister" leaders={assisters} unit="assist" empty="No assists recorded" />
      <div>
        <dt>Player of the Match</dt>
        <dd>{winner ? <strong>{winner.name || "Player unavailable"}</strong> : match.votingClosed ? "No winner awarded" : "Winner pending"}</dd>
      </div>
    </dl>
    {recap && <div className="bl-editorial-recap">
      <span className="bl-editorial-kicker">{story.generatedBy === "gemini" ? "Gemini match report" : "Match report"}</span>
      {story.headline && <h3>{story.headline}</h3>}
      <ReportBody body={recap} />
    </div>}
  </div>;
}

export function MatchdayNews({ stories, loading, error, onRetry, onMore, onMatch }) {
  return <div className="bl-editorial-desk">
    {!!stories.length && <ol className="bl-editorial-stories">
      {stories.map(story => <li key={story._id} data-journal-reveal="">
        <article className="bl-editorial-story">
          <div className="bl-editorial-story-date"><MatchDate value={story.createdAt} /></div>
          <div className="bl-editorial-story-copy">
            <h3>{story.headline}</h3>
            {story.summary && <p>{story.summary}</p>}
            {story.body && story.body !== story.summary && <details>
              <summary>Read article</summary>
              <ReportBody body={story.body} />
            </details>}
            {story.match && <button type="button" className="bl-editorial-link" onClick={() => onMatch(matchPlayerId(story.match))}>
              View match <BallersIcon name="right" />
            </button>}
          </div>
        </article>
      </li>)}
    </ol>}
    {loading && <p role="status">Loading matchday news…</p>}
    {!loading && !error && !stories.length && <p>No match reports yet.</p>}
    {error && <div className="bl-editorial-notice"><p role="alert">{error}</p>
      <button type="button" className="secondary-button" onClick={onRetry}>Retry news</button></div>}
    {onMore && !error && <button type="button" className="secondary-button" disabled={loading} onClick={onMore}>Load older stories</button>}
  </div>;
}

export function RecentMatchRail({ matches, loading, error, onRetry, onMatch }) {
  const viewport = useRef(null);
  const track = useRef(null);
  const manualUntil = useRef(0);
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  const count = Math.min(matches.length, 5);
  const cycles = count > 1 && !reduced ? 4 : 1;

  useEffect(() => {
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(preference.matches);
    preference.addEventListener("change", update);
    return () => preference.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (paused || cycles === 1) return;
    const rail = viewport.current;
    const strip = track.current;
    const canHover = matchMedia("(hover: hover)");
    let frame = 0;
    let previous = 0;
    let remainder = 0;
    let stride = 0;
    function measure() {
      const [first, next] = strip.children;
      stride = next ? next.offsetLeft - first.offsetLeft : 0;
    }
    function tick(now) {
      const interacting = rail.matches(":focus-within") || (canHover.matches && rail.matches(":hover"));
      if (previous && now > manualUntil.current && !interacting && stride) {
        remainder += Math.min(now - previous, 50) * .032;
        const advance = Math.floor(remainder);
        if (advance) {
          remainder -= advance;
          rail.scrollLeft = (rail.scrollLeft + advance) % stride;
        }
      }
      previous = now;
      frame = requestAnimationFrame(tick);
    }
    measure();
    const resize = new ResizeObserver(measure);
    resize.observe(strip);
    const visible = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      previous = 0;
      if (entry.isIntersecting) frame = requestAnimationFrame(tick);
    });
    visible.observe(rail);
    return () => {
      cancelAnimationFrame(frame);
      visible.disconnect();
      resize.disconnect();
    };
  }, [count, cycles, paused]);

  function nudge(direction) {
    const rail = viewport.current;
    const card = track.current.firstElementChild.firstElementChild;
    manualUntil.current = performance.now() + 1200;
    rail.scrollBy({ left: direction * (card.offsetWidth + 16), behavior: reduced ? "instant" : "smooth" });
  }

  return <>
    {!!count && <div className="bl-editorial-rail" data-journal-reveal="">
      {count > 1 && <div className="bl-editorial-rail-controls" aria-label="Recent results controls">
        {!reduced && <button className="bl-editorial-link" type="button" onClick={() => setPaused(value => !value)}>
          {paused ? "Play results" : "Pause results"}
        </button>}
        <button className="bl-round-action" type="button" aria-label="Previous result" onClick={() => nudge(-1)}><BallersIcon name="left" /></button>
        <button className="bl-round-action" type="button" aria-label="Next result" onClick={() => nudge(1)}><BallersIcon name="right" /></button>
      </div>}
      <div className="bl-editorial-rail-viewport" ref={viewport} onWheel={() => { manualUntil.current = performance.now() + 1200; }}
        onTouchStart={() => { manualUntil.current = Infinity; }} onTouchEnd={() => { manualUntil.current = performance.now() + 1500; }}
        onTouchCancel={() => { manualUntil.current = performance.now() + 1500; }}>
        <div className="bl-editorial-track" ref={track}>
          {Array.from({ length: cycles }, (_, copy) => <ul key={copy} aria-hidden={copy ? true : undefined}>
            {matches.slice(0, count).map(match => <li key={match._id}>
              <button className="bl-editorial-result" type="button" tabIndex={copy ? -1 : undefined} onClick={() => onMatch(match._id)}>
                <span className="bl-editorial-result-meta"><MatchDate value={match.date} /><span>FT</span></span>
                <strong>{matchTitle(match)}</strong>
                <span className="bl-editorial-result-team">{match.teamA.label}<b>{match.teamA.score}</b></span>
                <span className="bl-editorial-result-team">{match.teamB.label}<b>{match.teamB.score}</b></span>
                <span className="bl-editorial-result-cta">Match card <BallersIcon name="right" /></span>
              </button>
            </li>)}
          </ul>)}
        </div>
      </div>
    </div>}
    {loading && !count && <p role="status">Loading results…</p>}
    {!loading && !count && !error && <p>No matches recorded yet.</p>}
    {error && <div className="bl-editorial-notice"><p role="alert">{error}</p>
      <button type="button" className="secondary-button" onClick={onRetry}>Retry loading matches</button></div>}
  </>;
}
