import { useEffect } from "react";
import { date } from "../../lib/format";
import { matchDateKey } from "../../lib/date";
import BallersIcon from "../ballers/BallersIcon";
import BallersAppFooter from "../ballers/BallersAppFooter";
import { TeamBadge } from "../ballers/FixtureSchedule";
import { fixtureDateLabel, upcomingFixtures } from "../clubs/clubPresentation";
import { MatchdayNews } from "../matchday/MatchdayEditorial";
import { scrollMatchdaySection } from "../matchday/scrollMatchdaySection";
import "./mobile-matchday-home.css";

const kickoffTime = new Intl.DateTimeFormat("en-IN", {
  hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata",
});

function FixtureWhen({ fixture }) {
  const kickoff = fixture.kickoffAt && new Date(fixture.kickoffAt);
  return <>
    <time dateTime={fixture.fixtureDate}>{fixtureDateLabel(fixture)}</time>
    {" "}<span className="bl-mobile-home-kickoff-time">
      <span aria-hidden="true">· </span>
      {kickoff && Number.isFinite(kickoff.getTime()) ? kickoffTime.format(kickoff) + " IST" : "Time to be agreed"}
    </span>
    {fixture.venue && <>{" "}<span className="bl-mobile-home-kickoff-venue">
      <span aria-hidden="true">· </span>{fixture.venue}
    </span></>}
  </>;
}

function MatchTeams({ names, clubs, score }) {
  const description = score ? `${names[0]} ${score[0]}, ${names[1]} ${score[1]}` : names.join(" versus ");
  const digits = score?.join("").length;
  return <div className="bl-mobile-home-scoreboard">
    <span className="bl-sr-only">{description}</span>
    {score ? <b className="bl-mobile-home-score" aria-hidden="true"
      data-wide-score={digits > 2 || undefined} data-long-score={digits > 4 || undefined}>
      {score[0]}<span className="bl-mobile-home-score-dash">–</span>{score[1]}
    </b> : <b className="bl-mobile-home-versus" aria-hidden="true">vs</b>}
    <div className="bl-mobile-home-teams" aria-hidden="true">
      {names.map((name, side) => <div className="bl-mobile-home-team" key={side}>
        <TeamBadge name={name} crest={clubs?.[side]?.logoUrl} side={side} />
        <span>{name}</span>
        {score && <span className="bl-mobile-home-team-score">{score[side]}</span>}
      </div>)}
    </div>
  </div>;
}

function HomeAction({ id, children, onClick }) {
  return <button className="bl-mobile-home-action" id={id} data-mobile-home-return={id ? "" : undefined}
    type="button" onClick={onClick}>
    {children}
  </button>;
}

function HomeRow({ id, icon, title, children, onClick }) {
  return <button type="button" className="bl-mobile-home-row" id={id} data-mobile-home-return={id ? "" : undefined}
    onClick={onClick}>
    <BallersIcon name={icon} />
    <span className="bl-mobile-home-row-copy"><strong>{title}</strong>{children && <span>{children}</span>}</span>
    <BallersIcon name="right" />
  </button>;
}

