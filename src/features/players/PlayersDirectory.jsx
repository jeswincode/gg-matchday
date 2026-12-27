import Squad from "../../components/Squad";
import BallersAvatar from "../ballers/BallersAvatar";
import BallersIcon from "../ballers/BallersIcon";
import MobileSegments from "../ballers/MobileSegments";
import PlayerComparisons from "../../components/PlayerComparisons";
import { rating } from "../../lib/format";
import { useState } from "react";

const playerViews = [["directory", "Roster"], ["Starting XI", "Starting XI"], ["Compare", "Compare"]];

export default function PlayersDirectory({
  players,
  leaderboard,
  loadingPlayers,
  playersError,
  onRetry,
  isEditor,
  newPlayerName,
  setNewPlayerName,
  playerActionLoading,
  addPlayer,
  onPlayer,
  onOpenPlayer,
  ownPlayer,
  mobile,
  embedded = false,
  showRatings = false,
  ratingName,
  directory,
  onCompare,
  onRatings,
  linkedRoster,
  polished,
}) {
  const [localView, setLocalView] = useState("directory");
  const [localSearch, setLocalSearch] = useState("");
  const { view, search, setView, setSearch } = directory ?? { view: localView, search: localSearch, setView: setLocalView, setSearch: setLocalSearch };
  const query = search.trim().toLowerCase();
  const desktop = embedded && !mobile;
  const filtered = (mobile || embedded) && query ? players.filter(player => player.name.toLowerCase().includes(query)) : players;
  const ratings = new Map(leaderboard.map(row => [String(row.playerId), row]));
  const order = desktop && directory?.sort;
  const roster = order ? [...filtered].sort((a, b) => {
    const value = player => order.key === "rating" ? ratings.get(String(player._id))?.ggRating : player[order.key];
    const left = value(a), right = value(b);
    if (left == null || right == null) return Number(left == null) - Number(right == null);
    return (order.descending ? -1 : 1) * (order.key === "rating" ? left - right : left.localeCompare(right));
  }) : filtered;
  const changeView = key => key === "Compare" && onCompare ? onCompare() : setView(key);
  const addPlayerForm = (
    <form onSubmit={addPlayer}>
      <label>
        <span>Add Player</span>
        <div className="add-player-form">
          <input
            value={newPlayerName}
            onChange={event => setNewPlayerName(event.target.value)}
            placeholder="Player name"
          />
          <button
            type="submit"
            className="add-button"
            disabled={playerActionLoading}
          >
            {playerActionLoading ? "..." : "Add Player"}
          </button>
        </div>
      </label>
    </form>
  );
  return (
    <>
      {mobile && !showRatings ? <>
        {!embedded && <div className="mc-page-heading"><h1>Players</h1></div>}
        {polished ? <MobileSegments label="Players views" value={view} options={playerViews} onChange={changeView} />
          : <div className="mc-tabs mc-view-pills" role="group" aria-label="Players views" data-no-tab-swipe>
            {playerViews.map(([key, label]) => <button type="button" key={key} aria-pressed={view === key}
              onClick={() => changeView(key)}>{label}</button>)}
          </div>}
      </> : !embedded && <div className="page-title">
        <p className="eyebrow">SQUAD</p><h2>Players</h2><p>Profiles, player details and career statistics.</p>
      </div>}
      {isEditor && addPlayer && (mobile ? <details className="card mc-add-player" data-companion-surface="add-player">
        <summary>Add a player</summary>{addPlayerForm}
      </details> : <section className="card" data-companion-surface="add-player">{addPlayerForm}</section>)}

      {!showRatings && <div className={mobile ? "ballers-lineup-screen" : undefined} hidden={mobile && view !== "Starting XI"}>
        <Squad players={players} statistics={leaderboard} onPlayer={onPlayer} mobile={mobile} ownPlayer={ownPlayer} polished={polished} desktopBoard={desktop} />
      </div>}

      {mobile && !onCompare && <div hidden={view !== "Compare"}><PlayerComparisons players={players} playersLoading={loadingPlayers} playersError={playersError} /></div>}

      <section className={polished ? "bl-squad-roster" : "section-block ballers-roster-directory"} hidden={mobile && !showRatings && view !== "directory"}>
        {!polished && <div className="section-heading">
          <div>
            {!mobile && <p className="eyebrow">ROSTER</p>}
            <h2>{desktop ? "Squad" : linkedRoster ? "Community players" : "All Players"}</h2>
          </div>
          <span className="muted">{desktop ? "(" + players.length + ")" : players.length}</span>
        </div>}
        {(mobile || embedded) && <label className="ballers-player-search">{desktop ? <span className="bl-sr-only">Search players</span> : "Search players"}
          <input type="search" placeholder={desktop ? "Search player…" : undefined} value={search} onChange={event => setSearch(event.target.value)} />
        </label>}

        {desktop && directory?.onSort && <div className="bl-roster-order">
          {[["name", "Player"], ["position", "Pos"], ["rating", "Rating"]].map(([key, label]) =>
            <button type="button" key={key} aria-pressed={order?.key === key}
              onClick={() => directory.onSort({ key, descending: order?.key === key ? !order.descending : key === "rating" })}>
              {label} {order?.key === key ? order.descending ? "↓" : "↑" : "↕"}
            </button>)}
        </div>}
        {loadingPlayers ? (
          <div className="loading-panel">Loading players...</div>
        ) : playersError && !players.length ? <p role="alert">{playersError} <button type="button" className="secondary-button" onClick={onRetry}>Retry players</button></p>
          : players.length === 0 ? (
          <div className={polished ? "bl-ranking-empty" : "empty-state"}>
            {!polished && <span>👥</span>}
            <h3>No players yet</h3>
            {linkedRoster && <p>Players appear after joining with their Ballers account.</p>}
          </div>
        ) : roster.length === 0 ? <p role="status">No matching players.</p> : polished ? (
          <ul className="bl-ranking-feature-list" aria-label="Community players">
            {roster.map(player => {
              const row = ratings.get(String(player._id));
              const value = score => Number.isFinite(score) ? rating(score) : "—";
              return <li key={player._id}>
              <button type="button" className="bl-ranking-feature-row bl-squad-player" id={`bl-squad-player-${player._id}`}
                data-mobile-ranking-return data-no-tab-swipe onClick={event => {
                  event.currentTarget.focus({ preventScroll: true });
                  onOpenPlayer(player);
                }}>
                <BallersAvatar player={player} lazy />
                <span><strong>{player.name}</strong><small>{player.position || player.preferredPositions?.[0]}</small>
                  {showRatings && <small className="bl-squad-breakdown">Attack {value(row?.offensiveRating)} · Defence {value(row?.defensiveRating)}</small>}
                </span>
                {showRatings && <span className="bl-squad-value"><b>{value(row?.ggRating)}</b>
                  <small>{Number.isFinite(row?.ggRating) ? ratingName : "Unrated"}</small></span>}
                <BallersIcon name="right" />
              </button>
              </li>;
            })}
          </ul>
        ) : (
          <div className="player-list">
            {roster.map(player => {
              const playerRating = ratings.get(String(player._id))?.ggRating;
              return (
                <button
                  type="button"
                  className="player-profile-row"
                  data-player-origin={embedded && !mobile ? "roster-" + player._id : undefined}
                  key={player._id}
                  onClick={() => onOpenPlayer(player)}
                >
                  {player.profileImage ? (
                    <img
                      className="player-photo"
                      src={player.profileImage}
                      alt=""
                      loading="lazy"
                      decoding="async"
                    />
                  ) : (
                    <div className="player-avatar">
                      {player.name?.charAt(0).toUpperCase()}
                    </div>
                  )}

                  <div className="managed-player-info">
                    <strong>{player.name}</strong>
                    <span>{player.position || "Position not set"}</span>
                  </div>

                  {mobile || showRatings || embedded ? <span className="ballers-directory-rating">
                    <strong>{rating(playerRating)}</strong>
                    <small>{playerRating == null ? "Unrated" : "Rating"}</small>
                  </span> : <span className="profile-arrow" aria-hidden="true">→</span>}
                </button>
              );
            })}
          </div>
        )}
        {desktop && onRatings && <div className="bl-roster-links">
          <button type="button" onClick={onRatings}>Player ratings</button>
          <button type="button" onClick={onCompare}>Compare players</button>
        </div>}
      </section>
    </>
  );
}
