import { useSeasonCalendar } from "../lib/useSeasonCalendar.js";
import { DirectorySearch, FilterSheet } from "../features/ballers/MobileUI";
import { useState } from "react";
import MobileSegments from "../features/ballers/MobileSegments";
import useResource from "./useResource";
import { PlayerButton, Status } from "./common";
import { useWorkspaceBrand } from "../features/communities/WorkspaceBrand.jsx";
import { rating } from "../lib/format";
import BallersAvatar from "../features/ballers/BallersAvatar";
import BallersIcon from "../features/ballers/BallersIcon";
import { workspaceSectionId } from "../features/matchday/groupedSections";
import "./mobile-rankings.css";

const positions = ["Attackers", "Midfielders", "Defenders", "Goalkeepers"];
const columns = ["Rank", "Player", "Position", "MP", "W", "D", "L", "G", "A", "CS"];
const statKeys = ["matches", "wins", "draws", "losses", "goals", "assists", "cleanSheets"];
const sortKeys = ["rank", "name", "position", ...statKeys, "ggRating"];
const metrics = ["Rank", "Player", "Position", "Matches played", "Wins", "Draws", "Losses", "Goals", "Assists", "Clean sheets"];

function orderRows(rows, sort) {
  if (!sort) return rows;
  const { key, descending } = sort;
  const value = player => key === "position" ? player.position || player.preferredPositions?.join(" / ") : player[key];
  return [...rows].sort((a, b) => {
    const left = value(a), right = value(b);
    if (left == null || right == null) return Number(left == null) - Number(right == null);
    const difference = typeof left === "string" ? left.localeCompare(right) : left - right;
    return descending ? -difference : difference;
  });
}

const mobileRankings = [
  { key: "overall", title: "Rankings", label: "Overall", score: "ggRating" },
  { key: "offensive", title: "Best Offensive", label: "Attack", score: "offensiveRating" },
  { key: "defensive", title: "Best Defensive", label: "Defense", score: "defensiveRating" },
];

function ratingStatus(player) {
  if (player.matches < player.minimumMatches) return `${player.matches}/${player.minimumMatches} matches`;
  if (player.defensiveRatedMatches < player.minimumDefensiveMatches) return `${player.defensiveRatedMatches}/${player.minimumDefensiveMatches} defensive records`;
  return "Unrated";
}

function Podium({ rows, score, onPlayer, desktop = false }) {
  const leaders = rows.slice(0, 3).filter(row => row[score] != null && (score !== "ggRating" || row.rank));
  if (!leaders.length) return null;
  return <ol className={desktop ? "bl-rostrum" : "bl-podium"} aria-label="Leading players">
    {leaders.map((player, index) => <li key={player.playerId} data-player-origin={desktop ? "podium-" + score + "-" + player.playerId : undefined}>
      <button type="button" onClick={() => onPlayer(player.playerId)}>
        <BallersAvatar player={player} />
        <span>{player.name}</span>
        <strong>{rating(player[score])}</strong>
        <b>{score === "ggRating" ? player.rank : index + 1}</b>
      </button>
    </li>)}
  </ol>;
}

