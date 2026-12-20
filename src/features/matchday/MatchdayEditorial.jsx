import { HighlightRail } from "../ballers/MobileUI";
import { useEffect, useRef, useState } from "react";
import { matchPerformers, matchPlayerId } from "../../../shared/matchPerformers.js";
import Modal from "../../components/Modal";
import { matchDateKey } from "../../lib/date";
import { date } from "../../lib/format";
import BallersIcon from "../ballers/BallersIcon";
import { Scoreboard } from "../matches/Scoreboard";
import ScrollGallery from "./ScrollGallery";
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

function Leaders({ label, leaders, unit, empty, placement, icon }) {
  const count = leaders[0]?.count;
  return <dl className="bl-editorial-performer" data-placement={placement}>
    <dt><BallersIcon name={icon} />{leaders.length > 1 ? `Joint ${label.toLowerCase()}` : label}</dt>
    <dd>{count ? <><strong>{leaders.map(player => <span key={player.id}>{player.name || "Player unavailable"}</span>)}</strong>
      <span>{count} {unit}{count === 1 ? "" : "s"}{leaders.length > 1 ? " each" : ""}</span></> : empty}</dd>
  </dl>;
}

export function MatchdayMoment({ match, story, players, loading, error, onRetry, onMatch }) {
  if (!match) return <div className="bl-editorial-notice">
    <p role={error ? "alert" : "status"}>{loading ? "Loading latest result…" : error || "No matches recorded yet."}</p>
    {error && <button className="secondary-button" type="button" onClick={onRetry}>Retry loading matches</button>}
  </div>;
  const { scorers, assisters, winner } = matchPerformers(match, players);
  const recap = story?.body || story?.summary;

  return <div className="bl-editorial-moment" data-journal-reveal="">
    <div className="bl-editorial-formation">
      <div className="bl-editorial-scoreboard">
        <div className="bl-editorial-meta"><span>Full time</span><MatchDate value={match.date} /></div>
        <h3>{matchTitle(match)}</h3>
        <Scoreboard match={match} pixel />
        <button type="button" className="bl-editorial-link" onClick={() => onMatch(match._id)}>Match details <BallersIcon name="right" /></button>
      </div>
      <Leaders label="Top scorer" leaders={scorers} unit="goal" empty="No goals recorded" placement="scorer" icon="leaderboard" />
      <Leaders label="Top assister" leaders={assisters} unit="assist" empty="No assists recorded" placement="assister" icon="players" />
      <dl className="bl-editorial-performer" data-placement="winner">
        <dt><BallersIcon name="trophy" />Player of the Match</dt>
        <dd>{winner ? <strong>{winner.name || "Player unavailable"}</strong> : match.votingClosed ? "No winner awarded" : "Winner pending"}</dd>
      </dl>
    </div>
    {recap && <div className="bl-editorial-recap">
      <span className="bl-editorial-kicker">{story.generatedBy === "gemini" ? "Gemini match report" : "Match report"}</span>
      {story.headline && <h3>{story.headline}</h3>}
      <ReportBody body={recap} />
    </div>}
  </div>;
}

