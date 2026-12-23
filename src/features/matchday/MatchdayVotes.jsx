import { useState } from "react";
import useResource from "../../components/useResource";
import { formatDate } from "../../lib/date";
import { date } from "../../lib/format";
import BallersIcon from "../ballers/BallersIcon";

function OpenBallots({ matches, onVote }) {
  return <ul className="bl-ranking-feature-list" aria-label="Open ballots">
    {matches.map(match => {
      const score = match.teamA && match.teamB &&
        `${match.teamA.label} ${match.teamA.score}–${match.teamB.score} ${match.teamB.label}`;
      const detail = [match.date && date(match.date), score || "Open"].filter(Boolean).join(" · ");
      return <li key={match._id}>
        <button type="button" className="bl-ranking-feature-row bl-vote-match-row" id={`bl-vote-match-${match._id}`}
          aria-label={`Open ballot for ${match.name}, ${detail}`} data-mobile-ranking-return data-no-tab-swipe
          onClick={event => {
            event.currentTarget.focus({ preventScroll: true });
            onVote(match._id);
          }}>
          <span><strong>{match.name}</strong><small>{detail}</small></span>
          <BallersIcon name="right" />
        </button>
      </li>;
    })}
  </ul>;
}

export function CommunityVotes({ onVote, revision, saved }) {
  const [page, setPage] = useState(1);
  const [retry, setRetry] = useState(0);
  const { data, loading, error } = useResource(`/matches/pending-votes?scope=community&page=${page}`, `${revision}:${retry}`);
  if (loading) return <p role="status">Checking for available votes…</p>;
  if (error || !data?.matches) return <>
    <p role="alert">{error || "Could not load open match votes."}</p>
    <button type="button" className="bl-matches-text-control" onClick={() => setRetry(n => n + 1)}>Retry voting list</button>
  </>;
  const pending = data.matches.filter(match => !saved?.has(match._id));
  return <>
    {pending.length ? <OpenBallots matches={pending} onVote={onVote} />
      : <p role="status">{page === 1 ? "No pending Player of the Match votes." : "No more pending votes on this page."}</p>}
    {page > 1 && <button type="button" className="bl-matches-text-control" onClick={() => setPage(page - 1)}>Newer matches</button>}
    {data.hasMore && <button type="button" className="bl-matches-text-control" onClick={() => setPage(page + 1)}>Older matches</button>}
  </>;
}

export function MatchVoteDropdown(props) {
  const [open, setOpen] = useState(false);
  return <details className="bl-match-votes" data-no-tab-swipe onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>POTM voting</summary>
    {open && <CommunityVotes {...props} />}
  </details>;
}

export default function MatchdayVotes({ linked, revision, onVote, onArchive, polished, checkingAccount }) {
  const votes = useResource(linked ? "/matches/pending-votes" : null, revision);
  if (polished) return <div className="bl-ranking-votes">
    {checkingAccount || votes.loading ? <p role="status">Checking for available votes…</p>
      : !linked ? <div className="bl-ranking-empty">
        <strong>Not eligible for match reminders</strong>
        <p>Link a player profile to see your pending match votes.</p>
      </div>
      : votes.error ? <p role="alert">{votes.error}</p>
      : votes.data?.length ? <OpenBallots matches={votes.data} onVote={onVote} />
      : <p className="bl-ranking-empty">No pending Player of the Match votes.</p>}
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
