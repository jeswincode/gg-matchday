import { useRef, useState } from "react";
import useResource from "./useResource";
import { PlayerButton, Status } from "./common";
import { useWorkspaceBrand } from "../features/communities/WorkspaceBrand.jsx";
import { rating } from "../lib/format";
import BallersIcon from "../features/ballers/BallersIcon";

const positions = ["Attackers", "Midfielders", "Defenders", "Goalkeepers"];
const columns = ["Rank", "Player", "Position", "MP", "W", "D", "L", "G", "A", "CS"];
const statKeys = ["matches", "wins", "draws", "losses", "goals", "assists", "cleanSheets"];
const mobileRankings = [
  { key: "overall", title: "Leaders", score: "ggRating" },
  { key: "offensive", title: "Best Offensive", score: "offensiveRating" },
  { key: "defensive", title: "Best Defensive", score: "defensiveRating" },
];

function ratingStatus(player) {
  if (player.matches < player.minimumMatches) return `${player.matches}/${player.minimumMatches} matches`;
  if (player.defensiveRatedMatches < player.minimumDefensiveMatches) return `${player.defensiveRatedMatches}/${player.minimumDefensiveMatches} defensive records`;
  return "Unrated";
}

function MobileRankings({ rows, onPlayer, ratingName, scoreKey = "ggRating" }) {
  return <section className="ballers-rank-list" aria-label={ratingName}>
    <ol>
      {rows.map((player, index) => {
        const rank = scoreKey === "ggRating" ? player.rank : index + 1;
        return <li key={player.playerId} data-leader={rank === 1 || undefined}>
        <button type="button" onClick={() => onPlayer(player.playerId)}>
          <span className="ballers-rank-number">
            <span className="sr-only">{rank ? "Rank " : "Unranked"}</span>
            <span aria-hidden={!rank}>{rank || "—"}</span>
          </span>
          {player.profileImage ? <img src={player.profileImage} alt="" loading="lazy" decoding="async" />
            : <span className="ballers-rank-avatar" aria-hidden="true">{player.name?.charAt(0).toUpperCase()}</span>}
          <span className="ballers-rank-player">
            <strong>{player.name}</strong>
            <small>{player.position || player.preferredPositions?.join(" / ") || `${player.matches} matches`}</small>
          </span>
          <span className="ballers-rank-rating">
            <strong>{rating(player[scoreKey])}</strong>
            {player[scoreKey] == null && <small>{ratingStatus(player)}</small>}
          </span>
        </button>
      </li>})}
    </ol>
  </section>;
}

