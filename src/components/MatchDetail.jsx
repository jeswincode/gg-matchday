import { useWorkspaceBrand } from "../features/communities/WorkspaceBrand.jsx";
import { useLayoutEffect, useRef, useState } from "react";
import useResource from "./useResource";
import { api } from "../lib/api";
import { useLiveRevision } from "../lib/liveData";
import { Status, PlayerButton } from "./common";
import { rating, date } from "../lib/format";
import { matchDateKey } from "../lib/date";
import RatingExplanation from "../features/ratings/RatingExplanation";
import ShareMatch from "../features/matches/ShareMatch";
import { Scoreboard } from "../features/matches/Scoreboard";
import Modal from "./Modal";
import MatchBallot from "../features/matches/MatchBallot";
import BroadcastScore from "../features/ballers/BroadcastScore";
import MobileSegments from "../features/ballers/MobileSegments";

function MobileResultHeader({ match, clubs, shareEnabled }) {
  const teams = [match.teamA, match.teamB];
  return <section className="bl-result-header" aria-label="Final score">
    <div className="bl-result-meta">
      <p><time dateTime={matchDateKey(match.date)}>{date(match.date)}</time> · Full time</p>
      {shareEnabled && <ShareMatch match={match} />}
    </div>
    <BroadcastScore teams={teams} names={teams.map(team => team.label)} clubs={clubs} score={teams.map(team => team.score)} />
  </section>;
}

function MobileResultSummary({ heading, match, story, scorers, scoresCovered }) {
  const recorded = scorers.some(team => team.length > 0);
  const scorersHeading = recorded && !scoresCovered ? "Recorded scorers" : "Scorers";
  return <section className="bl-result-summary" aria-labelledby="bl-result-summary-title">
    <h2 id="bl-result-summary-title" tabIndex={-1} ref={heading}>{story ? "Match recap" : scorersHeading}</h2>
    {story && <div className="mc-match-story"><h3>{story.headline}</h3><p>{story.summary}</p></div>}
    {story && <h3>{scorersHeading}</h3>}
    {recorded ? <div className="bl-result-scorers">
      {[match.teamA, match.teamB].map((team, side) => <div key={side}>
        <h4>{team.label}</h4>
        <div>{scorers[side].length ? scorers[side] : <span className="muted">No scorers recorded</span>}</div>
      </div>)}
    </div> : <p className="muted">{match.teamA.score || match.teamB.score ? "Scorers not recorded" : "No goals recorded"}</p>}
  </section>;
}

function MatchLineups({ match, onPlayer }) {
  return <section className="ballers-match-lineups" aria-label="Recorded lineups">
    <h3>Recorded lineups</h3>
    {[["A", match.teamA], ["B", match.teamB]].map(([side, team]) => {
      const players = match.participants.filter(participant => participant.team === side && participant.player);
      return <div key={side} data-side={side}>
        <h4>{team.label}</h4>
        {players.length ? <ul>{players.map(({ player }) => <li key={player?._id || player}>
          <button type="button" className="ballers-lineup-player" onClick={() => onPlayer(player._id)}>
            {player.profileImage ? <img src={player.profileImage} alt="" loading="lazy" /> :
              <span aria-hidden="true">{player.name?.charAt(0)}</span>}
            <strong>{player.name}</strong>
          </button>
        </li>)}</ul> : <p className="muted">No players recorded.</p>}
      </div>;
    })}
  </section>;
}

function MatchRecap({ match, heading, story }) {
  const sideByPlayer = new Map(match.participants.map(item => [String(item.player?._id || item.player), item.team]));
  const assists = { A: 0, B: 0 };
  for (const event of match.events) {
    const side = sideByPlayer.get(String(event.player?._id || event.player));
    if (event.type === "assist" && side) assists[side] += 1;
  }
  return <section className="card ballers-match-recap" aria-label="Match recap">
    <h3 tabIndex={-1} ref={heading}>Match recap</h3>
    {story && <div className="mc-match-story"><h4>{story.headline}</h4><p>{story.summary}</p></div>}
    {[["Goals", match.teamA.score, match.teamB.score], ["Assists", assists.A, assists.B]].map(([label, home, away]) => {
      const scale = Math.max(8, home, away);
      return <div className="ballers-recap-row" key={label}>
        <div className="ballers-recap-values"><strong>{home}</strong><span>{label}</span><strong>{away}</strong></div>
        <div className="ballers-recap-bar" aria-hidden="true">
          <span><i style={{ width: (home / scale) * 100 + "%" }} /></span>
          <span><i style={{ width: (away / scale) * 100 + "%" }} /></span>
        </div>
      </div>;
    })}
    <div className="ballers-recap-values"><span>{match.teamA.label}</span><span>{match.teamB.label}</span></div>
  </section>;
}

