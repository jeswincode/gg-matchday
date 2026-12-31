import { useState } from "react";
import { rating, date } from "../../lib/format";
import useResource from "../../components/useResource";
import BallersIcon from "../ballers/BallersIcon";

const attributeLabels = { pace: "Pace", shooting: "Shooting", passing: "Passing", dribbling: "Dribbling", defending: "Defending", physical: "Physical" };
const filters = [["all", "All matches"], ["football", "Football"], ["clubs", "Clubs"]];

// Persisted classification is authoritative. Older records may carry their
// linked club fixture; do not infer club membership from arbitrary match names.
const dossierClubMatch = match => match.classification ? match.classification.clubMatch === true : Boolean(match.clubFixtureId);
const dossierMatches = (matches, filter) => matches.filter(match =>
  filter === "all" || (filter === "clubs" ? dossierClubMatch(match) : !dossierClubMatch(match)));

export function DossierAttributes({ attributes, loading, error, onRefresh }) {
  const ready = Boolean(attributes?.evidence) && !error && !loading;
  return <section className="bl-dossier-panel bl-dossier-attributes" aria-labelledby="bl-dossier-attributes">
    <div className="bl-dossier-heading"><div><p className="eyebrow">Match-derived</p><h3 id="bl-dossier-attributes">Attributes &amp; OVR</h3></div>
      <button type="button" className="bl-dossier-link" onClick={onRefresh} disabled={loading}>{loading ? "Calculating…" : "Refresh"}<BallersIcon name="right"/></button>
    </div>
    {error ? <p role="alert">{error}</p> : loading ? <p role="status">Calculating from Match Record history…</p> : !ready ? <p className="muted">Player attributes are unavailable.</p> : <>
      <div className="bl-dossier-bars">
        {Object.entries(attributeLabels).map(([key,label]) => {
          const value = attributes.attributes?.[key];
          return <div key={key} className="bl-dossier-bar">
            <span>{label}</span><div aria-hidden="true"><i style={{ width: Number.isFinite(value) ? Math.max(0, Math.min(99, value)) / 99 * 100 + "%" : "0%" }}/></div>
            <strong>{Number.isFinite(value) ? value : "—"}</strong>
          </div>;
        })}
      </div>
      <p className="bl-dossier-evidence">From {attributes.evidence.matchesAnalyzed} Match Record matches · <span>{attributes.sampleStage || "Unrated"}</span>. OVR is match-derived.</p>
    </>}
  </section>;
}

export function DossierPerformance({ seasons = [], ratingName }) {
  const [selected, setSelected] = useState(null);
  // The season record is the latest available one, not a guessed current-year
  // total. This remains useful on January 1 before any new matches occur.
  const item = seasons.find(row => String(row.year) === selected) || seasons[0];
  return <section className="bl-dossier-panel bl-dossier-performance" aria-labelledby="bl-dossier-performance">
    <div className="bl-dossier-heading"><div><p className="eyebrow">Performance</p><h3 id="bl-dossier-performance">{item ? item.year + " season" : "Season stats"}</h3></div>
      {seasons.length > 1 && <label className="bl-dossier-season-select"><span className="sr-only">Performance season</span><select value={item ? String(item.year) : ""} onChange={event => setSelected(event.target.value)}>{seasons.map(row => <option key={row.year} value={row.year}>{row.year}</option>)}</select></label>}
    </div>
    <div className="bl-dossier-performance-grid">
      <div className="bl-dossier-rating"><strong>{rating(item?.ggRating)}</strong><span>{ratingName}</span></div>
      <dl>{[["Appearances", item?.matches], ["Goals", item?.goals], ["Assists", item?.assists]].map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value ?? "—"}</dd></div>)}</dl>
    </div>
  </section>;
}

export function DossierMatchHistory({ playerId, matches, total, refreshKey, onMatch }) {
  const [filter, setFilter] = useState("all");
  const [expanded, setExpanded] = useState(false);
  const moreAvailable = Number.isFinite(total) ? total > matches.length : matches.length >= 20;
  const wantsFullHistory = moreAvailable && (expanded || filter !== "all");
  const full = useResource(wantsFullHistory ? "/stats/player/" + playerId + "?historyLimit=all" : null, refreshKey);
  const records = full.data?.matches || matches;
  const sorted = [...records].sort((a, b) => new Date(b.date) - new Date(a.date) || new Date(b.createdAt || 0) - new Date(a.createdAt || 0) || String(b._id).localeCompare(String(a._id)));
  const filtered = dossierMatches(sorted, filter);
  const shown = expanded ? filtered : filtered.slice(0, 4);
  return <section className="bl-dossier-panel bl-dossier-history" aria-labelledby="bl-dossier-history">
    <div className="bl-dossier-heading"><div><p className="eyebrow">Match record</p><h3 id="bl-dossier-history">Match history</h3></div>
      {(moreAvailable || filtered.length > 4 || expanded) && <button type="button" className="bl-dossier-link" aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>{expanded ? "Show less" : "View all"}<BallersIcon name={expanded ? "up" : "right"}/></button>}
    </div>
    <div className="bl-dossier-filters" role="group" aria-label="Match history filter" data-no-tab-swipe>{filters.map(([id,label]) => <button type="button" key={id} aria-pressed={filter === id} onClick={() => setFilter(id)}>{label}</button>)}</div>
    {wantsFullHistory && full.loading && <p role="status">Loading full match history…</p>}
    {wantsFullHistory && full.error && <p role="alert">Could not load full history. Showing available matches. {full.error}</p>}
    <ul>{shown.map(match => <li key={match._id}><button type="button" className="bl-dossier-match" onClick={() => onMatch(match._id)}>
      <span className="bl-dossier-match-icon"><BallersIcon name={dossierClubMatch(match) ? "clubs" : "football"}/></span>
      <span className="bl-dossier-match-name"><strong>{match.name || [match.teamA?.label, match.teamB?.label].filter(Boolean).join(" vs ") || "Football match"}</strong><small>{date(match.date)}</small></span>
      <b>{match.teamA?.score ?? "—"}–{match.teamB?.score ?? "—"}</b><BallersIcon name="right"/>
    </button></li>)}</ul>
    {!shown.length && !full.loading && <p className="muted">{filter === "all" ? "No matches recorded yet." : "No matches in this filter."}</p>}
    {expanded && filtered.length > 4 && <button type="button" className="bl-dossier-link bl-dossier-history-collapse" onClick={() => setExpanded(false)}>Show less<BallersIcon name="up"/></button>}
    {!expanded && filtered.length > 4 && <p className="bl-dossier-evidence">Showing {shown.length} of {wantsFullHistory && !full.data ? "available" : filter === "all" && moreAvailable ? total : filtered.length} matches</p>}
  </section>;
}

