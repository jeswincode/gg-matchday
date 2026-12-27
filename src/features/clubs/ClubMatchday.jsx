import { FixtureTeams } from "./ClubFixtures";
import { fixtureDateLabel } from "./clubPresentation";
import BallersAvatar from "../ballers/BallersAvatar";

export default function ClubMatchday({ club, players, attributes, fixtures, next, clubs, onPlayer, onFixture, onMatch, onResults, onBookings }) {
  const results = [...fixtures].sort((a, b) => new Date(b.scheduledAt || b.fixtureDate) - new Date(a.scheduledAt || a.fixtureDate)).slice(0, 3);
  return <section className="bl-club-matchday" aria-label="Club matchday">
    <header><h3>Squad overview</h3>
      <button type="button" onClick={event => {
        const field = event.currentTarget.closest(".clubs-my-club-panel").querySelector(".clubs-squad-panel");
        field.focus({ preventScroll: true });
        field.scrollIntoView({ block: "start" });
      }}>View squad →</button>
    </header>
    <table>
      <thead><tr><th>Player</th><th>Pos</th><th>OVR</th></tr></thead>
      <tbody>{club.memberIds?.map(id => {
        const player = players.find(item => String(item._id) === String(id));
        return <tr key={id}>
          <td><button type="button" onClick={() => onPlayer(String(id))} aria-haspopup="dialog">
            {player && <BallersAvatar player={player} lazy />}{player?.name || "Club player"}
          </button></td>
          <td><span>{player?.position || "—"}</span></td><td>{attributes[String(id)]?.ovr ?? "—"}</td>
        </tr>;
      })}</tbody>
    </table>
    {!club.memberIds?.length && <p>No squad members yet.</p>}
    <header><h3>Next fixture</h3><button type="button" onClick={onBookings}>Club matches →</button></header>
    {next ? <button type="button" className="bl-club-next" onClick={() => onFixture(next._id)}>
      <FixtureTeams fixture={next} clubs={clubs} /><time>{fixtureDateLabel(next)}</time>
    </button> : <p>No confirmed fixtures yet.</p>}
    <header><h3>Recent results</h3><button type="button" onClick={() => onResults(club._id)}>Match archive →</button></header>
    {results.length ? results.map(match =>
      <button type="button" className="bl-club-final" key={match._id}
        onClick={() => match.mainMatchId ? onMatch(match.mainMatchId) : onBookings()}>
        <time>{fixtureDateLabel(match)}</time><FixtureTeams fixture={match} clubs={clubs} />
      </button>) : <p>No completed club matches yet.</p>}
  </section>;
}