export default function MobileMatchdayHome({ header, brand, theme, jump, latest, loading, error, onRetry, fixtureData, organizer,
  onMatch, onFixture, onFixtures, onArchive, onRecord, onSquad, onCalendar, onCompare, onHome, news, companion, analytics, voteNotice }) {
  const [fixture] = upcomingFixtures(fixtureData.fixtures.data);
  const clubs = fixture && fixtureData.teamsFor(fixture);
  const fixtureNames = clubs?.map(club => club.name || "Club unavailable");
  const result = latest && [latest.teamA, latest.teamB];
  const resultClubs = latest && fixtureData.clubsForMatch(latest._id);
  const schedule = fixtureData.fixtures;

  useEffect(() => {
    if (!jump) return;
    const frame = requestAnimationFrame(() => scrollMatchdaySection(jump, true));
    return () => cancelAnimationFrame(frame);
  }, [jump]);

  return <div className="bl-mobile-home">
    <div className="bl-mobile-home-field">
      {header}
      <section className="bl-mobile-home-lead" data-result={Boolean(result) || undefined} aria-labelledby="journal-matchday-moment">
        {result ? <>
          <h1 id="journal-matchday-moment" tabIndex={-1}>Latest result</h1>
          <MatchTeams names={result.map(team => team.label)} clubs={resultClubs} score={result.map(team => team.score)} />
          <p><time dateTime={matchDateKey(latest.date)}>{date(latest.date)}</time> · Full time</p>
          <HomeAction id="mobile-home-result" onClick={() => onMatch(latest._id)}>View result</HomeAction>
        </> : fixture && !loading ? <>
          <h1 id="journal-matchday-moment" tabIndex={-1}>Next kickoff</h1>
          <MatchTeams names={fixtureNames} clubs={clubs} />
          <p><FixtureWhen fixture={fixture} /></p>
          <HomeAction id="mc-home-fixture" onClick={() => onFixture(fixture._id)}>View fixture</HomeAction>
        </> : <>
          <h1 id="journal-matchday-moment" tabIndex={-1}>Matchday</h1>
          {loading || schedule.loading ? <p role="status">Loading matches…</p>
            : error || schedule.error ? <>
              <p role="alert">Matchday is temporarily unavailable.</p>
              <HomeAction onClick={onRetry}>Try again</HomeAction>
            </> : <>
              <p>No results or confirmed fixtures yet.</p>
              <HomeAction onClick={organizer ? onRecord : onFixtures}>
                {organizer ? "Record a match" : "Browse fixtures"}
              </HomeAction>
            </>}
        </>}
      </section>
      {result && <div className="bl-mobile-home-kickoff">
        {fixture
          ? <HomeRow id="mc-home-fixture" title="Next kickoff" icon="calendar" onClick={() => onFixture(fixture._id)}>
            <FixtureWhen fixture={fixture} />
          </HomeRow>
          : <p className="bl-mobile-home-kickoff-status">
            {schedule.loading ? "Loading fixtures…" : schedule.error ? "Fixtures unavailable" : "No upcoming fixtures"}
          </p>}
      </div>}
    </div>

    <div className="bl-mobile-home-body">
      <p className="bl-mobile-home-vote-status" role="status">{voteNotice}</p>
      <section className="bl-mobile-home-rows" aria-label="Matchday shortcuts">
        <HomeRow title="Squad" icon="players" onClick={onSquad} />
        <HomeRow title="Calendar" icon="calendar" onClick={onCalendar} />
      </section>

      {companion && <section className="bl-mobile-home-companion" aria-label={brand.companion}>
        <div><h2>{brand.companion}</h2><p>Tap for a matchday tip</p></div>
        {companion}
      </section>}

      <section className="bl-mobile-home-more" aria-labelledby="journal-matchday-news">
        <h2 id="journal-matchday-news" tabIndex={-1}>Match reports</h2>
        <MatchdayNews {...news} onMatch={onMatch} compact />
      </section>
      <section className="bl-mobile-home-more" aria-labelledby="journal-recent-results">
        <h2 id="journal-recent-results" tabIndex={-1}>More from Matchday</h2>
        <HomeRow title="Match archive" icon="recap" onClick={onArchive} />
        <HomeRow title="Compare players" icon="leaderboard" onClick={onCompare} />
        {organizer && (result || fixture) && <HomeRow title="Record a match" icon="record" onClick={onRecord} />}
        <details className="bl-mobile-home-stats">
          <summary className="bl-mobile-home-row">
            <BallersIcon name="leaderboard" /><strong>Season and player stats</strong><BallersIcon name="down" />
          </summary>
          {analytics}
        </details>
      </section>
      <BallersAppFooter theme={theme} onArena={onHome} backLabel="Back to Matchday top" communityName={brand.name} />
    </div>
  </div>;
}
