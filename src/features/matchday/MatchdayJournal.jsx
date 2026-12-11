import { useEffect, useLayoutEffect, useRef } from "react";
import { ballersMark } from "../ballers/entryAppearance";
import BallersIcon from "../ballers/BallersIcon";
import PixelTitle from "./PixelTitle";
import "./matchday-journal.css";

function useFloatingName(interactive) {
  const hero = useRef(null);
  useLayoutEffect(() => {
    if (!interactive) return;
    const cover = hero.current;
    const floating = cover.closest(".bl-matchday-shell")?.querySelector(".bl-floating-name");
    const slot = cover.querySelector(".bl-title-slot");
    if (!floating || !slot) return;
    const motion = matchMedia("(prefers-reduced-motion: no-preference)");
    let frame = 0;

    function update() {
      frame = 0;
      const bounds = slot.getBoundingClientRect();
      const destination = floating.querySelector(".bl-pixel-title").getBoundingClientRect();
      const distance = cover.clientHeight * .64;
      const progress = Math.max(0, Math.min(1, -cover.getBoundingClientRect().top / distance));
      const t = progress ** 1.38;
      const scale = 1 + (destination.width / Math.max(1, bounds.width) - 1) * t;
      slot.style.setProperty("--title-x", (destination.left - bounds.left) * t + "px");
      slot.style.setProperty("--title-y", (destination.top - bounds.top) * t + "px");
      slot.style.setProperty("--title-scale", scale);
      cover.dataset.docked = (motion.matches ? progress === 1 : progress > .56) ? "true" : "false";
      floating.dataset.visible = cover.dataset.docked;
    }

    function schedule() {
      if (!frame) frame = requestAnimationFrame(update);
    }

    const observer = new ResizeObserver(schedule);
    observer.observe(slot);
    observer.observe(cover);
    window.addEventListener("scroll", schedule, { passive: true });
    motion.addEventListener("change", schedule);
    update();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("scroll", schedule);
      motion.removeEventListener("change", schedule);
      floating.removeAttribute("data-visible");
    };
  }, [interactive]);
  return hero;
}

export function MatchdayHero({ brand, theme, interactive = true }) {
  const hero = useFloatingName(interactive);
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

  return <section className="bl-matchday-hero" ref={hero} data-ballers-matchday-hero={interactive || undefined}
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
      onClick={event => { event.preventDefault(); showChapter("results"); }}><BallersIcon name="down" /></a>}
  </section>;
}

export function MatchdayChrome({ brand, compact, signedIn, avatar, onAccount, onHome }) {
  return <div className="bl-matchday-corners">
    <button className="bl-floating-name" data-compact={compact || undefined} aria-label={"Back to " + brand.name + " home"}
      type="button" onClick={onHome}><PixelTitle name={brand.name} /></button>
    <button className="bl-matchday-account mc-avatar" type="button" aria-label="Account menu" aria-haspopup="dialog"
      data-companion-surface="companion-seat" onClick={onAccount}>
      {avatar ? <img src={avatar} alt="" referrerPolicy="no-referrer" /> :
        signedIn ? <span aria-hidden="true">{signedIn.slice(0, 1).toUpperCase()}</span> : <BallersIcon name="profile" />}
    </button>
  </div>;
}

function showChapter(id) {
  const heading = document.getElementById("matchday-chapter-" + id);
  if (!heading) return;
  heading.focus({ preventScroll: true });
  heading.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
}

function followChapter(event) {
  if (event.pointerType !== "mouse" || !matchMedia("(prefers-reduced-motion: no-preference)").matches) return;
  const section = event.currentTarget;
  const rect = section.getBoundingClientRect();
  section.style.setProperty("--chapter-x", (event.clientX - rect.left) / rect.width * 100 + "%");
  section.style.setProperty("--chapter-y", (event.clientY - rect.top) / rect.height * 100 + "%");
}

function Chapter({ id, name, children }) {
  const headingId = "matchday-chapter-" + id;
  return <section className="bl-matchday-chapter" data-chapter={id} aria-labelledby={headingId}
    onPointerMove={id === "rankings" || id === "honours" ? followChapter : undefined}>
    <div className="bl-chapter-body">
      <h2 id={headingId} tabIndex={-1}>{name}</h2>
      {children}
    </div>
  </section>;
}

export default function MatchdayJournal({ brand, theme, home, results, rankings, squad, honours, organizer, onRecord, onCompare, onClubs, onCalendar, totals }) {
  const journal = useRef(null);
  useEffect(() => {
    if (!matchMedia("(prefers-reduced-motion: no-preference)").matches) return;
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.dataset.arrived = "";
        observer.unobserve(entry.target);
      }
    }, { threshold: .16 });
    for (const chapter of journal.current.querySelectorAll(".bl-chapter-body > h2, .bl-journal-destination")) observer.observe(chapter);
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
    <Chapter id="rankings" name="Rankings & season stats">
      <dl className="bl-journal-totals" aria-label="Community totals">
        {[["matches", "Games played"], ["goals", "Total goals"], ["players", "Total players"]].map(([key, label]) =>
          <div key={key}><dt>{label}</dt><dd>{Number.isFinite(totals?.[key]) ? totals[key].toLocaleString() : "—"}</dd></div>)}
      </dl>
      {rankings}
    </Chapter>
    <Chapter id="squad" name="Squad">{squad}</Chapter>
    <Chapter id="honours" name="Hall of Fame">{honours}</Chapter>
    <div className="bl-journal-destinations" aria-label="More from Matchday">
      {[["clubs", "Clubs", onClubs], ["calendar", "Calendar", onCalendar]].map(([icon, label, action]) =>
        <button type="button" className="bl-journal-destination" onClick={action} key={label}>
          <BallersIcon name={icon} /><span>{label}</span><BallersIcon name="right" />
        </button>)}
    </div>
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
