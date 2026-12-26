import { wrappedStoryKind, wrappedPlayers, wrappedRating, wrappedRecord } from "./wrappedStory";
import { ALL_STARS_BALL_DOM_FILTER, ALL_STARS_BALL_SMALL } from "../companion/allStarsBall";
import "./wrapped-story.css";

function Value({ slide }) {
  // The exact (unrounded and unabridged) API value is always available.
  // Animation is a visual entrance, never a synthetic live data feed.
  return <strong className="bl-wrapped-value" data-long-value={String(slide.value).length > 7 || undefined}>{slide.value}</strong>;
}

function PitchLines() {
  return <svg className="bl-story-pitch" viewBox="0 0 240 124" aria-hidden="true">
    <g fill="none" stroke="currentColor" strokeWidth="1.25">
      <rect x="11" y="10" width="218" height="104" rx="3" />
      <path d="M120 10v104M11 35h32v54H11M11 48h13v28H11M229 35h-32v54h32M229 48h-13v28h13" />
      <circle cx="120" cy="62" r="20" /><circle cx="120" cy="62" r="1.5" fill="currentColor" />
    </g>
  </svg>;
}

function Emblem({ kind }) {
  return <svg className="bl-story-emblem" viewBox="0 0 80 80" aria-hidden="true">
    <g fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinejoin="round" strokeLinecap="round">
      {kind === "golden-boot" ? <path d="M20 27l17 4 8 19 19 6q7 4 3 11H13l-3-8 12-14zM36 36l-8 4m13 4-9 4M17 67v5m13-5v5m29-5v5" /> :
        kind === "assist-leader" || kind === "partner" ? <><circle cx="18" cy="24" r="7" /><circle cx="62" cy="24" r="7" /><path d="M9 51V45q0-10 9-10t9 10v6m26 0V45q0-10 9-10t9 10v6M20 61h39m-33-7-7 7 7 7m26-14 7 7-7 7" /></> :
        kind === "defensive" ? <><path d="M40 11l27 9v19q0 22-27 32Q13 61 13 39V20zM27 40l9 9 16-19" /><path d="M40 18l20 7v13" opacity=".55" /></> :
        kind === "offensive" ? <><path d="M43 9 17 41h22l-4 30 28-37H41z" /><path d="M11 25l11-12m-11 1 5-6m43 49 9-11" /></> :
        kind === "clasico" || kind === "rivalry" ? <><path d="M9 15h24v25H9zm38 25h24v25H47zM32 29h16m-8-8 8 8-8 8M48 51H32m8-8-8 8 8 8" /></> :
        kind === "clubs" ? <><path d="M12 18l20-6 20 6v15q0 16-20 25Q12 49 12 33z" /><path d="M42 42l12-4 16 5v13q0 13-16 20-12-6-15-12M23 32h18" /></> :
        kind === "standout" ? <><path d="m40 8 10 21 23 3-16 16 4 23-21-11-21 11 4-23L7 32l23-3z" /><path d="m40 22 5 12 13 2-9 9 2 13-11-6-11 6 2-13-9-9 13-2z" opacity=".40" /></> :
        <><path d="M25 12h30v25a15 15 0 0 1-30 0zM25 17H11v8a16 16 0 0 0 14 16m30-24h14v8a16 16 0 0 1-14 16M40 52v13m-13 7h26m-21-7h16" /><path d="m37 25 3-6 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5z" strokeWidth="2" /></>}
    </g>
  </svg>;
}

function ScoreHero({ slide, match }) {
  const biggest = slide.id === "biggest-win";
  const hasScore = Number.isSafeInteger(match?.scoreA) && match.scoreA >= 0 &&
    Number.isSafeInteger(match?.scoreB) && match.scoreB >= 0;
  const scoreNote = hasScore ? (biggest ? Math.abs(match.scoreA - match.scoreB) + " GOAL MARGIN" : match.scoreA + match.scoreB + " TOTAL GOALS") : "FT";
  return <div className="bl-story-hero bl-story-scoreboard" data-biggest-win={biggest || undefined}>
    <span className="bl-story-board-tag"><i aria-hidden="true" /> {scoreNote}</span>
    {match?.teamA && match?.teamB && <div className="bl-story-score-teams" aria-hidden="true">
      <span>{match.teamA}</span><i /><span>{match.teamB}</span>
    </div>}
    <Value slide={slide} />
    <div className="bl-story-board-line" aria-hidden="true"><i /><i /><i /><i /><i /></div>
  </div>;
}

function GoalHero({ slide }) {
  return <div className="bl-story-hero bl-story-goal">
    <div className="bl-story-goal-net" aria-hidden="true">
      <svg viewBox="0 0 180 120"><path d="M28 18H148V102H28ZM28 18 6 39v64h22m120-85 22 21v64h-22" fill="none" stroke="currentColor" strokeWidth="3" />
        <path d="M48 18v84m20-84v84m20-84v84m20-84v84m20-84v84M28 35h120m-120 17h120m-120 17h120m-120 17h120" fill="none" stroke="currentColor" strokeWidth=".8" />
      </svg>
      <img src={ALL_STARS_BALL_SMALL} alt="" draggable="false" style={{ filter: ALL_STARS_BALL_DOM_FILTER }} />
    </div>
    <Value slide={slide} />
  </div>;
}

function PlayersHero({ slide, community }) {
  const group = wrappedPlayers(community?.players ?? Number(slide.value));
  return <div className="bl-story-hero bl-story-players">
    <Value slide={slide} />
    <div className="bl-story-crowd" aria-hidden="true">
      {Array.from({ length: group?.markers ?? 0 }, (_, i) => <i key={i} style={{ "--mark-index": i }} />)}
      {group?.extra > 0 && <span>+{group.extra}</span>}
    </div>
  </div>;
}

