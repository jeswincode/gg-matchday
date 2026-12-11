import useResource from "../../components/useResource";
import { formatDate } from "../../lib/date";

export default function MatchdayVotes({ linked, revision, onVote, onArchive }) {
  const votes = useResource(linked ? "/matches/pending-votes" : null, revision);
  return <div className="bl-feature-votes">
    {!linked ? <p>Link a player profile to see which matches you can vote on.</p> :
      votes.loading ? <p role="status">Checking for available votes…</p> :
      votes.error ? <p role="alert">{votes.error}</p> :
      votes.data?.length ? <ul>{votes.data.map(match => <li key={match._id}>
        <div><strong>{match.name}</strong><span>{formatDate(match.date)}</span></div>
        <button type="button" className="bl-journal-action" onClick={() => onVote(match._id)}>Open ballot</button>
      </li>)}</ul> : <p>You’re caught up. There are no Player of the Match votes waiting for you.</p>}
    <button type="button" className="secondary-button" onClick={onArchive}>Open match archive</button>
  </div>;
}