function MobileRankings({ rows, onPlayer, ratingName, scoreKey = "ggRating", polished, desktopCategory }) {
  return <section className={polished ? "bl-ranking-list" : "ballers-rank-list"} aria-label={ratingName}>
    <ol>
      {rows.map((player, index) => {
        const rank = scoreKey === "ggRating" ? player.rank : index + 1;
        return <li key={player.playerId} data-player-origin={desktopCategory ? desktopCategory + "-" + player.playerId : undefined} data-leader={rank === 1 || undefined} data-top-rank={polished && rank > 0 && rank <= 3 || undefined}>
        <button type="button" onClick={() => onPlayer(player.playerId)}>
          <span className="ballers-rank-number">
            <span className="sr-only">{rank ? "Rank " : "Unranked"}</span>
            <span aria-hidden={!rank}>{rank || "—"}</span>
          </span>
          <BallersAvatar player={player} lazy />
          <span className="ballers-rank-player">
            <strong>{player.name}</strong>
            <small>{player.position || player.preferredPositions?.join(" / ") || (player.matches != null ? `${player.matches} matches` : "")}</small>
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

export default function Leaderboard({
  onPlayer, onAwards, view, mobile, ownPlayer, refreshKey, enabled = true, embedded = false,
  polished, visible, onCategory, onNavigate, desktopFilters, onDesktopFilters,
}) {
  const brand = useWorkspaceBrand();
  const [localFilters, setLocalFilters] = useState({});
  const preferences = desktopFilters || localFilters;
  const { period: selectedPeriod, position = "", clasico = false, search = "" } = preferences;
  const updateFilter = (name, value) => (onDesktopFilters || setLocalFilters)({ ...preferences, [name]: value });
  const setClasico = value => updateFilter("clasico", value);
  const category = mobileRankings.find(item => item.key === view) || mobileRankings[0];
  const [showUnrated, setShowUnrated] = useState(false);
  const { year, month } = useSeasonCalendar();
  const history = useResource(enabled ? "/stats/award-history" : null, `${refreshKey}:${year}:${month}`);
  const period = selectedPeriod ?? String(year);
  const query = new URLSearchParams();
  if (period !== "all") query.set("year", period === "month" ? year : period);
  if (period === "month") query.set("month", month);
  if (position) query.set("position", position);
  if (clasico) query.set("clasico", "true");

  const path = query.size ? `/stats/leaderboard?${query}` : "/stats/leaderboard";
  const { data, error, loading } = useResource(enabled ? path : null, refreshKey, { keepPreviousData: true });
  const monthly = useResource(mobile || !enabled || embedded ? null : `/stats/awards?year=${year}&month=${month}`, refreshKey);
  const yearly = useResource(mobile || !enabled || embedded ? null : `/stats/awards?year=${year}`, refreshKey);
  const noMatches = !loading && data?.hasMatches === false && !clasico;
  const periodEmpty = noMatches ? "No matches played yet" : "No eligible players yet.";
  const rows = noMatches ? [] : data?.leaderboard || [];
  const podium = rows.filter(player => player.ggRating !== null).slice(0, 3);
  const updating = loading && Boolean(data);
  const matchingRows = search.trim() ? rows.filter(row => row.name?.toLowerCase().includes(search.trim().toLowerCase())) : rows;
  const sort = onDesktopFilters && preferences.sort;
  const rankingTable = <div className="gg-table-scroll gg-leaderboard-table-scroll" data-summary={onDesktopFilters && !preferences.expanded ? "" : undefined}>
    <table className="gg-table gg-leaderboard-table">
      <caption className="sr-only">Player ranking statistics</caption>
      <thead><tr>{[...columns, brand.rating].map((label, index) => {
        if (!onDesktopFilters) return <th key={label}>{label}</th>;
        const key = sortKeys[index];
        const current = (sort?.key || "rank") === key;
        return <th key={key} scope="col" aria-sort={current ? sort?.descending ? "descending" : "ascending" : undefined}>
          <button type="button" aria-label={"Sort by " + (metrics[index] || brand.rating)}
            onClick={() => updateFilter("sort", { key, descending: current ? !sort?.descending : index > 2 })}>
            {onDesktopFilters && !preferences.expanded ? key === "rank" ? "#" : key === "ggRating" ? "Rating" : label : label}{current && <span aria-hidden="true">{sort?.descending ? " ↓" : " ↑"}</span>}
          </button>
        </th>;
      })}</tr></thead>
      <tbody>{orderRows(matchingRows, sort).map(player => <tr key={player.playerId} data-player-origin={onDesktopFilters ? "overall-" + player.playerId : undefined}>
        <td>{player.rank || "—"}</td><td>{onDesktopFilters && <BallersAvatar player={player} lazy />}<PlayerButton player={onDesktopFilters ? { ...player, profileImage: undefined } : player} onPlayer={onPlayer} /></td>
        <td>{player.position || player.preferredPositions?.join(" / ") || "—"}</td>
        {statKeys.map(key => <td key={key}>{player[key]}</td>)}
        <td><strong>{rating(player.ggRating)}</strong>{player.ggRating === null && <small>{ratingStatus(player)}</small>}</td>
      </tr>)}</tbody>
    </table>
  </div>;

  const filters = <div className={polished ? "bl-ranking-filters" : "gg-filters gg-ranking-filters"}
      role="group" aria-label="Leaderboard filters" data-companion-surface="ranking-filters">
      <label>{polished || onDesktopFilters ? "Season" : "Period"}<select value={period} onChange={event => updateFilter("period", event.target.value)}>
        <option value="all">All Time</option><option value="month">Current Month</option>
        {[...new Set([year, ...(history.data?.years || [])])].map(season => <option key={season} value={season}>
          {season === year ? (polished ? "Current" : "Current Season") : `${season} Season`}
        </option>)}
      </select></label>
      <label>Position<select value={position} onChange={event => updateFilter("position", event.target.value)}>
        <option value="">{mobile ? "Any position" : "Overall"}</option>
        {positions.map(label => <option key={label} value={label.toLowerCase()}>{label}</option>)}
      </select></label>
      {!polished && <label className="gg-check"><input type="checkbox" checked={clasico} onChange={event => setClasico(event.target.checked)} /> El Clásico only</label>}
      {onDesktopFilters && view === "overall" && <label>Find player<input type="search" data-player-origin="ranking-search" value={search}
        onChange={event => updateFilter("search", event.target.value)}
        onKeyDown={event => { if (event.key === "Enter" && matchingRows.length === 1) onPlayer(matchingRows[0].playerId); }} /></label>}
      {onDesktopFilters && view === "overall" && <button type="button" className="bl-table-mode" aria-pressed={!!preferences.expanded}
        onClick={() => onDesktopFilters({ ...preferences, expanded: !preferences.expanded, sort: preferences.expanded && (statKeys.includes(sort?.key) || sort?.key === "position") ? undefined : sort })}>Full stats</button>}
      {!polished && updating && <span className="gg-ranking-pending" role="status">Updating rankings…</span>}
    </div>;

  const ratingExplanation = <>
    <p>40% average recorded match rating + 20% offensive rating + 20% defensive rating + 20% result score. Position does not add points. Votes never affect this rating.</p>
    <p>Defensive rating uses 70% individual defensive performance, 25% clean-sheet score and 5% own-goal discipline. It activates after three defensive-performance records.</p>
  </>;

  if (mobile) {
    const combined = category.key === "overall";
    const eligible = rows.filter(player => player.rank && player.ggRating != null);
    const ranked = combined ? eligible.length && !showUnrated ? eligible : rows : (noMatches ? [] : data?.[category.key]) || [];
    const categoryTitle = combined ? "Player rankings" : category.key === "offensive" ? "Attack rankings" : "Defense rankings";
    if (polished) {
      const ratingLabel = combined ? brand.rating : category.key === "offensive" ? "Attack rating" : "Defence rating";
      const canShowUnrated = combined && eligible.length > 0 && eligible.length !== rows.length;
      return <section className="bl-mobile-rankings tab-content" aria-label="Rankings">
        <header className="bl-page-heading">
          <h1 id={visible ? workspaceSectionId("rankings", category.key) : undefined} tabIndex={-1}>Rankings</h1>
          <button type="button" className="bl-squad-link" onClick={() => onNavigate({ tab: "players" })}>
            <BallersIcon name="players" /> Squad
          </button>
        </header>
        <Podium rows={ranked} score={category.score} onPlayer={onPlayer} />
        <div className="bl-ranking-shortcuts" role="group" aria-label="More rankings" data-no-tab-swipe>
          <button type="button" onClick={() => onNavigate({ tab: "players", action: "compare" })}>Compare players</button>
          <button type="button" onClick={() => onNavigate({ tab: "rankings", section: "awards" })}>Awards</button>
          <button type="button" onClick={() => onNavigate({ tab: "rankings", section: "honours" })}>Hall of Fame</button>
        </div>
        <MobileSegments label="Ranking categories" value={category.key} onChange={onCategory}
          options={mobileRankings.map(item => [item.key, item.key === "defensive" ? "Defence" : item.label])} />
        {filters}
        <div className="bl-ranking-help">
          <FilterSheet id="bl-rankings-filters" active={clasico || (combined && showUnrated)}>
            <label><input type="checkbox" checked={clasico} onChange={event => setClasico(event.target.checked)} /> El Clásico only</label>
            {canShowUnrated && <label>
              <input type="checkbox" checked={showUnrated} onChange={event => setShowUnrated(event.target.checked)} /> Show unrated players
            </label>}
          </FilterSheet>
          <h2 className="sr-only">{categoryTitle}</h2>
          <details className="bl-ranking-explanation">
            <summary>How {brand.rating} works</summary>
            {ratingExplanation}
          </details>
        </div>
        {visible && <DirectorySearch id="bl-search-ranked" data-mobile-ranking-return label="Find player"
          items={ranked.map(row => ({ id: row.playerId, name: row.name, note: row.position }))}
          onOpen={onPlayer} />}
        <div className="bl-ranking-columns" aria-hidden="true"><span>Rank</span><span>Player</span><span>{ratingLabel}</span></div>
        {updating && <span className="sr-only" role="status">Updating rankings…</span>}
        <div aria-busy={updating}>
          {ranked.length ? <MobileRankings polished rows={ranked} onPlayer={onPlayer} ratingName={ratingLabel} scoreKey={category.score} />
            : <Status loading={loading} error={error} empty={periodEmpty} />}
        </div>
      </section>;
    }
    const topPlayer = ranked.find(row => ownPlayer && String(row.playerId) === String(ownPlayer))
      || (combined ? rows.find(row => ownPlayer && String(row.playerId) === String(ownPlayer)) : null) || ranked[0];
    return <section className="tab-content ballers-leaders">
      <div className="ballers-rank-controls">
        <header className="ballers-screen-heading ballers-rank-title">
          <h2>{categoryTitle}</h2>
          <details className="ballers-ranking-options">
            <summary>Filters</summary>
            <div className="ballers-ranking-menu">
              {filters}
              {combined && eligible.length > 0 && eligible.length !== rows.length && <label>
                <input type="checkbox" checked={showUnrated} onChange={event => setShowUnrated(event.target.checked)} /> Show unrated players
              </label>}
            </div>
          </details>
        </header>
      </div>
      {topPlayer && <div className="ballers-ranking-summary">
        <button type="button" className="ballers-ranking-person" onClick={() => onPlayer(topPlayer.playerId)}>
          <BallersAvatar player={topPlayer} />
          <span><strong>{topPlayer.name}</strong><small>{topPlayer.matches} {topPlayer.matches === 1 ? "match" : "matches"}</small></span>
        </button>
        <div><strong>{rating(topPlayer[category.score])}</strong><small>{combined ? brand.rating : category.title}</small></div>
      </div>}
      <div className="ballers-ranking-scroll" key={category.key} aria-busy={updating}>
        <details className="mc-ratings-note"><summary>How {brand.rating} works</summary>{ratingExplanation}</details>
        {ranked.length ? <MobileRankings rows={ranked} onPlayer={onPlayer}
          ratingName={combined ? "Player rankings" : category.title} scoreKey={category.score} />
          : <Status loading={loading} error={error} empty={periodEmpty} />}
      </div>
    </section>;
  }

  // Desktop journal: the artwork, filters and data have independent layout
  // regions. The phone branch above is intentionally unchanged.
  if (onDesktopFilters) {
    const overall = category.key === "overall";
    const leaders = overall ? rows : noMatches ? [] : data?.[category.key] || [];
    const stage = !noMatches && leaders.slice(0, 3).some(row => row[category.score] != null && (!overall || row.rank));
    const expanded = overall && !!preferences.expanded;
    return <section className="bl-desktop-ranking" aria-label={category.title}
      data-desktop-ranked={stage && !expanded || undefined} data-expanded={expanded || undefined}>
      {stage && !expanded && <div className="bl-desktop-ranking-stage">
        <Podium rows={leaders} score={category.score} onPlayer={onPlayer} desktop />
      </div>}
      <div className="bl-desktop-ranking-data">
        {filters}
        <div className="bl-desktop-ranking-list" aria-busy={updating}>
          {overall && search.trim() && <p role="status">{matchingRows.length ? `${matchingRows.length} matching ${matchingRows.length === 1 ? "player" : "players"}` : "No matching players."}</p>}
          {data && !noMatches ? overall ? rankingTable : leaders.length
            ? <MobileRankings rows={leaders} desktopCategory={view} onPlayer={onPlayer} ratingName={category.title} scoreKey={category.score} />
            : <Status empty={periodEmpty} /> : <Status loading={loading} error={error} empty={periodEmpty} />}
        </div>
        {overall && <details className="bl-desktop-rating-explanation"><summary>How {brand.rating} works</summary>{ratingExplanation}</details>}
      </div>
    </section>;
  }

  if (!mobile && !["overall", undefined].includes(view)) {
    const leaders = noMatches ? [] : data?.[category.key];
    return <section className="bl-rank-detail" aria-label={category.title}>
      {filters}
      {leaders?.length ? <div className={onDesktopFilters ? "gg-leaderboard-results" : undefined}>
        {onDesktopFilters && <Podium rows={leaders} score={category.score} onPlayer={onPlayer} desktop />}
        <MobileRankings rows={leaders} desktopCategory={onDesktopFilters && view} onPlayer={onPlayer} ratingName={category.title} scoreKey={category.score} />
      </div>
        : <Status loading={loading} error={error} empty={periodEmpty} />}
    </section>;
  }

  return <section className="tab-content gg-leaderboard-view">
    {!embedded && <div className="page-title">
      <p className="eyebrow">{brand.monogram} RANKINGS</p>
      <h2>Leaderboard</h2>
      <p>Performance. Contribution. Results.</p>
    </div>}
    {filters}

    {onDesktopFilters && search.trim() && <p role="status">{matchingRows.length ? `${matchingRows.length} matching ${matchingRows.length === 1 ? "player" : "players"}` : "No matching players."}</p>}
    {data ? <div className="gg-leaderboard-results" aria-busy={updating}>
      {onDesktopFilters && !noMatches && <Podium rows={rows} score={category.score} onPlayer={onPlayer} desktop />}
      {!embedded && (podium.length > 0 ? <div className="gg-podium">
        {podium.map((player, index) => <article key={player.playerId} className={`card gg-place place-${index + 1}`}>
          <span>{["🥇", "🥈", "🥉"][index]} #{index + 1}</span>
          <PlayerButton player={player} onPlayer={onPlayer} />
          <strong className="gg-rating">{rating(player.ggRating)} <small>★</small></strong>
        </article>)}
      </div> : <Status empty={noMatches ? periodEmpty : `No eligible rated players yet. ${clasico ? 3 : 5} matches, ratings, and 3 defensive records are needed for the full ${brand.rating}.`} />)}
      {noMatches ? embedded && <Status empty={periodEmpty} /> : rankingTable}{!embedded && <div className="gg-two-column">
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
      </div>}
    </div> : <Status loading={loading} error={error} />}

    {!embedded && <><div className="gg-two-column">{[["Player of the Month", monthly], ["Player of the Year", yearly]].map(([title, resource]) =>
      <section className="card" key={title}>
        <p className="eyebrow">CURRENT LEADER · {year} SEASON</p><h3>{title}</h3>
        {resource.data?.winner ? <>
          <PlayerButton player={{ ...resource.data.winner, playerId: resource.data.winner.player }} onPlayer={onPlayer} />
          <strong className="gg-rating">{rating(resource.data.winner.value)}</strong>
        </> : <p className="muted">{title === "Player of the Month" && resource.data?.insufficientMatches ? "Not enough matches played this month" : "No eligible rated player yet."}</p>}
        <small>Finalized after the period ends.</small>
      </section>)}</div>
    <section className="card gg-awards-entry">
      <div><p className="eyebrow">AWARDS</p><h3>The GG honours</h3><p className="muted">Monthly recognition and historic seasons.</p></div>
      <button className="secondary-button" onClick={onAwards}>View Awards →</button>
    </section></>}
    <details className="card"><summary>How {brand.rating} works</summary>
      <p>40% average recorded match rating + 20% offensive rating + 20% defensive rating + 20% result score. Position does not add points. Votes never affect this rating.</p>
      <p>Defensive rating: 70% individual defensive performance + 25% clean-sheet score + 5% own-goal discipline. Win rate is not part of defensive rating. Three defensive-performance records are required before the defensive component becomes active.</p>
    </details>
  </section>;
}
