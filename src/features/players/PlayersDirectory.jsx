import Squad from "../../components/Squad";
import { rating } from "../../lib/format";
import { lazy, Suspense, useState } from "react";
import Leaderboard from "../../components/Leaderboard";

const SquadAwards = lazy(() => import("../../components/Awards").then(module => ({default: module.SquadAwards})));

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
  section,
  headingActions,
  onSection,
  refreshKey,
  ownPlayer,
  mobile,
}) {
  const [search, setSearch] = useState("");
  const [awardsVisited, setAwardsVisited] = useState(false);
  const query = search.trim().toLowerCase();
  const roster = mobile && query ? players.filter(player => player.name.toLowerCase().includes(query)) : players;
  const ratings = new Map(mobile ? leaderboard.map(row => [String(row.playerId), row.ggRating]) : []);
  return (
    <>
      <div className={mobile ? "ballers-screen-heading" : "page-title"}>
        {!mobile && <p className="eyebrow">SQUAD</p>}
        <h2>{mobile ? "Squad" : "Players"}</h2>
        {mobile && headingActions}
        {!mobile && <p>Profiles, player details and career statistics.</p>}
      </div>
      {mobile && <div className="ballers-flow-switch ballers-squad-sections" role="group" aria-label="Squad views">
        {[[ "roster", "Roster" ], [ "lineup", "Starting XI" ], [ "rankings", "Rankings" ], [ "awards", "Awards" ]].map(([key,label]) =>
          <button key={key} type="button" aria-pressed={section === key} aria-controls={`squad-${key}`}
            onClick={() => { if (key === "awards") setAwardsVisited(true); onSection(key); }}>{label}</button>)}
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

      <div id="squad-lineup" hidden={mobile && section !== "lineup"} className={mobile ? "ballers-lineup-screen" : undefined}>
        <Squad players={players} statistics={leaderboard} onPlayer={onPlayer} mobile={mobile} ownPlayer={ownPlayer} />
      </div>

      <section id="squad-roster" hidden={mobile && section !== "roster"} className="section-block ballers-roster-directory">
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
      {mobile && onProfile && section === "roster" && <button type="button" className="ballers-profile-fab" onClick={onProfile}>Profile</button>}
      {mobile && <>
        <div id="squad-rankings" hidden={section !== "rankings"}>
          <Leaderboard mobile enabled={section === "rankings"} onPlayer={onPlayer} ownPlayer={ownPlayer} refreshKey={refreshKey} />
        </div>
        <div id="squad-awards" hidden={section !== "awards"}>
          {(awardsVisited || section === "awards") && <Suspense fallback={<p role="status">Loading awards…</p>}>
            <SquadAwards active={section === "awards"} onPlayer={onPlayer} refreshKey={refreshKey} />
          </Suspense>}
        </div>
      </>}
    </>
  );
}
