import { useEffect, useLayoutEffect, useRef } from "react";
import { ballersMark } from "../ballers/entryAppearance";
import BallersIcon from "../ballers/BallersIcon";
import BallersAppFooter from "../ballers/BallersAppFooter";
import LiquidSpotlight from "./LiquidSpotlight";
import { MatchdayMoment, MatchdayNews, RecentMatchRail } from "./MatchdayEditorial";
import MatchdayFeatureNav from "./MatchdayFeatureNav";
import PixelTitle from "./PixelTitle";
import { scrollMatchdaySection } from "./scrollMatchdaySection";
import "./matchday-journal.css";

export function MatchdayHero({ brand, theme, interactive = true }) {
  const hero = useRef(null);
  const title = useRef(null);

  return <section className="bl-matchday-hero" ref={hero} data-ballers-matchday-hero={interactive || undefined}>
    <div className="bl-matchday-art" aria-hidden="true">
      <div className="bl-matchday-floodlight">
        <div className="bl-matchday-pitch" />
        {brand.founding
          ? <img className="bl-matchday-crest" src={ballersMark(theme)} width="128" height="128" alt="" />
          : <span className="bl-matchday-crest bl-matchday-monogram">{brand.monogram}</span>}
      </div>
    </div>
    {interactive && <LiquidSpotlight hero={hero} title={title} brand={brand} theme={theme} />}
    <div className="bl-matchday-hero-inner">
      <p>Matchday</p>
      <div className="bl-title-slot">
        {interactive ? <h1 ref={title} tabIndex={-1}>
          <span className="bl-sr-only">{brand.name}</span><PixelTitle name={brand.name} />
        </h1> : <div ref={title} className="bl-matchday-title"><span className="bl-sr-only">{brand.name}</span><PixelTitle name={brand.name} /></div>}
      </div>
    </div>
    {interactive && <a className="bl-matchday-scroll" href="#journal-matchday-moment" aria-label="Scroll to Matchday Moment"
      onClick={event => { event.preventDefault(); scrollMatchdaySection("journal-matchday-moment"); }}><BallersIcon name="down" /></a>}
  </section>;
}

function JournalLightLines() {
  return <div className="bl-journal-light-field" aria-hidden="true">
    <svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice">
      <g className="bl-journal-light-lines">
        <path d="M-240 112C140 -137 242 287 537 268S1031 -76 1680 137
          M-240 146C142 -103 247 318 544 299S1045 -42 1680 168
          M-240 177C133 -71 269 347 557 325S1061 -10 1680 202
          M-240 587C174 357 311 737 677 647S1180 414 1680 642
          M-240 614C172 391 323 771 689 679S1192 444 1680 675
          M-240 644C180 423 336 800 703 710S1205 477 1680 708" />
      </g>
      <g className="bl-journal-light-lines bl-journal-light-lines--cross">
        <path d="M-130 886Q251 640 420 390T845 123T1508 -142
          M-143 916Q242 674 439 408T866 148T1518 -111
          M-157 946Q241 703 455 430T883 174T1528 -80
          M545 1055Q815 795 1148 765T1600 384" />
      </g>
    </svg>
  </div>;
}

export function MatchdayChrome({ brand, home, theme, signedIn, avatar, onAccount, onHome, playerId, onNavigate, onJump }) {
  return <header className="bl-matchday-corners" data-journal-top={home || undefined}>
    <button className="bl-home-brand" aria-label={"Back to " + brand.name + " home"} type="button" onClick={onHome}>
      {home ? <img src={ballersMark(theme)} alt="" width="32" height="32" /> : <PixelTitle name={brand.name} />}
    </button>
    <MatchdayFeatureNav playerId={playerId} onNavigate={onNavigate} onJump={onJump} />
    <button className="bl-matchday-account mc-avatar" type="button" aria-label="Account menu" aria-haspopup="dialog"
      data-companion-surface="companion-seat" onClick={onAccount}>
      {avatar ? <img src={avatar} alt="" referrerPolicy="no-referrer" /> :
        signedIn ? <span aria-hidden="true">{signedIn.slice(0, 1).toUpperCase()}</span> : <BallersIcon name="profile" />}
    </button>
  </header>;
}

