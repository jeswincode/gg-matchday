import { useMemo, useState } from "react";
import { rating } from "../../lib/format";
import { matchFormation, matchPlayers } from "./matchPitch";
import BallersAvatar from "../ballers/BallersAvatar";

const playerId = value => String(value?._id || value || "");

export default function ReportOverview({ match, roster, voting, onPlayer, onLineups }) {
  const [side, setSide] = useState("A");
  const players = useMemo(() => matchPlayers(match, roster || []), [match, roster]);
  const { rows } = useMemo(() => matchFormation(players.filter(player => player.team === side)), [players, side]);
  const events = match.events.filter(event => event.type === "goal" || event.type === "assist");
  const winner = voting?.closed && players.find(player => player.id === playerId(voting.winner));

  return <div className="bl-report-overview">
    <section>
      <h3>Match events ({events.length})</h3>
      {events.length ? <ol>{events.map((event, index) => {
        const player = players.find(item => item.id === playerId(event.player));
        return <li key={event._id || index}>
          <span>{Number.isFinite(event.minute) ? event.minute + "′" : "—"}</span>
          {player ? <button type="button" onClick={() => onPlayer(player.id)}>{player.name} ({player.team})</button>
            : <span>{event.player?.name || "Player unavailable"}</span>}
          <small>{event.type === "goal" ? "Goal" : "Assist"} {player?.rating != null && <b>{rating(player.rating)}</b>}</small>
        </li>;
      })}</ol> : <p>No goals or assists recorded.</p>}
    </section>
    <section>
      <header><h3>Lineup ({match["team" + side].label})</h3><button type="button" onClick={onLineups}>View lineups →</button></header>
      <div className="bl-report-board" aria-label="Illustrative shape using recorded participants" role="group">
        {[...rows].reverse().map((line, index) => <div key={index}>{line.map(player =>
          <button type="button" key={player.id} title={player.name} onClick={() => onPlayer(player.id)}>
            <span>{player.name}</span>{player.rating != null && <small>{rating(player.rating)}</small>}
          </button>)}</div>)}
        {!rows.length && <p>No players recorded.</p>}
      </div>
      <div className="bl-report-sides">{["A", "B"].map(key =>
        <button type="button" key={key} aria-pressed={side === key} onClick={() => setSide(key)}>{match["team" + key].label}</button>)}</div>
    </section>
    {voting && <section className="bl-report-winner">
      <h3>Player of the Match</h3>
      {winner ? <button type="button" onClick={() => onPlayer(winner.id)}>
        <span className="bl-winner-stage">{winner.image && <BallersAvatar player={{ name: winner.name, profileImage: winner.image }} />}</span>
        <strong>{winner.name}</strong>
        {winner.rating != null && <span>★ {rating(winner.rating)}</span>}
        <small>{winner.goals} goals</small><small>{winner.assists} assists</small>
        <span className="bl-open-winner">View player →</span>
      </button> : <p>{voting.closed ? "No winner recorded" : "Voting open"}</p>}
    </section>}
  </div>;
}