function CalendarHero({ slide, community }) {
  const month = community?.busiestMonth?.month;
  return <div className="bl-story-hero bl-story-calendar">
    <div className="bl-story-months" aria-hidden="true">
      {["JAN","FEB","MAR","APR","MAY","JUN","JUL","AUG","SEP","OCT","NOV","DEC"].map((label, i) => <span key={i} data-picked={month === i + 1 || undefined}>{label}</span>)}
    </div>
    <Value slide={slide} />
  </div>;
}

function AppearancesHero({ slide, personal }) {
  const record = wrappedRecord(personal);
  return <div className="bl-story-hero bl-story-record">
    <PitchLines />
    <Value slide={slide} />
    {record && <div className="bl-story-record-detail">
      <div className="bl-story-record-meter" aria-hidden="true">
        {record.filter(item => item.percent > 0).map(item => <i key={item.label} data-result={item.label}
          style={{ "--result-width": item.percent + "%" }} />)}
      </div>
      <div className="bl-story-record-grid">
        {record.map(item => <span key={item.label}><b>{item.value}</b><small>{item.label}</small></span>)}
      </div>
    </div>}
  </div>;
}

function ContributionHero({ slide }) {
  const pair = String(slide.value).match(/^(\d+)\s*\+\s*(\d+)$/);
  return <div className="bl-story-hero bl-story-contributions">
    <PitchLines />
    <div className="bl-story-contribution-labels" aria-hidden="true"><span>GOALS</span><span>ASSISTS</span></div>
    {pair ? <strong className="bl-wrapped-value"><span>{pair[1]}</span><i> + </i><span>{pair[2]}</span></strong> : <Value slide={slide} />}
    <div className="bl-story-contribution-icons" aria-hidden="true"><img src={ALL_STARS_BALL_SMALL} alt="" draggable="false" style={{ filter: ALL_STARS_BALL_DOM_FILTER }} /><Emblem kind="assist-leader" /></div>
  </div>;
}

function RatingHero({ slide, highlight }) {
  const rating = wrappedRating(slide.value);
  return <div className={"bl-story-hero bl-story-rating" + (highlight ? " bl-story-rating-highlight" : "")}>
    <svg className="bl-story-rating-meter" viewBox="0 0 180 103" aria-hidden="true">
      <path d="M20 90a70 70 0 0 1 140 0" fill="none" stroke="currentColor" strokeOpacity=".18" strokeWidth="11" strokeLinecap="round" pathLength="100" />
      {rating !== null && <path d="M20 90a70 70 0 0 1 140 0" fill="none" stroke="currentColor" strokeWidth="11" strokeLinecap="round" pathLength="100" strokeDasharray={rating * 100 + " 100"} className="bl-story-rating-fill" style={{ "--rating-length": rating * 100 }} />}
      <path d="M20 90h8m8-45 6 4M90 20v9m48 20 6-4m8 45h8" stroke="currentColor" strokeWidth="1.5" opacity=".55" />
    </svg>
    <Value slide={slide} />
    {rating !== null && <span className="bl-story-rating-scale">OUT OF 10</span>}
  </div>;
}

function CrestHero({ slide, kind }) {
  return <div className={"bl-story-hero bl-story-crest bl-story-crest-" + kind}>
    <PitchLines />
    <Emblem kind={kind} />
    <Value slide={slide} />
  </div>;
}

function HonourHero({ slide, kind }) {
  const emblem = kind === "honour" ? slide.id.slice(7) : kind;
  return <div className={"bl-story-hero bl-story-honour bl-story-honour-" + emblem}>
    <div className="bl-story-medal" aria-hidden="true"><div><Emblem kind={emblem} /></div></div>
    <Value slide={slide} />
  </div>;
}

function PosterHero({ slide, kind }) {
  return <div className={"bl-story-hero bl-story-poster bl-story-poster-" + kind}>
    <div className="bl-story-poster-art" aria-hidden="true" />
    <Value slide={slide} />
  </div>;
}

export default function WrappedStorySlide({ slide, data }) {
  const kind = wrappedStoryKind(slide.id);
  let hero;
  switch (kind) {
    case "season": case "closing": hero = <PosterHero slide={slide} kind={kind} />; break;
    case "goals": hero = <GoalHero slide={slide} />; break;
    case "players": hero = <PlayersHero slide={slide} community={data.community} />; break;
    case "score": hero = <ScoreHero slide={slide} match={slide.id === "biggest-win" ? data.community?.biggestWin : data.community?.highestScoringMatch} />; break;
    case "calendar": hero = <CalendarHero slide={slide} community={data.community} />; break;
    case "appearances": hero = <AppearancesHero slide={slide} personal={data.personal} />; break;
    case "contributions": hero = <ContributionHero slide={slide} />; break;
    case "rating": case "best-match": hero = <RatingHero slide={slide} highlight={kind === "best-match"} />; break;
    case "clubs": case "rivalry": hero = <CrestHero slide={slide} kind={kind} />; break;
    case "standout": case "partner": case "honour": hero = <HonourHero slide={slide} kind={kind} />; break;
    default: hero = <div className="bl-story-hero bl-story-standard"><Value slide={slide} /></div>;
  }
  return <article className="bl-wrapped-slide bl-wrapped-editorial" data-kind={kind} data-scope={slide.scope} aria-live="polite">
    <p className="bl-wrapped-eyebrow">{slide.eyebrow}</p>
    <h2>{slide.title}</h2>
    {hero}
    <p className="bl-wrapped-detail">{slide.detail}</p>
  </article>;
}
