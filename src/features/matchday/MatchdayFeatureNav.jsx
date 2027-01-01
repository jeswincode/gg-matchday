import { requestEarth } from "../earth/entrance";
import { useEffect, useId, useRef, useState } from "react";
import { matchdayUrl } from "../../lib/matchdayRoutes";
import BallersIcon from "../ballers/BallersIcon";
import Modal from "../../components/Modal";
import useCommunityWorldRelease from "../home/useCommunityWorldRelease";
import { clubSections, rankingsSections, squadSections } from "./groupedSections";

const hoverQuery = "(any-hover: hover) and (min-width: 691px)";
const account = { tab: "home", panel: "account" };
const sectionLinks = (tab, sections) => sections.map(({ key, label }) => [label, { tab, section: key }]);
const baseGroups = [
  { name: "Discover", destination: { tab: "home" }, entries: [
    ["Matchday news", "#journal-matchday-news"],
    ["Recent matches", "#journal-recent-results"],
    ["Matchday moment", "#journal-matchday-moment"],
    ["About", "#journal-about"],
  ] },
  { name: "Matchday", destination: { tab: "matches", section: "results" }, entries: [
    ["Results", { tab: "matches", section: "results" }], ["Fixtures", { tab: "matches", section: "fixtures" }],
    ["Calendar", { tab: "matches", section: "calendar" }], ["El Clásico", { tab: "matches", section: "clasico" }],
    ["POTM voting", { tab: "matches", section: "votes" }],
  ] },
  { name: "Rankings", destination: { tab: "rankings" }, entries: [
    ...sectionLinks("rankings", rankingsSections),
  ] },
  { name: "Hall of Fame", destination: { tab: "rankings", section: "honours" } },
  { name: "Squad", destination: { tab: "players" }, entries: sectionLinks("players", squadSections) },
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

export default function MatchdayFeatureNav({ route, playerId, signedIn, canWrapped, theme, onNavigate, onJump }) {
  const [open, setOpen] = useState(null);
  const menu = useRef(null);
  const leave = useRef(0);
  const triggers = useRef([]);
  const panelId = useId();
  const career = careerRoute(playerId);
  const worldRevealed = useCommunityWorldRelease(Boolean(signedIn));
  const [worldOpen, setWorldOpen] = useState(false);
  const groups = baseGroups.flatMap(group => {
    if (group.name !== "Career") return [group];
    const careerGroup = signedIn ? { ...group, destination: career, entries: [
      ["My player profile", career],
      ...(canWrapped ? [["My Wrapped", { tab: "home", panel: "wrapped-archive" }]] : []),
      ["Account", account], ["Settings", { tab: "home", panel: "settings" }],
    ] } : group;
    return [...(signedIn && worldRevealed ? [{ name: "World", world: true }] : []), careerGroup];
  });
  const active = !route ? null : ["account", "settings", "wrapped-archive"].includes(route.panel) || (playerId && route.player === playerId) ? "Career"
    : route.tab === "rankings" && route.section === "honours" ? "Hall of Fame"
    : route.tab === "matches" ? "Matchday"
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
        {groups.map(({ name, entries, destination, world }, index) => <div className="bl-feature-group" key={name}>
          {world ? <button type="button" className="bl-feature-trigger bl-desktop-world-trigger" aria-haspopup="dialog"
            aria-expanded={worldOpen} onPointerEnter={close} onClick={() => { close(); requestEarth(()=>setWorldOpen(true)); }}>World</button> : entries ? <>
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
    {signedIn && worldRevealed && worldOpen && <Modal title="Community World" showBrand={false} className="bl-desktop-world-preview" onClose={() => setWorldOpen(false)}>
      <div className="bl-desktop-world-coming">
        <img src={"/floodlights/arcade-world-" + (theme === "gold" ? "gold" : "dark") + ".webp"} alt="" />
        <div><p className="eyebrow">Community World</p><h2>Coming soon</h2><p>The Community World is still being built.</p></div>
      </div>
    </Modal>}
  </>;
}
