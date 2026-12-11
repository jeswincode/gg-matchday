import { useEffect, useLayoutEffect, useRef } from "react";
import { ballersMark } from "../ballers/entryAppearance";
import BallersIcon from "../ballers/BallersIcon";
import BallersAppFooter from "../ballers/BallersAppFooter";
import MatchdayFeatureNav from "./MatchdayFeatureNav";
import PixelTitle from "./PixelTitle";
import { scrollMatchdaySection } from "./scrollMatchdaySection";
import "./matchday-journal.css";

export function MatchdayHero({ brand, theme, interactive = true }) {
  const title = useRef(null);

  function follow(event) {
    if (event.pointerType !== "mouse" || !matchMedia("(prefers-reduced-motion: no-preference)").matches) return;
    const cover = event.currentTarget;
    const bounds = cover.getBoundingClientRect();
    const word = title.current.getBoundingClientRect();
    cover.style.setProperty("--hero-light-x", (event.clientX - bounds.left) / bounds.width * 100 + "%");
    cover.style.setProperty("--hero-light-y", (event.clientY - bounds.top) / bounds.height * 100 + "%");
    title.current.style.setProperty("--pixel-x", (event.clientX - word.left) / word.width * 100 + "%");
    title.current.style.setProperty("--pixel-y", (event.clientY - word.top) / word.height * 100 + "%");
    cover.dataset.spotlight = "";
  }

  function reset(event) {
    delete event.currentTarget.dataset.spotlight;
    event.currentTarget.style.removeProperty("--hero-light-x");
    event.currentTarget.style.removeProperty("--hero-light-y");
  }

  return <section className="bl-matchday-hero" data-ballers-matchday-hero={interactive || undefined}
    onPointerMove={interactive ? follow : undefined} onPointerLeave={interactive ? reset : undefined}>
    <div className="bl-matchday-art" aria-hidden="true">
      <div className="bl-matchday-floodlight">
        <div className="bl-matchday-pitch" />
        {brand.founding
          ? <img className="bl-matchday-crest" src={ballersMark(theme)} width="128" height="128" alt="" />
          : <span className="bl-matchday-crest bl-matchday-monogram">{brand.monogram}</span>}
      </div>
    </div>
    <div className="bl-matchday-hero-inner">
      <p>Matchday</p>
      <div className="bl-title-slot">
        {interactive ? <h1 ref={title} tabIndex={-1}>
          <span className="bl-sr-only">{brand.name}</span><PixelTitle name={brand.name} />
        </h1> : <div ref={title} className="bl-matchday-title"><span className="bl-sr-only">{brand.name}</span><PixelTitle name={brand.name} /></div>}
      </div>
    </div>
    {interactive && <a className="bl-matchday-scroll" href="#matchday-chapter-results" aria-label="Scroll to Matchday news"
      onClick={event => { event.preventDefault(); scrollMatchdaySection("matchday-chapter-results"); }}><BallersIcon name="down" /></a>}
  </section>;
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
  const headingId = "matchday-chapter-" + id;
  return <section className="bl-matchday-chapter" data-chapter={id} aria-labelledby={headingId}>
    <div className="bl-chapter-body">
      <h2 id={headingId} tabIndex={-1}>{name}</h2>
      {children}
    </div>
  </section>;
}

export default function MatchdayJournal({ brand, theme, home, results, jump, organizer, onRecord, onCompare, onHome }) {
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
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.dataset.arrived = "";
        observer.unobserve(entry.target);
      }
    }, { threshold: .16 });
    for (const chapter of journal.current.querySelectorAll(".bl-chapter-body > h2")) observer.observe(chapter);
    return () => observer.disconnect();
  }, []);

  return <div className="bl-matchday-journal" ref={journal}>
    <MatchdayHero brand={brand} theme={theme} />
    <Chapter id="results" name="Matchday news">
      <div className="bl-journal-results">{home}{results}</div>
      <div className="bl-journal-tools">
        {organizer && <button className="bl-journal-action" type="button" onClick={onRecord}>Record Result <BallersIcon name="right" /></button>}
        <button className="bl-journal-action" type="button" onClick={onCompare}>Compare players <BallersIcon name="right" /></button>
      </div>
    </Chapter>
    <BallersAppFooter theme={theme} onArena={onHome} backLabel="Back to Matchday top">
      <section className="bl-journal-about" aria-labelledby="journal-about">
        <h2 id="journal-about" tabIndex={-1}>About {brand.name}</h2>
        <p>Follow {brand.name}’s football fixtures, match reports, and player records on Ballers.</p>
      </section>
    </BallersAppFooter>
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