export function MatchdayNews({ stories, loading, error, onRetry, onMatch, compact }) {
  const [selectedId, setSelectedId] = useState(null);
  const featured = stories.slice(0, 5);
  const selected = stories.find(story => story._id === selectedId);

  return <div className="bl-editorial-desk">
    {!!featured.length && (compact ? <HighlightRail className="bl-mobile-home-reports" label="Recent match reports" count={featured.length}>
      {featured.map((story, index) => <li key={story._id} data-art={index % 3}>
        <button className="bl-mobile-home-row" type="button" id={"bl-report-" + story._id} data-mobile-home-return
          aria-haspopup={story.body || story.summary ? "dialog" : undefined} onClick={() => story.body || story.summary
          ? setSelectedId(story._id) : onMatch(matchPlayerId(story.match))}>
          <BallersIcon name="recap" />
          <span className="bl-mobile-home-row-copy">
            <strong>{story.headline}</strong>
            {featured.length > 1 && <MatchDate value={story.createdAt || story.match?.date} />}
          </span>
          <BallersIcon name="right" />
        </button>
      </li>)}
    </HighlightRail> : <ScrollGallery active={featured.length > 3}>
          <ol className="bl-editorial-stories">
            {featured.map(story => <li key={story._id}>
              <article className="bl-editorial-story" data-journal-reveal="">
                <div className="bl-editorial-story-art">
                  <MatchDate value={story.createdAt} />
                  {story.match?.teamA && story.match?.teamB
                    ? <Scoreboard match={story.match} pixel />
                    : <BallersIcon name="recap" />}
                </div>
                <div className="bl-editorial-story-copy">
                  <h3>{story.headline}</h3>
                  {story.summary && <p>{story.summary}</p>}
                  {(story.body || story.summary) && <button className="bl-editorial-link" type="button" aria-haspopup="dialog"
                    onClick={() => setSelectedId(story._id)}>Read article</button>}
                  {story.match && <button type="button" className="bl-editorial-link" onClick={() => onMatch(matchPlayerId(story.match))}>
                    View match <BallersIcon name="right" />
                  </button>}
                </div>
              </article>
            </li>)}
          </ol>
    </ScrollGallery>)}
    {selected && <Modal title={selected.headline} showBrand={false} className="bl-editorial-story-dialog" bottomSheet={compact}
      onClose={() => setSelectedId(null)}>
      <article>
        <MatchDate value={selected.createdAt} />
        <ReportBody body={selected.body || selected.summary || ""} />
        {compact && selected.match && <button type="button" className="secondary-button"
          onClick={() => { setSelectedId(null); onMatch(matchPlayerId(selected.match)); }}>
          View match
        </button>}
      </article>
    </Modal>}
    {loading && <p role="status">Loading matchday news…</p>}
    {!loading && !error && !stories.length && <p>No match reports yet.</p>}
    {error && <div className="bl-editorial-notice"><p role="alert">{error}</p>
      <button type="button" className="secondary-button" onClick={onRetry}>Retry news</button></div>}
  </div>;
}

export function RecentMatchRail({ matches, loading, error, onRetry, onMatch }) {
  const viewport = useRef(null);
  const track = useRef(null);
  const manualUntil = useRef(0);
  const [paused, setPaused] = useState(false);
  const count = Math.min(matches.length, 5);
  const [loop, setLoop] = useState(false);
  const cycles = loop ? 3 : 1;

  useEffect(() => {
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    const wide = matchMedia("(min-width: 1010px)");
    const medium = matchMedia("(min-width: 650px)");
    const update = () => setLoop(!preference.matches && count > (wide.matches ? 3 : medium.matches ? 2 : 1));
    update();
    preference.addEventListener("change", update);
    wide.addEventListener("change", update);
    medium.addEventListener("change", update);
    return () => {
      preference.removeEventListener("change", update);
      wide.removeEventListener("change", update);
      medium.removeEventListener("change", update);
    };
  }, [count]);

  useEffect(() => {
    if (!count || paused || cycles === 1) return;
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
        const pixelsPerMillisecond = Math.max(.055, stride / (count * 7200));
        remainder += Math.min(now - previous, 50) * pixelsPerMillisecond;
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

  return <>
    {!!count && <div className="bl-editorial-rail" data-journal-reveal="">
      {loop && <div className="bl-editorial-rail-controls">
        <button className="bl-editorial-link" type="button" onClick={() => setPaused(value => !value)}>
          <BallersIcon name={paused ? "play" : "pause"} /> {paused ? "Play results" : "Pause results"}
        </button>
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
                <span className="bl-editorial-result-score">
                  <span>{match.teamA.label}</span><b>{match.teamA.score}–{match.teamB.score}</b><span>{match.teamB.label}</span>
                </span>
                <span className="bl-editorial-result-cta">Match card</span>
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
