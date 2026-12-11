import { useEffect, useId, useRef, useState } from "react";
import { matchdayUrl } from "../../lib/matchdayRoutes";
import BallersIcon from "../ballers/BallersIcon";

const hoverQuery = "(any-hover: hover) and (min-width: 691px)";
const account = { tab: "home", panel: "account" };
const groups = [
  { name: "Discover", entries: [
    ["Matchday news", "#journal-matchday-news"],
    ["Recent matches", "#journal-recent-results"],
    ["Matchday moment", "#journal-matchday-moment"],
    ["About", "#journal-about"],
  ] },
  { name: "Rankings", entries: [
    ["Top player", { tab: "rankings" }],
    ["Best offensive", { tab: "rankings", section: "offensive" }],
    ["Best defensive", { tab: "rankings", section: "defensive" }],
    ["POTM voting", { tab: "matches", section: "votes" }],
  ] },
  { name: "Hall of Fame", destination: { tab: "rankings", section: "honours" } },
  { name: "Squad", entries: [
    ["Players archive", { tab: "players" }],
    ["Player ratings", { tab: "players", section: "ratings" }],
    ["Compare players", { tab: "players", action: "compare" }],
  ] },
  { name: "Club", entries: [
    ["My Club", { tab: "clubs", section: "myClub" }, true],
    ["Earnings", { tab: "clubs", section: "playerDesk" }, true],
    ["Betting", { tab: "clubs", section: "betting" }, true],
    ["Club matches", { tab: "clubs", section: "bookings" }],
    ["Overview", { tab: "clubs" }],
  ] },
  { name: "Career" },
];

export default function MatchdayFeatureNav({ playerId, onNavigate, onJump }) {
  const [open, setOpen] = useState(null);
  const menu = useRef(null);
  const leave = useRef(0);
  const triggers = useRef([]);
  const panelId = useId();
  const career = playerId ? { tab: "players", player: playerId } : account;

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
      if (menu.current?.getBoundingClientRect().bottom <= 0) setOpen(null);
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

  function link(label, destination, className, trigger) {
    const onPage = typeof destination === "string";
    const href = onPage ? matchdayUrl({ tab: "home", section: destination.slice(1) }) : matchdayUrl(destination);
    href.hash = "";
    return <a className={className} href={href.href}
      onPointerEnter={trigger == null ? close : undefined}
      onClick={event => {
        if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
        event.preventDefault();
        triggers.current[trigger]?.focus({ preventScroll: true });
        close();
        if (onPage) onJump(destination);
        else onNavigate(destination);
      }}>{label}</a>;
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
            <button className="bl-feature-trigger" ref={element => { triggers.current[index] = element; }}
              type="button" aria-expanded={open === index} aria-controls={open === index ? panelId : undefined}
              onPointerEnter={event => {
                if (event.pointerType === "mouse" && matchMedia(hoverQuery).matches) show(index);
              }}
              onClick={event => {
                if (open === index && (event.detail === 0 || event.nativeEvent.pointerType === "touch" || !matchMedia(hoverQuery).matches)) close();
                else show(index);
              }}
              onKeyDown={event => {
                if (event.key === "ArrowDown") {
                  event.preventDefault();
                  show(index);
                  requestAnimationFrame(() => menu.current?.querySelector(".bl-feature-item")?.focus());
                }
              }}>{name}<BallersIcon name="down" /></button>
            {open === index && <ul className="bl-feature-dropdown" id={panelId} aria-label={name + " links"}>
              {entries.map(([label, target, needsPlayer]) =>
                <li key={label}>{link(label, needsPlayer && !playerId ? account : target, "bl-feature-item", index)}</li>)}
            </ul>}
          </> : link(name, destination || career, "bl-feature-trigger")}
        </div>)}
      </div>
    </nav>
  </>;
}
