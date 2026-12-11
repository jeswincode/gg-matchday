import { useEffect, useLayoutEffect, useRef } from "react";
import { ballersMark } from "../ballers/entryAppearance";
import BallersIcon from "../ballers/BallersIcon";
import nightPitch from "../home/night-pitch.webp";
import "./matchday-journal.css";

const chapters = [
  ["results", "Matchday"], ["record", "Record"], ["rankings", "Rankings"], ["squad", "Squad"],
];
const destinations = [["clubs", "Clubs"], ["calendar", "Calendar"], ["trophy", "Hall of Fame"]];

export function MatchdayHero({ brand, theme, interactive = true, children }) {
  function follow(event) {
    if (event.pointerType !== "mouse" || !matchMedia("(prefers-reduced-motion: no-preference)").matches) return;
    const cover = event.currentTarget;
    const bounds = cover.getBoundingClientRect();
    cover.style.setProperty("--hero-light-x", (event.clientX - bounds.left) / bounds.width * 100 + "%");
    cover.style.setProperty("--hero-light-y", (event.clientY - bounds.top) / bounds.height * 100 + "%");
  }

  function reset(event) {
    event.currentTarget.style.removeProperty("--hero-light-x");
    event.currentTarget.style.removeProperty("--hero-light-y");
  }

  return <section className="bl-matchday-hero" data-ballers-matchday-hero={interactive || undefined}
    style={{ "--hero-image": `url("${nightPitch}")` }}
    onPointerMove={interactive ? follow : undefined} onPointerLeave={interactive ? reset : undefined}>
    <div className="bl-matchday-floodlight" aria-hidden="true">
      <div className="bl-matchday-pitch" />
      {brand.founding
        ? <img className="bl-matchday-crest" src={ballersMark(theme)} width="128" height="128" alt="" />
        : <span className="bl-matchday-crest bl-matchday-monogram">{brand.monogram}</span>}
    </div>
    <div className="bl-matchday-hero-inner">
      <p>Matchday</p>
      {interactive ? <h1 tabIndex={-1}>{brand.name}</h1> : <span className="bl-matchday-title">{brand.name}</span>}
      {interactive ? children : <div className="bl-matchday-destinations">
        {destinations.map(([icon, label]) => <span key={label}><BallersIcon name={icon} />{label}</span>)}
      </div>}
    </div>
  </section>;
}

function showChapter(id) {
  const heading = document.getElementById("matchday-chapter-" + id);
  if (!heading) return;
  heading.focus({ preventScroll: true });
  heading.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
}

export default function MatchdayJournal({ brand, theme, home, results, rankings, squad, organizer, onRecord, onClubs, onCalendar, onHonours, totals }) {
  const journal = useRef(null);
  useEffect(() => {
    if (!matchMedia("(prefers-reduced-motion: no-preference)").matches) return;
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.dataset.arrived = "";
        observer.unobserve(entry.target);
      }
    }, { threshold: .1 });
    for (const chapter of journal.current.querySelectorAll(".bl-matchday-chapter")) observer.observe(chapter);
    return () => observer.disconnect();
  }, []);

  const sections = [<>{home}{results}</>,
    <div className="bl-journal-record">
      <p>{organizer ? "Set the fixture, assign teams, and log each player’s performance." : "Community organizers can record a match and update the result."}</p>
      {organizer && <button className="bl-journal-action" type="button" onClick={onRecord}>Record Result <BallersIcon name="right" /></button>}
    </div>,
    <><dl className="bl-journal-totals" aria-label="Community totals">
      {[["matches", "Games played"], ["goals", "Total goals"], ["players", "Total players"]].map(([key, label]) =>
        <div key={key}><dt>{label}</dt><dd>{Number.isFinite(totals?.[key]) ? totals[key].toLocaleString() : "—"}</dd></div>)}
    </dl>{rankings}</>, squad,
  ];
  return <div className="bl-matchday-journal" ref={journal}>
    <MatchdayHero brand={brand} theme={theme}>
      <div className="bl-matchday-destinations">
        {destinations.map(([icon, label], index) => <button onClick={[onClubs, onCalendar, onHonours][index]} type="button" key={label}>
          <BallersIcon name={icon} />{label}
        </button>)}
      </div>
    </MatchdayHero>
    <nav className="bl-matchday-chapters" aria-label="Matchday sections">
      {chapters.map(([id, name]) => <button type="button" key={id} onClick={() => showChapter(id)}>{name}</button>)}
    </nav>
    {chapters.map(([id, name], index) => <section className="bl-matchday-chapter" data-chapter={id} key={id}
      aria-labelledby={"matchday-chapter-" + id}>
      <h2 id={"matchday-chapter-" + id} tabIndex={-1}>{id === "rankings" ? "Rankings & season stats" : name}</h2>
      {sections[index]}
    </section>)}
  </div>;
}

export function RecordWorkspace({ editing, backLabel, onBack, children }) {
  const title = useRef(null);
  useLayoutEffect(() => { title.current.focus({ preventScroll: true }); }, []);
  return <section className="bl-record-workspace" aria-labelledby="record-page-title">
    <button className="secondary-button" type="button" onClick={onBack}><BallersIcon name="left" /> {backLabel}</button>
    <h1 ref={title} id="record-page-title" tabIndex={-1}>{editing ? "Edit match" : "Record match"}</h1>
    {children}
  </section>;
}
