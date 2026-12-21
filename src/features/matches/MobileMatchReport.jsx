import { useLayoutEffect, useMemo, useState } from "react";
import { TeamBadge } from "../ballers/FixtureSchedule";
import Modal from "../../components/Modal";
import { rating } from "../../lib/format";
import BallersIcon from "../ballers/BallersIcon";
import RatingExplanation from "../ratings/RatingExplanation";
import { creditedScorers, matchPlayers, matchFormation } from "./matchPitch";
import "./mobile-match-report.css";

function jump(id, instant = false) {
  const target = document.getElementById(id);
  target?.focus({ preventScroll: true });
  target?.scrollIntoView({
    block: "start",
    behavior: instant || window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
  });
}

function GoalIcon() {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
    <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="1.6" />
    <path d="M12 7l5 3.6-2 5.7H9l-2-5.7zM8 2.8l4 2.8 4-2.8M2 11l3-3-1-2M22 11l-3-3 1-2M5 19l4-1-1 3M19 19l-4-1 1 3"/>
  </svg>;
}

function BootIcon() {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor">
    <g transform="rotate(-32 12 12)">
      <path d="M2 15c0-2 1.7-3 4-3.4L13 6c2 1.8 4.6 2.3 7 .4L22 14v2H2zM4 17h3v2H4zm5 0h3v2H9zm8 0h3v2h-3z" />
      <path d="m9 9 2 2m1-4 2 2" fill="none" stroke="var(--badge-bg)" strokeWidth="1.5" />
    </g>
  </svg>;
}

function eventLabel(count, event) {
  return count + " " + event + (count === 1 ? "" : "s");
}

function PitchPlayer({ player, onSelect }) {
  const goals = player.goals > 0 && eventLabel(player.goals, "goal");
  const assists = player.assists > 0 && eventLabel(player.assists, "assist");
  const label = [player.name, player.rating == null ? "unrated" : "rating " + rating(player.rating),
    goals, assists, "match stats"].filter(Boolean).join(", ");
  return <button type="button" onClick={() => onSelect(player.id)} aria-label={label}>
    <span className="bl-pitch-face">
      <Portrait player={player} />
      {assists && <span className="bl-pitch-event bl-pitch-assists" title={assists}>
        <BootIcon />{player.assists > 1 && player.assists}
      </span>}
      {goals && <span className="bl-pitch-event bl-pitch-goals" title={goals}>
        <GoalIcon />{player.goals > 1 && player.goals}
      </span>}
    </span>
    <RatingMark player={player} />
    <span className="bl-pitch-name">{player.name}</span>
  </button>;
}

function Portrait({ player }) {
  const initials = player.name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join("");
  return <span className="bl-cap" aria-hidden="true">
    {player.image ? <img src={player.image} alt="" loading="lazy" /> : initials.toUpperCase()}
  </span>;
}

function RatingMark({ player }) {
  const value = player.rating;
  const tone = value == null ? "none" : value >= 7 ? "high" : value >= 5 ? "mid" : "low";
  return <b className="bl-pitch-mark" data-tone={tone}>{rating(value)}</b>;
}

