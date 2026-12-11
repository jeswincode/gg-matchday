import { useEffect, useId, useRef, useState } from "react";
import { matchdayUrl } from "../../lib/matchdayRoutes";
import BallersIcon from "../ballers/BallersIcon";

const groups = [
  {
    name: "Matchday", icon: "calendar", entries: [
      ["Recent matches", "Jump to the latest results and match cards on this page.", "#journal-recent-results"],
      ["Matchday moment", "See the result and performance featured on Matchday Home.", "#journal-matchday-moment"],
      ["Matchday news", "Read reports from your community’s football desk.", "#journal-matchday-news"],
      ["Match archive", "Open match cards, lineups, scorers and recorded performances.", { tab: "matches" }],
      ["Calendar", "Browse fixtures and results by date.", { tab: "matches", section: "calendar" }],
      ["POTM voting", "See the matches with a Player of the Match vote available to you.", { tab: "matches", section: "votes" }],
      ["Record result", "Walk through match details, players and the final score.", { tab: "matches", action: "record" }, "organizer"],
    ],
  },
  {
    name: "Rankings", icon: "trophy", entries: [
      ["Leaderboard", "See overall standings by season, position and rating.", { tab: "rankings" }],
      ["Best offensive", "See the leading attacking players and their contributions.", { tab: "rankings", section: "offensive" }],
      ["Best defensive", "See leaders in defending, clean sheets and defensive ratings.", { tab: "rankings", section: "defensive" }],
      ["Hall of Fame", "Explore all-time community records and historic seasons.", { tab: "rankings", section: "honours" }],
      ["Awards", "See monthly winners, season awards and past honours.", { tab: "rankings", section: "awards" }],
    ],
  },
  {
    name: "Players", icon: "players", entries: [
      ["Squad", "Explore the community’s starting XI and positional lineup.", { tab: "players", section: "squad" }],
      ["Player directory", "Find a player and open their Matchday profile.", { tab: "players" }],
      ["Player ratings", "Browse community players with their recorded Matchday ratings.", { tab: "players", section: "ratings" }],
      ["Compare players", "Compare two or three players’ records and head-to-head history.", { tab: "players", action: "compare" }],
      ["Player earnings", "See your Club career, credit balance and earnings history.", { tab: "clubs", section: "playerDesk" }, "linked"],
    ],
  },
  {
    name: "Clubs", icon: "clubs", entries: [
      ["Club Hub", "Find the community’s official Clubs, fixtures and formation information.", { tab: "clubs" }],
      ["My Club", "Manage your squad, contracts, invitations and fixtures.", { tab: "clubs", section: "myClub" }, "linked"],
      ["Club profiles", "Find an official Club and open its profile from the directory.", { tab: "clubs", section: "directory" }],
      ["Betting & predictions", "View eligible fixtures and make predictions with in-game credits.", { tab: "clubs", section: "betting" }, "linked"],
      ["Bet history", "Review settled predictions and in-game credit payouts.", { tab: "clubs", section: "betHistory" }, "linked"],
    ],
  },
];

export default function MatchdayFeatureNav({ organizer, linked, onNavigate, onJump }) {
  const [open, setOpen] = useState(null);
  const [selected, setSelected] = useState(0);
  const menu = useRef(null);
  const leave = useRef(0);
  const triggers = useRef([]);
  const panelId = useId();
  const group = open == null ? null : groups[open];
  const entries = group?.entries.filter(([, , , access]) => access === "organizer" ? organizer : access === "linked" ? linked : true);
  const preview = entries?.[selected] || entries?.[0];

  function show(index) {
    window.clearTimeout(leave.current);
    if (index !== open) {
      setOpen(index);
      setSelected(0);
    }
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

  return <>
    {group && <div className="bl-feature-shade" aria-hidden="true" />}
    <nav className="bl-feature-nav" ref={menu} aria-label="Matchday features"
      onBlur={event => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) close();
      }}>
      <div className="bl-feature-rail">
        {groups.map(({ name }, index) => <button key={name} ref={element => { triggers.current[index] = element; }}
          type="button" aria-expanded={open === index} aria-controls={open === index ? panelId : undefined}
          onPointerEnter={event => {
            if (event.pointerType === "mouse" && matchMedia("(any-hover: hover)").matches) show(index);
          }}
          onClick={event => {
            if (open === index && (event.detail === 0 || !matchMedia("(hover: hover) and (pointer: fine)").matches)) close();
            else show(index);
          }}
          onKeyDown={event => {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              show(index);
              requestAnimationFrame(() => menu.current?.querySelector(".bl-feature-item")?.focus());
            }
          }}>{name}<BallersIcon name="down" /></button>)}
      </div>
      {group && <div className="bl-feature-dropdown" id={panelId} aria-label={group.name + " links"} style={{ "--bl-feature-slot": open }}>
        <ul className="bl-feature-list">
          {entries.map(([label, description, destination], index) => {
            const onPage = typeof destination === "string";
            const href = onPage ? matchdayUrl({ tab: "home", section: destination.slice(1) }) : matchdayUrl(destination);
            href.hash = "";
            return <li key={label}><a className="bl-feature-item" href={href.href} title={description}
              data-previewed={preview?.[0] === label || undefined} onFocus={() => setSelected(index)}
              onPointerEnter={() => setSelected(index)}
              onClick={event => {
                if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
                event.preventDefault();
                triggers.current[open]?.focus({ preventScroll: true });
                close();
                if (onPage) onJump(destination);
                else onNavigate(destination);
              }}><span>{label}</span><BallersIcon name={onPage ? "down" : "right"} /></a></li>;
          })}
        </ul>
        <div className="bl-feature-preview">
          <BallersIcon name={group.icon} />
          <strong>{preview?.[0]}</strong>
          <p>{preview?.[1]}</p>
        </div>
      </div>}
    </nav>
  </>;
}
