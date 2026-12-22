import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { ballersMark } from "../ballers/entryAppearance";
import BallersIcon from "../ballers/BallersIcon";
import BallersAppFooter from "../ballers/BallersAppFooter";
import LiquidSpotlight from "./LiquidSpotlight";
import { MatchdayMoment, MatchdayNews, RecentMatchRail } from "./MatchdayEditorial";
import MatchdayFeatureNav, { MatchdaySidebar } from "./MatchdayFeatureNav";
import useBallersMobile from "../ballers/useBallersMobile";
import useCrestPress from "../ballers/useCrestPress";
import PixelTitle from "./PixelTitle";
import { scrollMatchdaySection } from "./scrollMatchdaySection";
import useJournalReveal from "./useJournalReveal";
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

export function JournalLightLines() {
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

export function MatchdayChrome({ brand, home, theme, signedIn, avatar, onAccount, onHome, playerId, onNavigate, onJump,
  compactHome, onCommunities, onClose }) {
  const mobile = useBallersMobile();
  const sidebar = useRef(null);
  const sidebarId = useId();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const crestPress = useCrestPress(mobile ? () => {
    if (sidebar.current?.open) return;
    sidebar.current?.showModal();
    setSidebarOpen(true);
  } : onHome);

  const nightLeague = mobile && Boolean(signedIn);
  const menuButton = <button className="bl-home-brand" aria-label={mobile && signedIn ? "Menu"
      : mobile ? "Open " + brand.name + " navigation" : "Back to " + brand.name + " home"}
      aria-haspopup={mobile ? "dialog" : undefined} aria-expanded={mobile ? sidebarOpen : undefined}
      aria-controls={mobile ? sidebarId : undefined} type="button" {...crestPress}>
      {!onClose && <img src={ballersMark(theme)} alt="" width="35" height="35" />}
      {nightLeague && <span className="bl-crest-menu-label" aria-hidden="true">Menu</span>}
    </button>;
  return <header className={"bl-matchday-corners" + (compactHome ? " bl-mobile-home-header" : "")}
    data-night-bar={nightLeague ? "" : undefined} data-journal-top={home && !compactHome && !nightLeague || undefined} data-mobile={mobile || undefined}>
    {!nightLeague && menuButton}
    {nightLeague && <span className="bl-night-wordmark">BALLERS<span>.</span></span>}
    {mobile
      ? <MatchdaySidebar panel={sidebar} id={sidebarId} brand={brand} playerId={playerId} signedIn={Boolean(signedIn)}
        onNavigate={onNavigate} onJump={onJump} onClose={() => setSidebarOpen(false)} />
      : <MatchdayFeatureNav playerId={playerId} onNavigate={onNavigate} onJump={onJump} />}
    {nightLeague && <button type="button" className="bl-community-title" onClick={onCommunities}
      aria-label={"Switch community, current community " + brand.name}>
      <span>{brand.name}</span><BallersIcon name="down" />
    </button>}
    {nightLeague && menuButton}
    {onClose ? <button type="button" className="bl-close-you" aria-label="Close You" onClick={onClose}><BallersIcon name="close" /></button>
      : nightLeague ? null
      : compactHome ? (onCommunities
      ? <button className="bl-mobile-home-community" type="button" aria-label={"Switch community, current community " + brand.name}
        onClick={onCommunities}>{brand.name}<BallersIcon name="down" /></button>
      : <span className="bl-mobile-home-community">{brand.name}</span>)
      : <button className="bl-matchday-account mc-avatar" type="button" aria-label="Account menu" aria-haspopup="dialog"
      data-companion-surface="companion-seat" onClick={onAccount}>
      {avatar ? <img src={avatar} alt="" referrerPolicy="no-referrer" /> :
        signedIn ? <span aria-hidden="true">{signedIn.slice(0, 1).toUpperCase()}</span> : <BallersIcon name="profile" />}
    </button>}
  </header>;
}

export function Chapter({ id, name, headingId = "journal-" + id, children }) {
  return <section className="bl-matchday-chapter" data-chapter={id} aria-labelledby={headingId}>
    <div className="bl-chapter-body">
      <h2 id={headingId} tabIndex={-1} data-journal-reveal="heading">{name}</h2>
      {children}
    </div>
  </section>;
}

export default function MatchdayJournal({ brand, theme, moment, news, results, community, jump,
  organizer, onRecord, onCompare, onHome, onMatch, onArchive, onCalendar, onSquad, mobile, kickoff }) {
  const journal = useRef(null);
  useJournalReveal(journal);
  useEffect(() => {
    if (!jump) return;
    const observer = new MutationObserver(move);
    function move() { if (scrollMatchdaySection(jump, true)) observer.disconnect(); }
    observer.observe(document.getElementById("root"), { childList: true, subtree: true, attributes: true, attributeFilter: ["inert", "hidden"] });
    const frame = requestAnimationFrame(move);
    return () => { cancelAnimationFrame(frame); observer.disconnect(); };
  }, [jump]);

  return <div className="bl-matchday-journal" ref={journal}>
    <JournalLightLines />
    <MatchdayHero brand={brand} theme={theme} />
    {mobile && <div className="bl-phone-priority">
      {kickoff}
      <div className="bl-phone-quick-links">
        <button className="secondary-button" type="button" onClick={onSquad}>Squad</button>
        <button className="secondary-button" type="button" onClick={onCalendar}>Calendar</button>
        {organizer && !moment.match && <button className="secondary-button" type="button" onClick={onRecord}>Record first result</button>}
      </div>
    </div>}
    <Chapter id="matchday-moment" name="Matchday Moment">
      <MatchdayMoment {...moment} onMatch={onMatch} />
      {community}
      <div className="bl-journal-tools" data-journal-reveal="">
        {organizer && <button className="bl-journal-action" type="button" onClick={onRecord}>Record Result <BallersIcon name="right" /></button>}
        <button className="bl-journal-action" type="button" onClick={onCompare}>Compare players <BallersIcon name="right" /></button>
      </div>
    </Chapter>
    <Chapter id="matchday-news" name="Latest news">
      <MatchdayNews {...news} onMatch={onMatch} />
    </Chapter>
    <Chapter id="recent-results" name="Recent results">
      <RecentMatchRail {...results} onMatch={onMatch} />
      <div className="bl-journal-match-links" data-journal-reveal="">
        <button type="button" className="secondary-button" onClick={onArchive}>Open match archive</button>
        <button type="button" className="secondary-button" onClick={onCalendar}>Open calendar</button>
      </div>
    </Chapter>
    <BallersAppFooter theme={theme} onArena={onHome} backLabel="Back to Matchday top" communityName={brand.name} />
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
