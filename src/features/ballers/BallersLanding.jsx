import { useEffect, useRef, useState } from "react";
import { date, rating } from "../../lib/format";
import { fixtureDateLabel } from "../clubs/clubPresentation";
import BallersIcon from "./BallersIcon";
import BallersArena from "./BallersArena";
import BallersEntryTheme from "./BallersEntryTheme";
import BallersHeaderAction from "./BallersHeaderAction";
import BallersPresence from "./BallersPresence";
import useCrestPress from "./useCrestPress";

const screens = [
  { label: "Scores", title: "Latest result", icon: "recap" },
  { label: "Fixtures", title: "Next kickoff", icon: "calendar" },
  { label: "Rankings", title: "Season rankings", icon: "leaderboard" },
];

function PreviewContent({ view, preview }) {
  const { result, fixture, leaders, unavailable } = preview || { leaders: [], unavailable: [] };
  if (unavailable[view]) return <p className="bl-preview-empty">Preview temporarily unavailable.</p>;
  if (view === 0 && result?.teamA && result.teamB) {
    return <div className="bl-preview-result">
      <div className="bl-preview-meta"><span>Full time</span><time>{date(result.date)}</time></div>
      <div className="bl-preview-score">
        <span>{result.teamA.label}</span><strong>{result.teamA.score}–{result.teamB.score}</strong><span>{result.teamB.label}</span>
      </div>
      <p>{result.name}</p>
    </div>;
  }
  if (view === 1 && fixture) {
    return <div className="bl-preview-result">
      <div className="bl-preview-meta"><span>Confirmed</span><time>{fixtureDateLabel(fixture)}</time></div>
      <div className="bl-preview-score">
        <span>{fixture.clubAName || fixture.clubAId?.name || "Home club"}</span>
        <strong className="bl-preview-versus">VS</strong>
        <span>{fixture.clubBName || fixture.clubBId?.name || "Away club"}</span>
      </div>
    </div>;
  }
  if (view === 2 && leaders.length) {
    return <ol className="bl-preview-ranks">
      {leaders.map(player => <li key={player.playerId}>
        <span className="bl-rank-number">{player.rank}</span><strong>{player.name}</strong>
        <span aria-label={"GG Rating " + rating(player.ggRating)}>{rating(player.ggRating)}</span>
      </li>)}
    </ol>;
  }
  return <p className="bl-preview-empty">{[
    "The first recorded score will appear here.",
    "There are no confirmed upcoming fixtures.",
    "The current season has no ranked players yet.",
  ][view]}</p>;
}

function PreviewPanel({ view, preview, device = false }) {
  const screen = screens[view];
  return <article className={device ? "bl-preview-device" : "bl-preview-panel"} aria-label={screen.title}>
    <header className="bl-preview-head">
      <span className="bl-preview-icon"><BallersIcon name={screen.icon} /></span>
      <div><span>GG Matchday</span><h3>{screen.title}</h3></div>
    </header>
    <PreviewContent view={view} preview={preview} />
  </article>;
}

function Showcase({ preview }) {
  const [view, setView] = useState(0);
  const [playing, setPlaying] = useState(() => !matchMedia("(prefers-reduced-motion: reduce)").matches);
  const surface = useRef(null);

  useEffect(() => {
    if (!playing) return;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const observer = new IntersectionObserver(([entry]) => {
      clearInterval(timer);
      if (entry.isIntersecting) timer = window.setInterval(() => {
        if (!document.hidden && !surface.current?.matches(":hover, :focus-within")) {
          setView(index => (index + 1) % screens.length);
        }
      }, 6500);
    }, { threshold: .25 });
    function preferenceChanged() { if (motion.matches) setPlaying(false); }
    let timer;
    observer.observe(surface.current);
    motion.addEventListener("change", preferenceChanged);
    return () => {
      observer.disconnect();
      motion.removeEventListener("change", preferenceChanged);
      clearInterval(timer);
    };
  }, [playing]);

  return <section className="bl-showcase" ref={surface} aria-label="Matchday showcase">
    <div className="bl-preview-stack">
      <PreviewPanel key={view} view={view} preview={preview} />
      <div className="bl-preview-phone" aria-hidden="true"><PreviewPanel view={(view + 1) % screens.length} preview={preview} device /></div>
    </div>
    <div className="bl-preview-toolbar">
      <div role="group" aria-label="Showcase views">
        {screens.map((screen, index) => <button key={screen.label} type="button" aria-pressed={index === view}
          onClick={() => { setPlaying(false); setView(index); }}>{screen.label}</button>)}
      </div>
      <button type="button" className="bl-preview-play" onClick={() => setPlaying(value => !value)}
        aria-label={playing ? "Pause showcase" : "Play showcase"}>{playing ? "Ⅱ" : "▶"}</button>
    </div>
  </section>;
}

