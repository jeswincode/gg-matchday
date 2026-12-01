import { PlayerButton } from "../../components/common";

export default function MatchTimeline({ match, onPlayer }) {
  const participants = new Map(match.participants.map(entry => [String(entry.player?._id ?? entry.player), entry]));
  const events = match.events.map((event, index) => ({
    ...event, index, participant: participants.get(String(event.player?._id ?? event.player)),
  })).sort((a, b) => (a.minute ?? Infinity) - (b.minute ?? Infinity) || a.index - b.index);
  const timed = events.filter(event => Number.isFinite(event.minute));
  const bins = Array.from({ length: 12 }, () => [0, 0]);
  const lastMinute = Math.max(90, ...timed.map(event => event.minute));
  for (const event of timed) {
    const side = event.participant?.team;
    if (!side) continue;
    const index = Math.min(11, Math.floor(event.minute / lastMinute * 12));
    bins[index][side === "A" ? 0 : 1]++;
  }
  return <section className="ballers-match-timeline" aria-label="Match timeline">
    <h3>Match timeline</h3>
    {timed.length > 0 && <>
      <div className="ballers-event-legend"><span>{match.teamA.label}</span><span>{match.teamB.label}</span></div>
      <div className="ballers-event-chart" aria-hidden="true">
        {bins.map(([a, b], index) => <div key={index}>
          <i style={{ "--events": Math.min(a, 6) }} /><i style={{ "--events": Math.min(b, 6) }} />
        </div>)}
      </div>
      <div className="ballers-event-axis"><span>0′</span><span>{lastMinute}′</span></div>
      <p className="muted">Recorded goals and assists by minute</p>
    </>}
    {events.length ? <ol>{events.map(event => <li key={event.index} data-side={event.participant?.team}>
      <span className="ballers-event-minute">{event.minute == null ? "—" : `${event.minute}′`}</span>
      <span>{event.type === "goal" ? "Goal" : "Assist"}</span>
      {event.participant?.player?.name && <PlayerButton player={event.participant.player} onPlayer={onPlayer} />}
    </li>)}</ol> : <p className="muted">No individual events were recorded for this match.</p>}
    {events.some(event => event.minute == null) && <p className="muted">Some events have no recorded minute.</p>}
  </section>;
}
