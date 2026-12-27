import { useId, useMemo, useRef, useState } from "react";
import { formations, lineupPositions, selectSquad } from "../lib/formations";
import { rating } from "../lib/format";
import { pitchNote } from "../features/companion/companionGuide";
import BallersAvatar from "../features/ballers/BallersAvatar";
import "./starting-xi.css";

const quickFormations = ["4-3-3", "4-4-2", "4-2-3-1"];

function LineupPlayer({ player, position, playerRating, onPlayer }) {
  if (!player) return <span className="gg-lineup-empty" aria-label={`${position}, open position`}>
    <span className="gg-lineup-position">{position}</span><span className="gg-lineup-vacancy">Open</span>
  </span>;

  return <button type="button" className="gg-lineup-player" onClick={() => onPlayer(player._id)}
    aria-label={`${player.name}, ${position || "position not set"}${playerRating == null ? "" : `, GG rating ${rating(playerRating)}`}`}>
    {player.profileImage ? <img src={player.profileImage} alt="" loading="lazy" /> :
      <span className="gg-lineup-avatar" aria-hidden="true">{player.name?.charAt(0)}</span>}
    <strong>{player.name}</strong>
    <span className="gg-lineup-position">{position || "—"}</span>
    <span className="gg-lineup-rating">{rating(playerRating)}</span>
  </button>;
}

function PitchMarker({ player, position, onPlayer }) {
  if (!player) return <span className="ballers-pitch-open gg-lineup-empty" aria-label={`${position}, open position`}>
    <span className="gg-lineup-position" aria-hidden="true">+</span>
  </span>;
  return <button type="button" aria-label={`${player.name}, ${position}`} onClick={() => onPlayer(player._id)}>
    <BallersAvatar player={player} lazy />
  </button>;
}

