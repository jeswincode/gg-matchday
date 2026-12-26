import { useEffect, useId, useRef, useState } from "react";
import { matchdayUrl } from "../../lib/matchdayRoutes";
import BallersIcon from "../ballers/BallersIcon";
import { clubSections, rankingsSections, squadSections } from "./groupedSections";

const hoverQuery = "(any-hover: hover) and (min-width: 691px)";
const account = { tab: "home", panel: "account" };
const sectionLinks = (tab, sections) => sections.map(({ key, label }) => [label, { tab, section: key }]);
const groups = [
  { name: "Discover", destination: { tab: "home" }, entries: [
    ["Matchday news", "#journal-matchday-news"],
    ["Recent matches", "#journal-recent-results"],
    ["Matchday moment", "#journal-matchday-moment"],
    ["About", "#journal-about"],
  ] },
  { name: "Matches", destination: { tab: "matches" }, entries: [
    ["Results", { tab: "matches" }], ["Fixtures", { tab: "matches", section: "fixtures" }],
    ["Calendar", { tab: "matches", section: "calendar" }], ["El Clásico", { tab: "matches", section: "clasico" }],
    ["POTM voting", { tab: "matches", section: "votes" }],
  ] },
  { name: "Rankings", destination: { tab: "rankings" }, entries: [
    ...sectionLinks("rankings", rankingsSections), ["Awards", { tab: "rankings", section: "awards" }],
  ] },
  { name: "Hall of Fame", destination: { tab: "rankings", section: "honours" } },
  { name: "Squad", destination: { tab: "players" }, entries: [["Starting XI", { tab: "players", section: "squad" }], ...sectionLinks("players", squadSections)] },
  { name: "Club", destination: { tab: "clubs" }, entries: sectionLinks("clubs", clubSections) },
  { name: "Career" },
];
const careerRoute = playerId => playerId ? { tab: "players", player: playerId } : account;

function FeatureLink({ label, target, className, current, onFollow, onPointerEnter }) {
  const href = matchdayUrl(typeof target === "string" ? { tab: "home", section: target.slice(1) } : target);
  href.hash = "";
  return <a className={className} aria-current={current ? "page" : undefined} href={href.href} onPointerEnter={onPointerEnter} onClick={event => {
    if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    event.preventDefault();
    onFollow(target);
  }}>{label}</a>;
}

export default function MatchdayFeatureNav({ route, playerId, onNavigate, onJump }) {
  const [open, setOpen] = useState(null);
  const menu = useRef(null);
  const leave = useRef(0);
  const triggers = useRef([]);
  const panelId = useId();
  const career = careerRoute(playerId);
  const active = !route ? null : route.panel === "account" || (playerId && route.player === playerId) ? "Career"
    : route.tab === "rankings" && route.section === "honours" ? "Hall of Fame"
    : groups.find(group => group.destination?.tab === route.tab)?.name;

  function show(index) {
    window.clearTimeout(leave.current);
    setOpen(index);
  }

  function close() {
    window.clearTimeout(leave.current);
    setOpen(null);
  }

  useEffect(() => {
    if (open == null) return;
    function outside(event) {
      if (!menu.current?.contains(event.target)) setOpen(null);
    }
    function hoverAway(event) {
      if (event.pointerType !== "mouse") return;
      window.clearTimeout(leave.current);
      if (!menu.current?.contains(event.target) && !menu.current?.contains(document.activeElement)) {
        leave.current = window.setTimeout(() => setOpen(null), 160);
      }
    }
    function scrolled() {
      if (!menu.current?.contains(document.activeElement)) setOpen(null);
    }
    function escape(event) {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (menu.current?.contains(document.activeElement)) triggers.current[open]?.focus();
      setOpen(null);
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("pointermove", hoverAway, { passive: true });
    document.addEventListener("keydown", escape);
    window.addEventListener("scroll", scrolled, { passive: true });
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("pointermove", hoverAway);
      document.removeEventListener("keydown", escape);
      window.removeEventListener("scroll", scrolled);
      window.clearTimeout(leave.current);
    };
  }, [open]);

  function follow(target) {
    close();
    if (typeof target === "string") onJump(target);
    else onNavigate(target);
  }

  return <>
    {open != null && <div className="bl-feature-shade" aria-hidden="true" />}
    <nav className="bl-feature-nav" ref={menu} aria-label="Matchday features"
      onBlur={event => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) close();
      }}>
      <div className="bl-feature-rail">
        {groups.map(({ name, entries, destination }, index) => <div className="bl-feature-group" key={name}>
          {entries ? <>
            <div className="bl-feature-heading" onPointerEnter={event => {
              if (event.pointerType === "mouse" && matchMedia(hoverQuery).matches) show(index);
            }} onKeyDown={event => {
              if (event.key !== "ArrowDown") return;
              event.preventDefault();
              show(index);
              requestAnimationFrame(() => menu.current?.querySelector(".bl-feature-item")?.focus());
            }}>
              <FeatureLink label={name} target={destination} current={name === active} className="bl-feature-trigger" onFollow={follow} />
              <button className="bl-feature-disclosure" ref={element => { triggers.current[index] = element; }}
                type="button" aria-label={name + " options"} aria-expanded={open === index}
                aria-controls={open === index ? panelId : undefined} onClick={event => {
                  if (open === index && (event.detail === 0 || event.nativeEvent.pointerType === "touch" || !matchMedia(hoverQuery).matches)) close();
                  else show(index);
                }}><BallersIcon name="down" /></button>
            </div>
            {open === index && <ul className="bl-feature-dropdown" id={panelId} aria-label={name + " links"}
              onKeyDown={event => {
                if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
                const items = [...event.currentTarget.querySelectorAll("a")];
                const current = items.indexOf(document.activeElement);
                const next = event.key === "Home" ? 0 : event.key === "End" ? items.length - 1
                  : (current + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
                event.preventDefault();
                items[next]?.focus();
              }}>
              {entries.map(([label, target]) => <li key={label}>
                <FeatureLink label={label} target={target} className="bl-feature-item" onFollow={destination => {
                  triggers.current[index]?.focus({ preventScroll: true });
                  follow(destination);
                }} />
              </li>)}
            </ul>}
          </> : <FeatureLink label={name} target={destination || career} current={name === active} className="bl-feature-trigger"
            onFollow={follow} onPointerEnter={close} />}
        </div>)}
      </div>
    </nav>
  </>;
}
