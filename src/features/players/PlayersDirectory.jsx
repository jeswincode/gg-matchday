import Squad from "../../components/Squad";
import { rating } from "../../lib/format";
import { useEffect, useRef, useState } from "react";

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
  onProfile,
  onLeaders,
  ownPlayer,
  mobile,
}) {
  const [readingDirectory, setReadingDirectory] = useState(false);
  const [search, setSearch] = useState("");
  const directory = useRef(null);
  const lineup = useRef(null);
  useEffect(() => {
    if (!mobile || !directory.current) return;
    const observer = new IntersectionObserver(([entry]) => setReadingDirectory(entry.isIntersecting),
      { rootMargin: "0px 0px -25% 0px" });
    observer.observe(directory.current);
    return () => observer.disconnect();
  }, [mobile]);
  const query = search.trim().toLowerCase();
  const roster = mobile && query ? players.filter(player => player.name.toLowerCase().includes(query)) : players;
  const ratings = new Map(mobile ? leaderboard.map(row => [String(row.playerId), row.ggRating]) : []);
  return (
    <>
      <div className={mobile ? "ballers-screen-heading" : "page-title"}>
        {!mobile && <p className="eyebrow">SQUAD</p>}
        <h2>{mobile ? "Squad" : "Players"}</h2>
        {!mobile && <p>Profiles, player details and career statistics.</p>}
      </div>
      {mobile && <div className="ballers-segments ballers-squad-sections" role="group" aria-label="Squad views">
        <button type="button" onClick={() => lineup.current?.scrollIntoView({ block: "start" })}>Starting XI</button>
        <button type="button" onClick={() => directory.current?.scrollIntoView({ block: "start" })}>Roster</button>
        <button type="button" onClick={onLeaders}>Leaders</button>
      </div>}
      {isEditor && (
        <section className="card" data-companion-surface="add-player">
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

      <div ref={lineup} className={mobile ? "ballers-lineup-screen" : undefined}>
        <Squad players={players} statistics={leaderboard} onPlayer={onPlayer} mobile={mobile} ownPlayer={ownPlayer} />
      </div>

      <section className="section-block ballers-roster-directory" ref={directory}>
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
      {mobile && onProfile && readingDirectory && <button type="button" className="ballers-profile-fab" onClick={onProfile}>Profile</button>}
    </>
  );
}
