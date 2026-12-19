import BallersIcon from "../ballers/BallersIcon";
import MobileSegments from "../ballers/MobileSegments";
import { FixtureGroups, MatchFixtureRow, MatchResultRows } from "./MobileMatchRows";
import "./mobile-matches.css";

export default function MobileMatches({
  route, onBrowse, results, fixtures, fixtureData, organizer, onMatch, onFixture, onBookings, calendar, clasico,
}) {
  const { section, club, season } = route;
  const resultsView = section === "results";
  const fixturesView = section === "fixtures";
  const calendarView = section === "calendar";
  const browse = view => onBrowse(view, { club, season });
  const clubOptions = [...fixtureData.clubs.values()];
  const [next, ...later] = fixtures.items;

  return <section className="bl-mobile-matches tab-content" aria-labelledby="bl-mobile-matches-title">
    <header className="bl-matches-heading">
      <h1 id="bl-mobile-matches-title">Matches</h1>
      {organizer && <button className="bl-matches-text-control" type="button" onClick={organizer.onRecord}>
        <BallersIcon name="record" /> Record match
      </button>}
    </header>
    {next && (fixturesView || resultsView) && <section className="bl-kickoff" aria-label="Next kickoff">
      <h2>Next kickoff</h2>
      <MatchFixtureRow fixture={next} teams={fixtureData.teamsFor(next)} onOpen={() => onFixture(next._id)} />
    </section>}
    <MobileSegments label="Matches views" value={section} onChange={browse}
      options={[["results", "Results"], ["fixtures", "Fixtures"], ["calendar", "Calendar"]]} />

    <div className="bl-matches-tools">
      {resultsView && <label>Season<select value={season}
        onChange={event => onBrowse("results", { club, season: event.target.value })}>
        <option value="">All seasons</option>
        {results.seasons.map(year => <option key={year}>{year}</option>)}
      </select></label>}
      {(resultsView || fixturesView) && (clubOptions.length > 0 || club) && <label>Club<select value={club || ""}
        onChange={event => onBrowse(section, { club: event.target.value, season })}>
        <option value="">All clubs</option>
        {club && !fixtureData.clubs.has(club) && <option value={club}>Selected club</option>}
        {clubOptions.map(item => <option key={item._id} value={item._id}>{item.name}</option>)}
      </select></label>}
    </div>

    {resultsView && <section aria-label="Results" className="bl-matches-collection">
      {results.error && <p role="alert" className="bl-matches-status">{results.error}</p>}
      {results.items.length > 0 && <MatchResultRows matches={results.items} clubsForMatch={fixtureData.clubsForMatch}
        onOpen={onMatch} onEdit={organizer?.onEdit} onDelete={organizer?.onDelete} />}
      {!results.items.length && !results.error && <p role="status" className="bl-matches-status">
        {results.loading ? "Loading matches…" : "No results for these filters."}
      </p>}
      {(results.error || results.hasMore) && <button type="button" className="bl-matches-text-control" disabled={results.loading}
        onClick={results.onMore}>{results.loading ? "Loading matches…" : results.error ? "Retry loading matches" : "Load more matches"}</button>}
    </section>}

    {fixturesView && <section className="bl-matches-collection" aria-labelledby="bl-confirmed-fixtures">
      <div className="bl-matches-subhead">
        <h2 id="bl-confirmed-fixtures" className={next && !later.length ? "sr-only" : undefined}>
          {later.length ? "Later fixtures" : "Confirmed fixtures"}
        </h2>
      </div>
      {fixtures.loading && <p role="status" className="bl-matches-status">Loading fixtures…</p>}
      {fixtures.error && <div><p role="alert" className="bl-matches-status">{fixtures.error}</p>
        <button type="button" className="bl-matches-text-control" onClick={fixtures.onRetry}>Retry fixtures</button>
      </div>}
      <FixtureGroups fixtures={later} teamsFor={fixtureData.teamsFor} onOpen={onFixture} />
      {!fixtures.items.length && !fixtures.loading && !fixtures.error && <div className="bl-matches-empty">
        <p>No confirmed fixtures yet.</p>
        <button type="button" className="bl-matches-text-control" onClick={() => browse("results")}>See recent results</button>
      </div>}
    </section>}

    <div hidden={!calendarView} data-no-tab-swipe>{calendar}</div>
    {section === "clasico" && clasico}

    <div className="bl-matches-secondary" role="group" aria-label="More match views">
      <button type="button" className="bl-matches-text-control" onClick={() => browse("votes")}>Player of the Match voting</button>
      <button type="button" className="bl-matches-text-control" aria-current={section === "clasico" ? "page" : undefined}
        onClick={() => browse("clasico")}>El Clásico</button>
      {onBookings && fixturesView && <button type="button" className="bl-matches-text-control" onClick={onBookings}>Club bookings</button>}
    </div>
  </section>;
}