const chapters = [
  {
    label: "Match centre", title: "The final whistle is just the start.", view: 0,
    description: "Open a result to see who played, who scored, and how each player performed. Vote for Player of the Match when you’re eligible, and share a direct link to the result.",
  },
  {
    label: "Clubs and fixtures", title: "Know who’s next.", view: 1,
    description: "See confirmed kickoffs and browse club squads. Members can follow their own Club, and captains can manage fixture requests and squad decisions.",
  },
  {
    label: "Players and rankings", title: "Follow the form.", view: 2,
    description: "Track a player’s season, compare performances, and browse overall, attack and defense rankings. Awards keep the record of standout players from past seasons.",
  },
];

function scrollToLandingSection(id) {
  const section = document.getElementById(id);
  section?.focus({ preventScroll: true });
  section?.scrollIntoView({ block: "start" });
}

export default function BallersLanding({ preview, onOpen, openButtonRef, theme, onTheme, presence }) {
  const page = useRef(null);
  const crestPress = useCrestPress(() => scrollToLandingSection("ballers-top"));
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.setAttribute("data-entered", "");
        observer.unobserve(entry.target);
      }
    }, { threshold: .22 });
    for (const section of page.current.querySelectorAll(".bl-chapter, .bl-finale")) observer.observe(section);
    return () => observer.disconnect();
  }, []);

  function scrollToSection(event) {
    event.preventDefault();
    scrollToLandingSection(event.currentTarget.hash.slice(1));
  }

  return <div className="bl-page" ref={page}>
    <header className="bl-header">
      <div className="bl-header-inner">
        <a className="bl-wordmark" href="#ballers-top" {...crestPress} aria-label="Ballers landing page">BALLERS<span>.</span></a>
        <BallersHeaderAction icon="recap" label="Inside Ballers" href="#ballers-features" onClick={scrollToSection} />
        <BallersEntryTheme theme={theme} onTheme={onTheme} />
        <BallersPresence presence={presence} />
        <button type="button" className="bl-button bl-open" ref={openButtonRef} onClick={onOpen} aria-haspopup="dialog">Open Ballers <span aria-hidden="true">↗</span></button>
      </div>
    </header>
    <main id="ballers-top" tabIndex={-1}>
      <section className="bl-hero" aria-labelledby="ballers-title">
        <BallersArena interactive />
        <div className="bl-hero-inner">
          <div className="bl-hero-copy">
            <h1 id="ballers-title">YOUR FOOTBALL.<br /><em>ON THE RECORD.</em></h1>
            <p>Follow the score, see who’s playing next, and track how your football community is doing across the season.</p>
            <a href="#ballers-features" className="bl-explore" onClick={scrollToSection}>Explore Ballers <span aria-hidden="true">↓</span></a>
          </div>
          <Showcase preview={preview} />
        </div>
      </section>
      <section className="bl-features" id="ballers-features" aria-labelledby="ballers-features-title" tabIndex={-1}>
        <h2 id="ballers-features-title">Inside Ballers</h2>
        {chapters.map(chapter => <article key={chapter.label} className="bl-chapter" data-view={chapter.view}>
          <div className="bl-chapter-copy">
            <p>{chapter.label}</p><h3>{chapter.title}</h3><div>{chapter.description}</div>
          </div>
          <div className="bl-chapter-art"><PreviewPanel view={chapter.view} preview={preview} /></div>
        </article>)}
      </section>
      <section className="bl-community" aria-labelledby="ballers-community-title">
        <h2 id="ballers-community-title">Your group. Your football.</h2>
        <dl>
          <div><dt>Join your community</dt><dd>Use an invitation from your group to get into the right Matchday workspace.</dd></div>
          <div><dt>Connect your player profile</dt><dd>Link your account to the roster to see the matches, Clubs and awards that belong to you.</dd></div>
          <div><dt>Keep the record together</dt><dd>Organizers record results and player performances. Members can revisit them from any device.</dd></div>
        </dl>
      </section>
      <footer className="bl-finale">
        <div className="bl-finale-action">
          <h2>Bring your football community.</h2>
          <button type="button" className="bl-button" onClick={onOpen} aria-haspopup="dialog">Open Ballers <span aria-hidden="true">↗</span></button>
        </div>
        <div className="bl-finale-mark" aria-label="Ballers">
          <span aria-hidden="true">BALLERS</span><strong aria-hidden="true">BALLERS</strong>
        </div>
      </footer>
    </main>
  </div>;
}
