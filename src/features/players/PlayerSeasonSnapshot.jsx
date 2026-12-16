import { rating } from "../../lib/format";

export default function PlayerSeasonSnapshot({ titleId, season, ratingName, loading, error }) {
  return <section className="bl-profile-season" aria-labelledby={titleId}>
    <h3 id={titleId}>{season ? season.year + " season" : "Season stats"}</h3>
    {loading && <p role="status">Loading player statistics…</p>}
    {error && <p role="alert">{error}</p>}
    <dl>
      <div><dt>{ratingName}</dt><dd>{rating(season?.ggRating)}</dd></div>
      <div><dt>Appearances</dt><dd>{season?.matches ?? "—"}</dd></div>
      <div><dt>Goals</dt><dd>{season?.goals ?? "—"}</dd></div>
      <div><dt>Assists</dt><dd>{season?.assists ?? "—"}</dd></div>
    </dl>
  </section>;
}
