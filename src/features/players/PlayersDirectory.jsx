import Squad from "../../components/Squad";
import { rating } from "../../lib/format";
import { useState } from "react";

export default function PlayersDirectory({
  players,
  leaderboard,
  loadingPlayers,
  isEditor,
  newPlayerName,
  setNewPlayerName,
  playerActionLoading,
  addPlayer,
  onPlayer,
  onOpenPlayer,
  mobile,
}) {
  const [section, setSection] = useState("Squad");
  const [search, setSearch] = useState("");
  const query = search.trim().toLowerCase();
  const roster = mobile && query ? players.filter(player => player.name.toLowerCase().includes(query)) : players;
  const ratings = new Map(mobile ? leaderboard.map(row => [String(row.playerId), row.ggRating]) : []);
  return (
    <>
      <div className="page-title">
        {!mobile && <p className="eyebrow">SQUAD</p>}
        <h2>Players</h2>
        {!mobile && <p>Profiles, player details and career statistics.</p>}
      </div>
      {mobile && <div className="ballers-segments" role="group" aria-label="Player views">
        {["Squad", "Directory"].map(view => <button key={view} type="button" aria-pressed={section === view}
          onClick={() => setSection(view)}>{view}</button>)}
      </div>}

      {isEditor && (
        <section className="card" data-companion-surface="add-player" hidden={mobile && section !== "Directory"}>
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
        </section>
      )}

      <div hidden={mobile && section !== "Squad"}>
        <Squad players={players} statistics={leaderboard} onPlayer={onPlayer} />
      </div>

      <section className="section-block" hidden={mobile && section !== "Directory"}>
        <div className="section-heading">
          <div>
            <p className="eyebrow">ROSTER</p>
            <h2>All Players</h2>
          </div>
          <span className="muted">{players.length}</span>
        </div>
        {mobile && players.length > 0 && <label className="ballers-player-search">Search players
          <input type="search" value={search} onChange={event => setSearch(event.target.value)} />
        </label>}

        {loadingPlayers ? (
          <div className="loading-panel">Loading players...</div>
        ) : players.length === 0 ? (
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

                  {mobile ? <span className="ballers-directory-rating">
                    <strong>{rating(playerRating)}</strong>
                    <small>{playerRating == null ? "Unrated" : "Rating"}</small>
                  </span> : <span className="profile-arrow">→</span>}
                </button>
              );
            })}
          </div>
        )}
      </section>
    </>
  );
}