export default function Squad({ embedded, players, statistics = [], onPlayer, mobile, ownPlayer, ownBallersId, polished, desktopBoard = false }) {
  const [formation, setFormation] = useState("4-3-3");
  const [view, setView] = useState("pitch");
  const formationId = useId();
  const benchRef = useRef(null);
  const { starting, bench, slots } = useMemo(() => selectSquad(mobile
    ? players.map(player => ({ ...player, preferredPositions: lineupPositions(player) })) : players,
  statistics, formation), [mobile, players, statistics, formation]);
  const ownRepresentative = players.find(player => ownPlayer && String(player._id) === String(ownPlayer));
  const representative = ownRepresentative || starting[0]?.player;
  const mobileChapter = mobile && polished && embedded;
  const bySlot = new Map(starting.map(({ slot, player }) => [slot, player]));
  const statsById = new Map(statistics.map(row => [String(row.playerId), row]));
  const topGoals = Math.max(0, ...statistics.map(row => row.goals || 0));

  const lineup = slots.map((slot, index) => {
    const player = bySlot.get(index);
    const key = player ? `player-${player._id}` : `open-${index}`;
    const stats = statsById.get(String(player?._id));
    if (mobile && view === "pitch") return <div key={key} className="ballers-pitch-marker"
      data-companion-pitch-slot data-companion-player={player?._id} data-companion-note={player && pitchNote(player, stats, topGoals, slot.position)}
      style={{ "--spot-x": `${slot.x}%`, "--spot-y": `${6 + slot.y * .86}%` }}>
      <PitchMarker player={player} position={slot.position} onPlayer={onPlayer} />
    </div>;
    // The desktop stage uses its own fixed artwork coordinates. The mobile
    // pitch continues to use the original formation percentages.
    const depth = .04 + .9 * slot.y / 100;
    const deskStage = desktopBoard ? {
      "--desk-board-x": ((330 + 115 * depth + (550 + 50 * depth) * slot.x / 100) / 1140 * 100) + "%",
      "--desk-board-y": ((280 + 520 * depth - 203) / 790 * 100) + "%",
      "--desk-marker-width": Math.min(15.5, ((550 + 50 * depth) / 1140 * 100 / (slots.filter(other => other.y === slot.y).length + 1)) * .88) + "cqw",
    } : {};
    const card = <LineupPlayer player={player} position={slot.position} playerRating={stats?.ggRating} onPlayer={onPlayer} />;
    return view === "pitch" ? <div key={key} className="gg-pitch-spot"
      data-companion-pitch-slot data-companion-player={player?._id} data-companion-note={player && pitchNote(player, stats, topGoals, slot.position)}
      style={{ "--spot-x": `${slot.x}%`, "--spot-y": `${7 + slot.y * .86}%`,
        "--board-x": (slot.x * 0.99 + slot.y * .21 - 11) + "%", ...deskStage }}>{card}</div> : <li key={key}>{card}</li>;
  });

  return <section className="gg-squad" data-desktop-board={desktopBoard || undefined} aria-label={embedded ? "Squad formation" : "Starting XI"} data-no-tab-swipe={polished ? "" : undefined}>
    {mobileChapter && <p className="bl-squad-filled-count">{starting.length}/{slots.length} positions filled</p>}
    {mobile && representative && <button type="button" className="ballers-lineup-person" onClick={() => onPlayer(representative._id)}>
      <BallersAvatar player={representative} />
      <span><strong>{representative.name}</strong>{mobileChapter
        ? <small>{ownRepresentative && ownBallersId ? "@" + ownBallersId : "Ballers ID unavailable"}</small>
        : <small>{starting.length}/{slots.length} positions filled</small>}</span>
    </button>}
    <div className="gg-lineup-heading">
      {!embedded && <h2>Starting XI</h2>}
      <div className="gg-glass-tabs gg-lineup-view" role="group" aria-label="Lineup view">
        <button type="button" aria-pressed={view === "pitch"} onClick={() => setView("pitch")}>Pitch</button>
        <button type="button" aria-pressed={view === "list"} onClick={() => setView("list")}>List</button>
      </div>
    </div>

    <div className="gg-lineup-controls">
      <div className="gg-lineup-presets" role="group" aria-label="Common formations">
        {quickFormations.map(preset => <button type="button" key={preset} aria-pressed={formation === preset}
          onClick={() => setFormation(preset)}>{preset}</button>)}
      </div>
      <div className="gg-lineup-select">
        <label htmlFor={formationId}>Formation</label>
        <select id={formationId} value={formation} onChange={event => setFormation(event.target.value)}>
          {Object.keys(formations).map(option => <option key={option}>{option}</option>)}
        </select>
      </div>
    </div>

    {(!mobile || !representative) && starting.length < slots.length && <p className="gg-lineup-availability muted">
      {!mobileChapter && `${starting.length} of ${slots.length} positions filled. `}Open spots need players with approved positions.
    </p>}
    <div className="gg-lineup-content">
      {view === "pitch" ? <div className={mobile ? "ballers-pitch" : "gg-pitch"} data-companion-pitch={formation} role="group" aria-label={`${formation} football formation`}>
        <div className={mobile ? "ballers-pitch-lines" : "gg-pitch-lines"} aria-hidden="true"><span /><span /><span /></div>
        {lineup}
        {desktopBoard && <aside className="bl-desktop-bench-preview" aria-label="Substitute preview">
          <strong>Bench <span>{bench.length}</span></strong>
          {bench.slice(0, 5).map(player => <button type="button" key={player._id} onClick={() => onPlayer(player._id)}><BallersAvatar player={player} /> <span>{player.name}</span></button>)}
          <button type="button" className="bl-desktop-bench-all" onClick={() => { benchRef.current?.focus({ preventScroll: true }); benchRef.current?.scrollIntoView({ block: "start" }); }}>View bench ↓</button>
        </aside>}
      </div> : <ul className="gg-lineup-list" aria-label={`${formation} player lineup`}>{lineup}</ul>}
      {mobile && <details className="ballers-lineup-help">
        <summary>ⓘ How it works</summary>
        <p>The pitch uses saved player positions. Choose a formation to see who fits each spot, or tap a player to open their profile.</p>
      </details>}
      <aside className="gg-lineup-bench" aria-label="Bench" ref={desktopBoard ? benchRef : undefined} tabIndex={desktopBoard ? -1 : undefined}>
        <h3>Bench <small>{bench.length}</small></h3>
        {bench.length ? <ul className="gg-bench" aria-label="Substitute seats" role="list">
          {bench.map(player => <li key={player._id} className="gg-bench-seat">
            <LineupPlayer player={player} position={player.preferredPositions?.[0] || player.position}
              playerRating={statsById.get(String(player._id))?.ggRating} onPlayer={onPlayer} />
          </li>)}
        </ul> : <p className="muted gg-bench-empty">No players on the bench.</p>}
      </aside>
    </div>
  </section>;
}