export default function MatchDetail({
  matchId,
  onClose,
  onPlayer,
  isSignedIn,
  isAdmin,
  currentPlayerId,
  onUpdated,
  shareEnabled,
  onSignIn,
  mobile,
  detail,
  onDetailChange,
  story,
  polished,
  matchParent,
  clubs,
  initialMatch,
  enter,
}) {
  const brand = useWorkspaceBrand();
  const [chosen, setChosen] = useState("");
  const heading = useRef(null);
  const recapHeading = useRef(null);
  useLayoutEffect(() => { heading.current?.focus({ preventScroll: true }); }, []);
  const section = detail === "stats" ? "Stats" : detail === "lineups" ? "Lineups" : "Overview";
  const [revision, setRevision] = useState(0);
  const matchRevision = useLiveRevision("matchday");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [moment, setMoment] = useState(null);
  const [expandedRatingPlayerId, setExpandedRatingPlayerId] = useState(null);
  const { data, error, loading } = useResource(`/matches/${matchId}`, `${revision}:${matchRevision}:${isSignedIn}`);
  const match = data?.match;
  const voting = data?.voting;
  useLayoutEffect(() => {
    if (!mobile || detail !== "recap" || !match?._id) return;
    const frame = requestAnimationFrame(() => {
      recapHeading.current?.focus({ preventScroll: true });
      recapHeading.current?.scrollIntoView({ block: "nearest", behavior: "instant" });
    });
    return () => cancelAnimationFrame(frame);
  }, [detail, match?._id, mobile]);

  const pid = player => String(player?._id || player);
  const total = (player, type) => match.events.filter(event => pid(event.player) === pid(player) && event.type === type).length;
  const ownGoalTotal = player => Number(match.participants.find(participant => pid(participant.player) === pid(player))?.ownGoals || 0);
  const scorerLine = side => match.participants
    .filter(participant => participant.team === side && total(participant.player, "goal") > 0)
    .map(participant => {
      const label = `${participant.player.name} (${total(participant.player, "goal")})`;
      return mobile
        ? <button className="text-button" type="button" key={pid(participant.player)} onClick={() => onPlayer(pid(participant.player))}>{label}</button>
        : <span key={pid(participant.player)}>{label}</span>;
    });
  const ownGoalLine = creditedSide => match.participants
    .filter(participant => participant.team !== creditedSide && ownGoalTotal(participant.player) > 0)
    .map(participant => <span key={`og-${pid(participant.player)}`}>{participant.player.name} (OG {ownGoalTotal(participant.player)})</span>);
  const scoresCovered = () => ["A", "B"].every(side => {
    const creditedGoals = match.participants.reduce((goals, { team, player }) =>
      goals + (team === side ? total(player, "goal") : ownGoalTotal(player)), 0);
    return creditedGoals === match[side === "A" ? "teamA" : "teamB"].score;
  });

  async function action(path, body) {
    setBusy(true);
    setMessage("");
    try {
      const result = await api(path, { method: "POST", body });
      setMessage(result.message || "Voting finalized.");
      setRevision(value => value + 1);
      onUpdated?.(matchId, { message: result.message, voted: path.endsWith("/votes") });
    } catch (requestError) {
      setMessage(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  async function commentary() {
    setBusy(true);
    setMessage("");
    try {
      setMoment(await api(`/immersive-news/${matchId}`));
    } catch (requestError) {
      setMessage(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  const sortedParticipants = [...(match?.participants || [])]
    .sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1));
  const expandedParticipant = sortedParticipants.find(participant => pid(participant.player) === expandedRatingPlayerId);
  const visibleScore = polished && (match || initialMatch);
  const changeDetail = view => onDetailChange(view === "Overview" ? null : view.toLowerCase());
  const detailViews = polished ? <MobileSegments label="Match detail views" value={section} onChange={changeDetail}
    options={[["Overview", "Overview"], ["Stats", "Stats"], ["Lineups", "Lineups"]]} />
    : mobile && <div className="ballers-segments mc-view-pills" role="group" aria-label="Match detail views" data-no-tab-swipe>
    {["Overview", "Stats", "Lineups"].map(view => <button type="button" key={view} aria-pressed={section === view}
      onClick={() => changeDetail(view)}>{view}</button>)}
  </div>;

  const content = <>
      {visibleScore && <MobileResultHeader key={visibleScore._id} match={visibleScore} clubs={clubs} shareEnabled={shareEnabled} />}
      {polished && detailViews}
      {loading || error || !match ? <>
        <Status loading={loading} error={error} empty="Match unavailable." />
        {error && <button type="button" className="secondary-button" onClick={() => setRevision(value => value + 1)}>Retry loading match</button>}
      </> : (
        <>
          {polished ? null : mobile ? <section className="mc-scoreboard" aria-label="Final score">
            <div className="mc-card-top"><p className="mc-match-date">{date(match.date)}</p><span className="mc-status">Full time</span></div>
            <Scoreboard match={match} />
            <h2 className="sr-only">Scorers</h2>
            <div className="mc-scorers"><div>{scorerLine("A")}{ownGoalLine("A")}</div><div>{scorerLine("B")}{ownGoalLine("B")}</div></div>
            {shareEnabled && <ShareMatch match={match} />}
          </section> : <>
            <p className="eyebrow">{date(match.date)}</p>
            <div className="gg-match-score" role="group" aria-label="Final score">
              <div><strong>{match.teamA.label}</strong>{scorerLine("A")}{ownGoalLine("A")}</div>
              <b>{match.teamA.score}–{match.teamB.score}</b>
              <div><strong>{match.teamB.label}</strong>{scorerLine("B")}{ownGoalLine("B")}</div>
            </div>
            {shareEnabled && <ShareMatch match={match} />}
          </>}

          {!polished && detailViews}
          {polished && section === "Overview" && voting && !voting.closed && !voting.myVote && <a className="bl-result-vote-link" href="#bl-result-ballot"
            onClick={event => {
              event.preventDefault();
              const ballot = document.getElementById("bl-result-ballot");
              ballot?.focus({ preventScroll: true });
              ballot?.scrollIntoView({ block: "start" });
            }}>
            Player of the Match ballot
          </a>}
          {mobile && section === "Overview" && (polished
            ? <MobileResultSummary match={match} heading={recapHeading} story={story} scoresCovered={scoresCovered()}
              scorers={["A", "B"].map(side => [...scorerLine(side), ...ownGoalLine(side)])} />
            : <MatchRecap match={match} heading={recapHeading} story={story} />)}
          {section === "Lineups" && <MatchLineups match={match} onPlayer={onPlayer} />}

          {voting && mobile && <section id={polished ? "bl-result-ballot" : undefined}
            tabIndex={polished ? -1 : undefined}
            className={polished ? "bl-result-section" : "card"} hidden={section !== "Overview"}>
            <h3>Player of the Match</h3>
            {polished && voting.closed && !voting.winner && !voting.counts.length ? <p className="muted">Voting closed. No winner recorded.</p>
              : <MatchBallot matchId={matchId} voting={voting} isSignedIn={isSignedIn} isAdmin={isAdmin} onSignIn={onSignIn}
                onUpdated={result => onUpdated?.(matchId, result)} />}
          </section>}

          <section className={polished ? "bl-result-section" : "card"} hidden={mobile && section !== "Stats"}>
            <div className="section-heading">
              <div><p className="eyebrow">PERFORMANCE</p><h3>Player performances</h3></div>
              <span className="muted">Choose “Explain rating” for the saved calculation</span>
            </div>
            <div className="gg-table-scroll gg-match-performance-scroll">
              <table className="gg-table gg-match-performance-table">
                <thead><tr><th>Player</th><th>Side</th><th>Goals</th><th>Assists</th><th>Own Goals</th><th>Defensive</th><th>Rating</th><th>Explanation</th></tr></thead>
                <tbody>
                  {sortedParticipants.map(participant => {
                    const playerId = pid(participant.player);
                    const expanded = expandedRatingPlayerId === playerId;
                    return (
                      <tr key={playerId}>
                        <td data-label="Player"><PlayerButton player={participant.player} onPlayer={onPlayer} /></td>
                        <td data-label="Side">{participant.team === "A" ? match.teamA.label : match.teamB.label}</td>
                        <td data-label="Goals">{total(participant.player, "goal")}</td>
                        <td data-label="Assists">{total(participant.player, "assist")}</td>
                        <td data-label="Own Goals">{participant.ownGoals || 0}</td>
                        <td data-label="Defensive">{participant.defensivePerformance == null ? "Not recorded" : rating(participant.defensivePerformance)}</td>
                        <td data-label="Rating">{participant.rating == null ? "Unrated" : rating(participant.rating)}</td>
                        <td data-label="Explanation">
                          <button type="button" className="secondary-button gg-rating-explain-button" aria-expanded={expanded} onClick={() => setExpandedRatingPlayerId(expanded ? null : playerId)}>
                            {expanded ? "Hide breakdown" : "Explain rating"}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="gg-match-performance-cards">
              {sortedParticipants.map(participant => {
                const playerId = pid(participant.player);
                const expanded = expandedRatingPlayerId === playerId;
                return (
                  <article className="gg-match-player-card" key={playerId}>
                    <div className="gg-match-player-head">
                      <PlayerButton player={participant.player} onPlayer={onPlayer} />
                      <span>{participant.team === "A" ? match.teamA.label : match.teamB.label}</span>
                    </div>
                    <div className="gg-match-player-stats">
                      <div><strong>{total(participant.player, "goal")}</strong><span>Goals</span></div>
                      <div><strong>{total(participant.player, "assist")}</strong><span>Assists</span></div>
                      <div><strong>{participant.ownGoals || 0}</strong><span>Own Goals</span></div>
                      <div><strong>{participant.defensivePerformance == null ? "—" : rating(participant.defensivePerformance)}</strong><span>Defensive</span></div>
                      <div className="match-player-rating"><strong>{participant.rating == null ? "—" : rating(participant.rating)}</strong><span>Match Rating</span></div>
                    </div>
                    <button type="button" className="secondary-button gg-rating-explain-button" aria-expanded={expanded} onClick={() => setExpandedRatingPlayerId(expanded ? null : playerId)}>
                      {expanded ? "Hide rating breakdown" : "Explain rating"}
                    </button>
                  </article>
                );
              })}
            </div>

            {expandedParticipant && (
              <RatingExplanation
                key={expandedRatingPlayerId}
                matchId={matchId}
                playerId={expandedRatingPlayerId}
                playerName={expandedParticipant.player?.name}
                canDispute={Boolean(isSignedIn && currentPlayerId && String(currentPlayerId) === expandedRatingPlayerId)}
              />
            )}
          </section>

          {voting && !mobile && <section className="card">
            <p className="eyebrow">MATCH RECOGNITION</p>
            <h3>Player of the Match</h3>
            <p className="muted">One account, one final vote. Voting does not affect {brand.rating}.</p>
            {!isSignedIn && !voting.closed && <button type="button" className="secondary-button" onClick={onSignIn}>Sign in to vote</button>}
            <div className="gg-vote-options">
              {voting.counts.map(player => (
                <label className={chosen === player.playerId || voting.myVote === player.playerId ? "selected" : ""} key={player.playerId}>
                  <input
                    type="radio"
                    name="motm"
                    value={player.playerId}
                    disabled={!isSignedIn || Boolean(voting.myVote) || voting.closed || busy}
                    checked={(voting.myVote || chosen) === player.playerId}
                    onChange={() => setChosen(player.playerId)}
                  />
                  <span>{player.name}</span><strong>{player.count} votes</strong>
                </label>
              ))}
            </div>
            {voting.closed
              ? <p className="gg-success">Official winner: {voting.counts.find(player => player.playerId === pid(voting.winner))?.name}</p>
              : voting.myVote
                ? <p className="gg-success">Your vote is recorded and cannot be changed.</p>
                : isSignedIn && <button className="save-button" disabled={!chosen || busy} onClick={() => action(`/matches/${matchId}/votes`, { playerId: chosen })}>{busy ? "Saving…" : "Confirm final vote"}</button>}
            {isAdmin && !voting.closed && <button className="secondary-button" disabled={busy || !voting.total} onClick={() => window.confirm("Close voting permanently and award Player of the Match?") && action(`/matches/${matchId}/finalize-vote`)}>Close voting & finalize winner</button>}
          </section>}

          <section className={polished ? "bl-result-section" : "card"} hidden={mobile && section !== "Overview"}>
            <p className="eyebrow">MATCH MOMENT</p>
            {moment ? <><h3>{moment.momentTitle}</h3><p>{moment.momentText}</p></> : <p className="muted">Commentary grounded in this match's recorded performances.</p>}
            <button className="secondary-button" disabled={!isSignedIn || busy || Boolean(moment)} onClick={commentary}>{busy ? "Preparing…" : "Generate AI Commentary"}</button>
          </section>
          {message && <p role="status" className="global-message">{message}</p>}
        </>
      )}
    </>;

  return mobile ? (
    <article className="mc-match-detail" data-polished-detail={polished || undefined} data-match-enter={enter || undefined} aria-labelledby="match-detail-title">
      <button type="button" className="text-button mc-detail-back" onClick={onClose}
        aria-label={polished ? "← Back" : undefined} aria-describedby={polished ? "bl-match-parent" : undefined}>
        ← Back{polished && <span id="bl-match-parent"> to {matchParent || "Matches"}</span>}
      </button>
      <h1 id="match-detail-title" ref={heading} tabIndex={-1}>{match?.name || initialMatch?.name || "Match details"}</h1>
      {content}
    </article>
  ) : <Modal title={match?.name || "Match details"} onClose={onClose}>{content}</Modal>;
}