export default function Leaderboard({ onPlayer, onAwards, onHallOfFame, mobile, onHome, onProfile, ownPlayer, refreshKey }) {
  const brand = useWorkspaceBrand();
  const [period, setPeriod] = useState("all");
  const [position, setPosition] = useState("");
  const [clasico, setClasico] = useState(false);
  const [category, setCategory] = useState(mobileRankings[0]);
  const [showUnrated, setShowUnrated] = useState(false);
  const options = useRef(null);
  const now = new Date();
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth() + 1;
  const query = new URLSearchParams();
  if (period !== "all") query.set("year", period === "month" ? year : period);
  if (period === "month") query.set("month", month);
  if (position) query.set("position", position);
  if (clasico) query.set("clasico", "true");

  const path = query.size ? `/stats/leaderboard?${query}` : "/stats/leaderboard";
  const { data, error, loading } = useResource(path, refreshKey, { keepPreviousData: true });
  const monthly = useResource(mobile ? null : `/stats/awards?year=${year}&month=${month}`, refreshKey);
  const yearly = useResource(mobile ? null : `/stats/awards?year=${year}`, refreshKey);
  const history = useResource("/stats/award-history", refreshKey);
  const rows = data?.leaderboard || [];
  const podium = rows.filter(player => player.ggRating !== null).slice(0, 3);
  const updating = loading && Boolean(data);
  const rankingTable = <div className="gg-table-scroll gg-leaderboard-table-scroll">
    <table className="gg-table gg-leaderboard-table">
      <caption className="sr-only">Player ranking statistics</caption>
      <thead><tr>{[...columns, brand.rating].map(label => <th key={label}>{label}</th>)}</tr></thead>
      <tbody>{rows.map(player => <tr key={player.playerId}>
        <td>{player.rank || "—"}</td><td><PlayerButton player={player} onPlayer={onPlayer} /></td>
        <td>{player.position || player.preferredPositions?.join(" / ") || "—"}</td>
        {statKeys.map(key => <td key={key}>{player[key]}</td>)}
        <td><strong>{rating(player.ggRating)}</strong>{player.ggRating === null && <small>{ratingStatus(player)}</small>}</td>
      </tr>)}</tbody>
    </table>
  </div>;

  const filters = <div className="gg-filters gg-ranking-filters" role="group" aria-label="Leaderboard filters" data-companion-surface="ranking-filters">
      <label>Period<select value={period} onChange={event => setPeriod(event.target.value)}>
        <option value="all">All Time</option><option value="month">Current Month</option>
        {[...new Set([year, ...(history.data?.years || [])])].map(season => <option key={season} value={season}>
          {season === year ? "Current Season" : `${season} Season`}
        </option>)}
      </select></label>
      <label>Position<select value={position} onChange={event => setPosition(event.target.value)}>
        <option value="">Overall</option>
        {positions.map(label => <option key={label} value={label.toLowerCase()}>{label}</option>)}
      </select></label>
      <label className="gg-check"><input type="checkbox" checked={clasico} onChange={event => setClasico(event.target.checked)} /> El Clásico only</label>
      {updating && <span className="gg-ranking-pending" role="status">Updating rankings…</span>}
    </div>;

  const ratingExplanation = <>
    <p>40% average recorded match rating + 20% offensive rating + 20% defensive rating + 20% result score. Position does not add points. Votes never affect this rating.</p>
    <p>Defensive rating uses 70% individual defensive performance, 25% clean-sheet score and 5% own-goal discipline. It activates after three defensive-performance records.</p>
  </>;

  if (mobile) {
    const combined = category.key === "overall";
    const eligible = rows.filter(player => player.rank && player.ggRating != null);
    const ranked = combined ? eligible.length && !showUnrated ? eligible : rows : data?.[category.key] || [];
    const topPlayer = ranked.find(row => ownPlayer && String(row.playerId) === String(ownPlayer))
      || (combined ? rows.find(row => ownPlayer && String(row.playerId) === String(ownPlayer)) : null) || ranked[0];
    return <section className="tab-content ballers-leaders">
      <header className="ballers-screen-heading ballers-rank-title">
        <button type="button" className="ballers-back" onClick={onHome} aria-label="Back to Home">←</button>
        <h2 key={category.key}>{category.title}</h2>
        <details ref={options} className="ballers-ranking-options">
          <summary aria-label="Ranking options">☷</summary>
          <div className="ballers-ranking-menu">
            <div role="group" aria-label="Ranking categories">
              {mobileRankings.map(item => <button type="button" key={item.key} aria-pressed={category.key === item.key}
                onClick={() => { setCategory(item); options.current.open = false; }}>{item.title}</button>)}
            </div>
            {filters}
            {combined && eligible.length > 0 && eligible.length !== rows.length && <label>
              <input type="checkbox" checked={showUnrated} onChange={event => setShowUnrated(event.target.checked)} /> Show unrated players
            </label>}
            <div className="ballers-ranking-links">
              <button type="button" className="text-button" onClick={() => { options.current.open = false; onAwards(); }}>View Awards</button>
              <button type="button" className="text-button" onClick={() => { options.current.open = false; onHallOfFame(); }}>Hall of Fame</button>
            </div>
            <details><summary>How {brand.rating} works</summary>{ratingExplanation}</details>
          </div>
        </details>
      </header>
      {topPlayer && <div className="ballers-ranking-summary">
        <button type="button" className="ballers-ranking-person" onClick={() => onPlayer(topPlayer.playerId)}>
          {topPlayer.profileImage ? <img src={topPlayer.profileImage} alt="" />
            : <span className="ballers-rank-avatar" aria-hidden="true">{topPlayer.name?.charAt(0).toUpperCase()}</span>}
          <span><strong>{topPlayer.name}</strong><small>{topPlayer.matches} {topPlayer.matches === 1 ? "match" : "matches"}</small></span>
        </button>
        <div><strong>{rating(topPlayer[category.score])}</strong><small>{combined ? brand.rating : category.title}</small></div>
      </div>}
      <div className="ballers-ranking-scroll" key={category.key} aria-busy={updating}>
        {ranked.length ? <MobileRankings rows={ranked} onPlayer={onPlayer}
          ratingName={combined ? "Player rankings" : category.title} scoreKey={category.score} />
          : <Status loading={loading} error={error} empty="No eligible players yet." />}
      </div>
      {onProfile && <div className="ballers-ranking-footer"><button type="button" className="ballers-ranking-profile" onClick={onProfile}>
        <BallersIcon name="players" />Profile
      </button></div>}
    </section>;
  }

  return <section className="tab-content gg-leaderboard-view">
    <div className="page-title">
      <p className="eyebrow">{brand.monogram} RANKINGS</p>
      <h2>Leaderboard</h2>
      <p>Performance. Contribution. Results.</p>
    </div>
    {filters}

    {data ? <div className="gg-leaderboard-results" aria-busy={updating}>
      {podium.length > 0 ? <div className="gg-podium">
        {podium.map((player, index) => <article key={player.playerId} className={`card gg-place place-${index + 1}`}>
          <span>{["🥇", "🥈", "🥉"][index]} #{index + 1}</span>
          <PlayerButton player={player} onPlayer={onPlayer} />
          <strong className="gg-rating">{rating(player.ggRating)} <small>★</small></strong>
        </article>)}
      </div> : <Status empty={`No eligible rated players yet. ${clasico ? 3 : 5} matches, ratings, and 3 defensive records are needed for the full ${brand.rating}.`} />}
      {rankingTable}<div className="gg-two-column">
        {[["Best Offensive", data.offensive, "offensiveRating"], ["Best Defensive", data.defensive, "defensiveRating"]].map(([title, list, key]) =>
          <section className="card" key={key}><h3>{title}</h3>
            {list?.slice(0, 10).map(player => <div className="gg-ranking" key={player.playerId}>
              <PlayerButton player={player} onPlayer={onPlayer} />
              <span>{key === "offensiveRating" ? `${player.goals} G · ${player.assists} A · ${player.goalContributions} GC` :
                `${player.defensiveRatedMatches} DP · ${rating(player.defensivePerformanceAverage)} avg · ${player.defensiveCleanSheets} CS · ${Math.round(player.defensiveCleanSheetRate * 100)}% CS · ${player.defensiveOwnGoals} OG`}</span>
              <strong>{rating(player[key])}</strong>
            </div>)}
            {!list?.length && <p className="muted">No eligible players yet.</p>}
          </section>)}
      </div>
    </div> : <Status loading={loading} error={error} />}

    <div className="gg-two-column">{[["Player of the Month", monthly], ["Player of the Year", yearly]].map(([title, resource]) =>
      <section className="card" key={title}>
        <p className="eyebrow">CURRENT LEADER · {year} SEASON</p><h3>{title}</h3>
        {resource.data?.winner ? <>
          <PlayerButton player={{ ...resource.data.winner, playerId: resource.data.winner.player }} onPlayer={onPlayer} />
          <strong className="gg-rating">{rating(resource.data.winner.value)}</strong>
        </> : <p className="muted">No eligible rated player yet.</p>}
        <small>Finalized after the period ends.</small>
      </section>)}</div>
    <section className="card gg-awards-entry">
      <div><p className="eyebrow">AWARDS</p><h3>The GG honours</h3><p className="muted">Monthly recognition and historic seasons.</p></div>
      <button className="secondary-button" onClick={onAwards}>View Awards →</button>
    </section>
    <details className="card"><summary>How {brand.rating} works</summary>
      <p>40% average recorded match rating + 20% offensive rating + 20% defensive rating + 20% result score. Position does not add points. Votes never affect this rating.</p>
      <p>Defensive rating: 70% individual defensive performance + 25% clean-sheet score + 5% own-goal discipline. Win rate is not part of defensive rating. Three defensive-performance records are required before the defensive component becomes active.</p>
    </details>
  </section>;
}