function Chapter({ id, name, children }) {
  const headingId = "journal-" + id;
  return <section className="bl-matchday-chapter" data-chapter={id} aria-labelledby={headingId}>
    <div className="bl-chapter-body">
      <h2 id={headingId} tabIndex={-1} data-journal-reveal="heading">{name}</h2>
      {children}
    </div>
  </section>;
}

export default function MatchdayJournal({ brand, theme, moment, news, results, community, jump,
  organizer, onRecord, onCompare, onHome, onMatch, onArchive, onCalendar }) {
  const journal = useRef(null);
  useEffect(() => {
    if (!jump) return;
    const observer = new MutationObserver(move);
    function move() { if (scrollMatchdaySection(jump, true)) observer.disconnect(); }
    observer.observe(journal.current, { childList: true, subtree: true });
    const frame = requestAnimationFrame(move);
    return () => { cancelAnimationFrame(frame); observer.disconnect(); };
  }, [jump]);
  useEffect(() => {
    if (!matchMedia("(prefers-reduced-motion: no-preference)").matches) return;
    const root = journal.current;
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.dataset.arrived = "";
        observer.unobserve(entry.target);
      }
    }, { rootMargin: "0px 0px -12% 0px" });
    function observeSections() {
      for (const section of root.querySelectorAll("[data-journal-reveal]:not([data-arrived])")) observer.observe(section);
    }
    observeSections();
    const mountedSections = new MutationObserver(observeSections);
    mountedSections.observe(root, { childList: true, subtree: true });
    return () => { observer.disconnect(); mountedSections.disconnect(); };
  }, []);

  return <div className="bl-matchday-journal" ref={journal}>
    <JournalLightLines />
    <MatchdayHero brand={brand} theme={theme} />
    <Chapter id="matchday-moment" name="Matchday Moment">
      <MatchdayMoment {...moment} onMatch={onMatch} />
      {community}
      <div className="bl-journal-tools" data-journal-reveal="">
        {organizer && <button className="bl-journal-action" type="button" onClick={onRecord}>Record Result <BallersIcon name="right" /></button>}
        <button className="bl-journal-action" type="button" onClick={onCompare}>Compare players <BallersIcon name="right" /></button>
      </div>
    </Chapter>
    <Chapter id="matchday-news" name="Matchday news">
      <MatchdayNews {...news} onMatch={onMatch} />
    </Chapter>
    <Chapter id="recent-results" name="Recent results">
      <RecentMatchRail {...results} onMatch={onMatch} />
      <div className="bl-journal-match-links" data-journal-reveal="">
        <button type="button" className="secondary-button" onClick={onArchive}>Open match archive</button>
        <button type="button" className="secondary-button" onClick={onCalendar}>Open calendar</button>
      </div>
    </Chapter>
    <Chapter id="about" name={`About ${brand.name}`}>
      <div className="bl-journal-about" data-journal-reveal="">
        <p>Follow {brand.name}’s football fixtures, match reports, and player records on Ballers.</p>
      </div>
    </Chapter>
    <BallersAppFooter theme={theme} onArena={onHome} backLabel="Back to Matchday top" />
  </div>;
}

export function FocusedWorkspace({ title, backLabel, onBack, children }) {
  const heading = useRef(null);
  useLayoutEffect(() => { heading.current.focus({ preventScroll: true }); }, []);
  return <section className="bl-record-workspace" aria-labelledby="matchday-workspace-title">
    <button className="secondary-button" type="button" onClick={onBack}><BallersIcon name="left" /> {backLabel}</button>
    <h1 ref={heading} id="matchday-workspace-title" tabIndex={-1}>{title}</h1>
    {children}
  </section>;
}
