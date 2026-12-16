import { useLayoutEffect, useRef, useState } from "react";
import Modal from "../../components/Modal";
import { Status } from "../../components/common";
import useResource from "../../components/useResource";
import { api } from "../../lib/api";
import { date } from "../../lib/format";
import { useWorkspaceBrand } from "../communities/WorkspaceBrand.jsx";

export default function MatchBallot({ matchId, voting, isSignedIn, isAdmin, onSignIn, onUpdated, autoFocus, polished }) {
  const brand = useWorkspaceBrand();
  const [chosen, setChosen] = useState("");
  const [busy, setBusy] = useState(false);
  const [savedVote, setSavedVote] = useState("");
  const [savedMessage, setSavedMessage] = useState("");
  const [error, setError] = useState("");
  const myVote = voting.myVote || savedVote;
  const winner = voting.counts.find(player => player.playerId === String(voting.winner?._id || voting.winner))?.name;
  const label = voting.closed ? "Closed" : myVote ? "Already voted" : !isSignedIn || !voting.counts.length ? "Not eligible" : "Open";
  const formRef = useRef(null);

  useLayoutEffect(() => {
    if (!autoFocus) return;
    const dialog = formRef.current.closest("[role=dialog]");
    const focused = document.activeElement;
    if (dialog.contains(focused) && !focused.closest(".gg-modal-head")) return;
    const control = formRef.current.querySelector("input:not(:disabled), button:not(:disabled)");
    (control || formRef.current).focus();
  }, [autoFocus]);

  async function submit(event) {
    event.preventDefault();
    if (!isSignedIn || !chosen || myVote || voting.closed || busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await api(`/matches/${matchId}/votes`, { method: "POST", body: { playerId: chosen } });
      setSavedVote(chosen);
      setSavedMessage(result.message || "Your final vote has been recorded.");
      onUpdated({ message: result.message, voted: true });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  async function finalize() {
    if (busy || !window.confirm("Close voting permanently and award Player of the Match?")) return;
    setBusy(true);
    setError("");
    try {
      await api(`/matches/${matchId}/finalize-vote`, { method: "POST" });
      onUpdated({ voted: false });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  return <form className="mc-ballot" onSubmit={submit} ref={formRef} tabIndex={autoFocus ? -1 : undefined}>
    {polished && <p className="bl-ballot-status">Voting status <strong>{label}</strong></p>}
    {polished && !voting.counts.length && !voting.closed && <p>No candidates are available for this ballot.</p>}
    <p className="muted">One account, one final vote. Voting does not affect {brand.rating}.</p>
    {!isSignedIn && !voting.closed && <button type="button" className="secondary-button" onClick={onSignIn}>Sign in to vote</button>}
    <fieldset className="gg-vote-options">
      <legend className="sr-only">Choose a player</legend>
      {voting.counts.map(player => <label className={(myVote || chosen) === player.playerId ? "selected" : ""} key={player.playerId}>
        <input type="radio" name="motm" value={player.playerId} checked={(myVote || chosen) === player.playerId}
          disabled={!isSignedIn || Boolean(myVote) || voting.closed || busy} onChange={() => setChosen(player.playerId)} />
        <span>{player.name}</span><strong>{player.count} {player.count === 1 ? "vote" : "votes"}</strong>
      </label>)}
    </fieldset>
    {voting.closed
      ? <p className="gg-success">{polished && !winner ? "No winner recorded." : <>Official winner: {winner}</>}</p>
      : myVote ? <p className="gg-success" role="status">{polished && savedMessage || "Your vote is recorded and cannot be changed."}</p>
        : isSignedIn && (!polished || voting.counts.length > 0) && <button className="mc-action" type="submit" disabled={!chosen || busy}>{busy ? "Saving…" : "Confirm final vote"}</button>}
    {isAdmin && !voting.closed && <button className="secondary-button" type="button" disabled={busy || !voting.total}
      onClick={finalize}>Close voting & finalize winner</button>}
    {error && <p className="mc-ballot-error" role="alert">{error}</p>}
  </form>;
}

export function MatchBallotDialog({ matchId, refreshKey, onClose, onUpdated, mobile, polished, ...permissions }) {
  const [retry, setRetry] = useState(0);
  const resource = useResource(`/matches/${matchId}`, `${refreshKey}:${retry}:${permissions.isSignedIn}`);
  const match = resource.data?.match;
  const score = Number.isFinite(match?.teamA?.score) && Number.isFinite(match?.teamB?.score)
    ? `${match.teamA.score}–${match.teamB.score}` : null;
  return <Modal title="Player of the Match" onClose={onClose}
    className={`mc-ballot-dialog${polished ? " bl-ranking-ballot" : ""}`} showBrand={false} bottomSheet={mobile}>
    {resource.data?.voting ? <>
      {polished ? <div className="bl-ballot-match">
        <strong>{match.name}</strong>
        {(score || match.date) && <p>{score && <b aria-label={`${match.teamA.label} ${match.teamA.score}, ${match.teamB.label} ${match.teamB.score}`}>{score}</b>}
          {match.date && <time dateTime={match.date}>{date(match.date)}</time>}</p>}
      </div> : <p className="mc-ballot-match"><strong>{match.name}</strong> · {date(match.date)}</p>}
      <MatchBallot matchId={matchId} voting={resource.data.voting} onUpdated={onUpdated} autoFocus={mobile && !polished} polished={polished} {...permissions} />
    </> : <Status loading={resource.loading} error={resource.error} empty="This ballot is unavailable." />}
    {resource.error && <button type="button" className="secondary-button" onClick={() => setRetry(value => value + 1)}>Retry loading ballot</button>}
  </Modal>;
}
