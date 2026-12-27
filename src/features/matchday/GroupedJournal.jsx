import BallersAvatar from "../ballers/BallersAvatar";
import { createPortal } from "react-dom";
import { useRef } from "react";
import BallersAppFooter from "../ballers/BallersAppFooter";
import BallersIcon from "../ballers/BallersIcon";
import useBallersMobile from "../ballers/useBallersMobile";
import { matchdayUrl } from "../../lib/matchdayRoutes";
import { Chapter, JournalLightLines } from "./MatchdayJournal";
import useJournalReveal from "./useJournalReveal";
import { workspaceSectionId } from "./groupedSections";
import ScrollGallery from "./ScrollGallery";
import "./grouped-journal.css";

export function GroupedChapters({ tab, sections, renderSection }) {
  return sections.map(({ key, title, label }) => <Chapter key={key} id={key} headingId={workspaceSectionId(tab, key)} name={title || label}>
    <div className="bl-grouped-chapter-content" data-journal-reveal="">{renderSection(key)}</div>
  </Chapter>);
}

export function GroupedPlayerRatings({ ratings, ratingName, onPlayer, filters = {}, onFilter }) {
  const { query = "", sort, descending, inspected } = filters;
  const columns = [["name", "Player"], ["ggRating", ratingName], ["offensiveRating", "Attack"], ["defensiveRating", "Defense"]];
  const visible = ratings.filter(row => !query || row.name?.toLowerCase().includes(query.trim().toLowerCase()));
  if (sort) visible.sort((a, b) => {
    if (a[sort] == null || b[sort] == null) return Number(a[sort] == null) - Number(b[sort] == null);
    const difference = sort === "name" ? a.name.localeCompare(b.name) : a[sort] - b[sort];
    return descending ? -difference : difference;
  });
  const featured = onFilter && (visible.find(row => row.playerId === inspected) || visible[0]);
  return <>
    {featured && <aside className="bl-player-scout" aria-label="Player ratings preview">
      <button type="button" data-player-origin="scout-preview" onClick={() => onPlayer(featured.playerId)}>
        <BallersAvatar player={featured} lazy />
        <strong>{featured.name}</strong>
        <span>{featured.position}</span>
        <b>{Number.isFinite(featured.ggRating) ? featured.ggRating.toFixed(2) : "—"}</b>
        <small>View profile →</small>
      </button>
    </aside>}
    {onFilter && <label className="bl-rating-search">Search ratings
      <input type="search" value={query} onChange={event => onFilter({ ...filters, query: event.target.value })} />
    </label>}
    <div className="gg-table-scroll bl-grouped-ratings">
    {ratings.length ? <table className="gg-table">
      <caption className="bl-sr-only">Recorded player ratings</caption>
      <thead><tr>{columns.map(([key, title]) =>
        <th scope="col" key={key} aria-sort={sort === key ? descending ? "descending" : "ascending" : undefined}>
          {onFilter ? <button type="button" onClick={() => onFilter({ ...filters, sort: key, descending: key === sort ? !descending : key !== "name" })}>
            {title}{sort === key && <span aria-hidden="true">{descending ? " ↓" : " ↑"}</span>}
          </button> : title}
        </th>)}</tr></thead>
      <tbody>{visible.map(player => <tr key={player.playerId}>
        <th scope="row">{onFilter && <button type="button" className="bl-scout-select"
          aria-label={`Preview ${player.name}`} aria-pressed={featured?.playerId === player.playerId}
          onClick={() => onFilter({ ...filters, inspected: player.playerId })}><BallersAvatar player={player} lazy /></button>}
          <button className="bl-editorial-link" data-player-origin={"rating-" + player.playerId} type="button" aria-label={`View ratings for ${player.name}`}
          onClick={() => onPlayer(player.playerId)}>{player.name}</button></th>
        {[player.ggRating, player.offensiveRating, player.defensiveRating].map((value, index) =>
          <td key={index}>{Number.isFinite(value) ? value.toFixed(2) : "—"}</td>)}
      </tr>)}</tbody>
    </table> : <p>No player ratings to show yet.</p>}
    </div>
    {query && !visible.length && <p role="status">No matching ratings.</p>}
  </>;
}

export function GroupedRankingHighlights({ ratings, onPlayer }) {
  const players = ratings.filter(player => player.rank && Number.isFinite(player.ggRating)).slice(0, 5);
  if (!players.length) return null;
  return <ScrollGallery active={players.length > 3}>
    <ol className="bl-grouped-ranking-strip" aria-label="Leading rated players">
      {players.map(player => <li key={player.playerId}>
        <button type="button" aria-label={`Open profile for ${player.name}`} onClick={() => onPlayer(player.playerId)}>
          <span className="bl-grouped-rank-number">#{player.rank}</span>
          {player.profileImage ? <img src={player.profileImage} width="78" height="78" alt="" loading="lazy" />
            : <span className="bl-grouped-rank-avatar" aria-hidden="true">{player.name.slice(0, 1)}</span>}
          <strong>{player.name}</strong><span>{player.ggRating.toFixed(2)}</span>
        </button>
      </li>)}
    </ol>
  </ScrollGallery>;
}

export default function GroupedJournal({ navigationTarget, title, tab, brand, theme, tools, sections = [], onNavigate, activeSection, polished, onBack, backLabel, children }) {
  const mobile = useBallersMobile();
  const journal = useRef(null);
  useJournalReveal(journal);

  const placeNavigation = links => navigationTarget ? createPortal(links, navigationTarget) : links;
  return <div className={`bl-matchday-journal bl-grouped-journal${polished ? " bl-mobile-ranking-squad" : ""}`} ref={journal} data-grouped-page={tab}>
    {!polished && <JournalLightLines />}
    <div className="bl-grouped-intro">
      {polished && <button className="bl-ranking-back" type="button" onClick={onBack} data-no-tab-swipe>
        <BallersIcon name="left" /> Back to {backLabel}
      </button>}
      {!polished && <p>{brand.name}</p>}
      <h1 id={`${tab}-group-top`} tabIndex={-1}>{title}</h1>
      {!mobile && tab === "honours" && <span className="bl-gallery-caption">Ballers Hall of Honours</span>}
      {polished && <p>{brand.name}</p>}
      {placeNavigation(<>
      {!!sections.length && <nav className="bl-grouped-index" aria-label={`${title} section links`} data-no-tab-swipe={polished ? "" : undefined}>
        {sections.map(({ key, label }) => {
          const destination = { tab, section: key };
          const shortLabel = !polished && tab === "rankings" && ({ offensive: "Offensive", defensive: "Defensive", votes: "POTM" })[key];
          return <a key={key} aria-current={!mobile && activeSection === key ? "location" : undefined} aria-label={shortLabel ? label : undefined} href={matchdayUrl(destination).href} onClick={event => {
            if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
            event.preventDefault();
            onNavigate(destination);
          }} onPointerMove={event => {
            if (event.pointerType !== "mouse") return;
            const bounds = event.currentTarget.getBoundingClientRect();
            event.currentTarget.style.setProperty("--group-card-x", `${event.clientX - bounds.left}px`);
            event.currentTarget.style.setProperty("--group-card-y", `${event.clientY - bounds.top}px`);
          }}>{shortLabel || label}<BallersIcon name="down" /></a>;
        })}
      </nav>}
      {tools}
      </>)}
    </div>
    {children}
    {!(polished && tab === "players") && <BallersAppFooter theme={theme} onArena={() => {
      document.getElementById(`${tab}-group-top`)?.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    }} backLabel={`Back to ${title} top`} />}
  </div>;
}
