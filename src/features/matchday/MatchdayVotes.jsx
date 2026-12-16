import useResource from "../../components/useResource";
import { formatDate } from "../../lib/date";
import BallersIcon from "../ballers/BallersIcon";

export default function MatchdayVotes({ linked, revision, onVote, onArchive, polished, checkingAccount }) {
  const votes = useResource(linked ? "/matches/pending-votes" : null, revision);
  if (polished) return <div className="bl-ranking-votes">
    {checkingAccount || votes.loading ? <p role="status">Checking for available votes…</p>
      : !linked ? <div className="bl-ranking-empty">
        <strong>Not eligible for match reminders</strong>
        <p>Link a player profile to see your pending match votes.</p>
      </div>
      : votes.error ? <p role="alert">{votes.error}</p>
      : votes.data?.length ? <ul className="bl-ranking-feature-list" aria-label="Open ballots">
        {votes.data.map(match => <li key={match._id}>
          <button type="button" className="bl-ranking-feature-row bl-vote-match-row" id={`bl-vote-match-${match._id}`}
            aria-label={`Open ballot for ${match.name}`} data-mobile-ranking-return data-no-tab-swipe
            onClick={event => {
              event.currentTarget.focus({ preventScroll: true });
              onVote(match._id);
            }}>
            <span><strong>{match.name}</strong><small>{match.date && formatDate(match.date)}{match.date ? " · " : ""}Open</small></span>
            <BallersIcon name="right" />
          </button>
        </li>)}
      </ul> : <p className="bl-ranking-empty">No pending Player of the Match votes.</p>}
    <button type="button" className="bl-ranking-text-action" onClick={onArchive} data-no-tab-swipe>Open match archive <BallersIcon name="right" /></button>
  </div>;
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