function MatchPlayerCard({ player, team, match, onClose, onPlayer, canDispute }) {
  const [explain, setExplain] = useState(false);
  const metrics = [["Goals", player.goals], ["Assists", player.assists], ["Own goals", player.ownGoals],
    ["Defensive rating", player.defensivePerformance == null ? "Not recorded" : rating(player.defensivePerformance)]];
  return <Modal title={<>{player.name}<small>{team.label}</small></>} className="bl-game-card" showBrand={false}
    headerLeading={<Portrait player={player} />} onClose={onClose}
    closeLabel="Close player stats" closeIcon={<BallersIcon name="close" />}>
    <div className="bl-game-stats">
      <div className="bl-game-result">
        <span>{match.teamA.label}</span><strong>{match.teamA.score} – {match.teamB.score}</strong><span>{match.teamB.label}</span>
        <small>Full time</small>
      </div>
      <h3>Match stats</h3>
      <div className="bl-game-player">
        <span>Player rating</span>
        {player.rating == null ? "Unrated" : <RatingMark player={player} />}
      </div>
      <dl>{metrics.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
      <button className="bl-stat-action" type="button" onClick={() => setExplain(!explain)} aria-expanded={explain}>
        {explain ? "Hide explanation" : "Explain rating"} <BallersIcon name={explain ? "up" : "down"} />
      </button>
      {explain && <RatingExplanation matchId={match._id} playerId={player.id} playerName={player.name} canDispute={canDispute} />}
      <button className="bl-stat-action bl-player-link" type="button" onClick={() => { onClose(); onPlayer(player.id); }}>
        <BallersIcon name="search" />
        <span>More about {player.name}</span>
      </button>
    </div>
  </Modal>;
}

function TeamHalf({ team, side, players, crest, onSelect }) {
  const { rows, name } = useMemo(() => matchFormation(players), [players]);
  // Both sides attack toward halfway. Home faces down, away faces up.
  const lines = side === "B" ? [...rows].reverse() : rows.map(row => [...row].reverse());
  return <div className="bl-pitch-half" data-side={side} role="group" aria-label={team.label}>
    <strong className="bl-pitch-label"><TeamBadge name={team.label} crest={crest} side={side === "A" ? 0 : 1} /><span>{team.label}</span>
      {name && <small aria-label={"Suggested formation " + name}>{name}</small>}
    </strong>
    {!lines.length && <p>No players recorded.</p>}
    {lines.map((row, i) => <div className="bl-pitch-row" key={i}>
      {row.map(player => <PitchPlayer key={player.id} player={player} onSelect={onSelect} />)}
    </div>)}
  </div>;
}

export default function MobileMatchReport({ match, clubs, roster, story, detail, hasBallot, onPlayer, currentPlayerId }) {
  const [selected, select] = useState(null);
  const players = useMemo(() => matchPlayers(match, roster), [match, roster]);
  const player = players.find(item => item.id === selected);
  const sides = useMemo(() => ["A", "B"].map((side, i) => ({
    crest: clubs?.[i]?.logoUrl || match["team" + side].logoUrl,
    side, team: match["team" + side], players: players.filter(p => p.team === side),
    scorers: creditedScorers(players, side),
  })), [players, match, clubs]);
  const complete = sides.every(({ team, scorers }) => team.score === scorers.reduce((n, s) => n + s.count, 0));
  const anyScorers = sides.some(s => s.scorers.length);
  const links = [["Match stats", "bl-report-recap"], ["Ratings", "bl-report-pitch"]];
  if (hasBallot) links.push(["POTM", "bl-result-ballot"]);

  useLayoutEffect(() => {
    const id = { recap: "bl-report-recap", stats: "bl-report-pitch", lineups: "bl-report-pitch" }[detail];
    if (!id) return;
    const frame = requestAnimationFrame(() => jump(id, true));
    return () => cancelAnimationFrame(frame);
  }, [detail, match._id]);

  return <>
    <section className="bl-report-block" aria-labelledby="bl-report-scorers">
      <h2 id="bl-report-scorers" className={anyScorers && complete ? "bl-sr-only" : undefined}>{anyScorers && !complete ? "Recorded scorers" : "Scorers"}</h2>
      {anyScorers ? <div className="bl-goal-list">
        <GoalIcon />
        {sides.map(({ side, team, scorers }) => <div key={side}>
          <h3 className="bl-sr-only">{team.label}</h3>
          {scorers.length ? scorers.map(({ player, count, own }) =>
            <button type="button" key={player.id} onClick={() => select(player.id)}
              aria-label={player.name + (own ? " (OG " : " (") + count + ")"}>
              {player.name} <span>{own ? "(OG" + (count > 1 ? " ×" + count : "") + ")"
                : player.minutes.length === count ? player.minutes.map(n => n + "′").join(", ") : "×" + count}</span>
            </button>) : team.score ? <p>No scorers recorded</p> : null}
        </div>)}
      </div> : <p>{complete ? "No goals recorded" : "Scorers not recorded"}</p>}
    </section>
    <nav className="bl-report-jumps" aria-label="Match sections" data-no-tab-swipe>
      {links.map(([label, id]) => <button type="button" key={id} onClick={() => jump(id)}>
        {label} <BallersIcon name="down" />
      </button>)}
    </nav>
    <section className="bl-report-block" id="bl-report-recap" tabIndex={-1} aria-labelledby="bl-recap-title">
      <h2 id="bl-recap-title">Match recap</h2>
      {story && <div className="bl-recap-story"><h3>{story.headline}</h3><p>{story.summary}</p></div>}
      {["Goals", "Assists"].map(label => {
        const [a, b] = sides.map(({ team, players }) => label === "Goals" ? team.score : players.reduce((n, p) => n + p.assists, 0));
        return <div className="bl-recap-stat" key={label}>
          <strong>{a}</strong><span>{label}</span><strong>{b}</strong>
          <div aria-hidden="true" style={{ "--home-share": (a + b ? a / (a + b) * 100 : 0) + "%" }} data-empty={!(a + b) || undefined} />
        </div>;
      })}
    </section>
    <section className="bl-report-block" id="bl-report-pitch" tabIndex={-1} aria-label="Recorded lineups">
      <h2>Match ratings</h2>
      <p>Tap a player for match stats. Layout based on player positions.</p>
      <div className="bl-game-pitch">
        {sides.map(s => <TeamHalf key={s.side} {...s} onSelect={select} />)}
      </div>
    </section>
    {player && <MatchPlayerCard key={player.id} player={player} team={match["team" + player.team]} match={match}
      onClose={() => select(null)} onPlayer={onPlayer} canDispute={Boolean(currentPlayerId) && String(currentPlayerId) === player.id} />}
  </>;
}
