import Squad from "../../components/Squad";
import PlayerComparisons from "../../components/PlayerComparisons";
import { rating } from "../../lib/format";
import { useState } from "react";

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
}) {
  const [view, setView] = useState("directory");
  const [search, setSearch] = useState("");
  const query = search.trim().toLowerCase();
  const roster = query ? players.filter(player => player.name.toLowerCase().includes(query)) : players;
  const ratings = new Map(leaderboard.map(row => [String(row.playerId), row.ggRating]));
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
      <div className="mc-page-heading"><h1>Players</h1></div>
      <div className="mc-tabs" role="group" aria-label="Players views">
        {[["directory", mobile ? "Roster" : "Directory"], ["Starting XI", "Starting XI"], ["Compare", "Compare"]].map(([key, label]) => <button type="button" key={key} aria-pressed={view === key}
          onClick={() => setView(key)}>{label}</button>)}
      </div>
      {isEditor && (mobile ? <details className="card mc-add-player" data-companion-surface="add-player">
        <summary>Add a player</summary>{addPlayerForm}
      </details> : <section className="card" data-companion-surface="add-player">{addPlayerForm}</section>)}

      <div className={mobile ? "ballers-lineup-screen" : undefined} hidden={view !== "Starting XI"}>
        <Squad players={players} statistics={leaderboard} onPlayer={onPlayer} mobile={mobile} ownPlayer={ownPlayer} />
      </div>

      <div hidden={view !== "Compare"}><PlayerComparisons players={players} playersLoading={loadingPlayers} playersError={playersError} /></div>

      <section className="section-block ballers-roster-directory" hidden={view !== "directory"}>
        <div className="section-heading">
          <div>
            <h2>All Players</h2>
          </div>
          <span className="muted">{players.length}</span>
        </div>
        <label className="ballers-player-search">Search players
          <input type="search" value={search} onChange={event => setSearch(event.target.value)} />
        </label>

        {loadingPlayers ? (
          <div className="loading-panel">Loading players...</div>
        ) : playersError && !players.length ? <p role="alert">{playersError} <button type="button" className="secondary-button" onClick={onRetry}>Retry players</button></p>
          : players.length === 0 ? (
          <div className="empty-state">
            <span>👥</span>
            <h3>No players yet</h3>
          </div>
        ) : roster.length === 0 ? <p role="status">No matching players.</p> : (
          <div className="player-list">
            {roster.map(player => {
              const playerRating = ratings.get(String(player._id));
              return (
                <button
                  type="button"
                  className="player-profile-row"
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

                  <span className="ballers-directory-rating">
                    <strong>{rating(playerRating)}</strong>
                    <small>{playerRating == null ? "Unrated" : "Rating"}</small>
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </>
  );
}
