import { useEffect, useRef } from "react";
import useResource from "../../components/useResource";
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
    {fixture.venue ? " · " + fixture.venue : null}
  </>;
}

function MatchTeams({ names, clubs, score, descriptionId }) {
  const description = score ? `${names[0]} ${score[0]}, ${names[1]} ${score[1]}` : names.join(" versus ");
  return <div className="bl-mobile-home-scoreboard">
    <span className="bl-sr-only" id={descriptionId}>{description}</span>
    {score ? <b className="bl-mobile-home-score" aria-hidden="true" data-long-score={score.join("").length > 4 || undefined}>
      {score[0]}<span className="bl-mobile-home-score-dash">–</span>{score[1]}
    </b> : <b className="bl-mobile-home-versus" aria-hidden="true">vs</b>}
    <div className="bl-mobile-home-teams" aria-hidden="true">
      {names.map((name, side) => <div className="bl-mobile-home-team" key={side}>
        <TeamBadge name={name} crest={clubs?.[side]?.logoUrl} side={side} />
        <span>{name}</span>
      </div>)}
    </div>
  </div>;
}

function HomeAction({ id, children, onClick, score = false }) {
  return <button className="bl-mobile-home-action" id={id} data-mobile-home-return={id ? "" : undefined}
    aria-describedby={score ? "mobile-home-score-description" : undefined}
    data-home-score-action={score || undefined} type="button" onClick={event => {
      event.currentTarget.focus({ preventScroll: true });
      onClick();
    }}>
    {score ? <span className="bl-mobile-home-result-label">{children}</span> : children}
  </button>;
}

function HomeRow({ id, icon, title, children, onClick }) {
  return <button type="button" className="bl-mobile-home-row" id={id} data-mobile-home-return={id ? "" : undefined}
    onClick={event => { event.currentTarget.focus({ preventScroll: true }); onClick(); }}>
    <BallersIcon name={icon} /><span className="bl-mobile-home-row-copy">
      <strong>{title}</strong>{children && <span>{children}</span>}
    </span><BallersIcon name="right" />
  </button>;
}

function HomeShortcut({ id, icon, title, onClick, description }) {
  return <button type="button" className="bl-mobile-home-shortcut" id={id} data-mobile-home-return aria-describedby={description}
    onClick={event => { event.currentTarget.focus({ preventScroll: true }); onClick(); }}>
    <BallersIcon name={icon} /><span>{title}</span>
  </button>;
}

export default function MobileMatchdayHome({ header, brand, theme, jump, latest, loading, error, onRetry, fixtureData, organizer,
  onMatch, onFixture, onFixtures, onArchive, onRecord, onSquad, onRankings, onCalendar, onCompare, onHome, onBallot,
  news, companion, analytics, linkedPlayerId, refreshKey, savedVotes, voteNotice }) {
  const [fixture] = upcomingFixtures(fixtureData.fixtures.data);
  const clubs = fixture && fixtureData.teamsFor(fixture);
  const fixtureNames = clubs?.map(club => club.name || "Club unavailable");
  const result = latest && [latest.teamA, latest.teamB];
  const resultClubs = latest && fixtureData.clubsForMatch(latest._id);
  const schedule = fixtureData.fixtures;
  const votes = useResource(linkedPlayerId ? "/matches/pending-votes" : null, refreshKey);
  const vote = votes.data?.find(match => !savedVotes?.has(String(match._id)));
  const fixtureDescription = result ? "mobile-home-next-description" : undefined;
  const previousJump = useRef(null);

  useEffect(() => {
    if (jump === undefined || previousJump.current === jump) return;
    previousJump.current = jump;
    if (jump) {
      const frame = requestAnimationFrame(() => scrollMatchdaySection(jump, true));
      return () => cancelAnimationFrame(frame);
    }
  }, [jump]);

  return <div className="bl-mobile-home">
    <div className="bl-mobile-home-field">
      {header}
      <section className="bl-mobile-home-lead" aria-labelledby="journal-matchday-moment">
        {result ? <>
          <h1 id="journal-matchday-moment" tabIndex={-1}>Latest result</h1>
          <div className="bl-mobile-home-result-hit-area">
            <MatchTeams names={result.map(team => team.label)} clubs={resultClubs} score={result.map(team => team.score)}
              descriptionId="mobile-home-score-description" />
            <p><time dateTime={matchDateKey(latest.date)}>{date(latest.date)}</time> · Full time</p>
            <HomeAction id="mobile-home-result" score onClick={() => onMatch(latest._id)}>View result</HomeAction>
          </div>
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
    </div>

    <div className="bl-mobile-home-body">
      <section className="bl-mobile-home-shortcuts" aria-label="Matchday shortcuts">
        <HomeShortcut id="mobile-home-next" title="Next match" icon="calendar" description={fixtureDescription}
          onClick={fixture ? () => onFixture(fixture._id) : onFixtures} />
        <HomeShortcut id="mobile-home-squad" title="Squad" icon="players" onClick={onSquad} />
        <HomeShortcut id="mobile-home-rankings" title="Rankings" icon="leaderboard" onClick={onRankings} />
      </section>
      {fixtureDescription && <p id={fixtureDescription} className="bl-mobile-home-next-description">
        {fixture ? <FixtureWhen fixture={fixture} />
          : schedule.loading ? "Loading fixtures…" : schedule.error ? "Fixtures unavailable" : "No confirmed fixture"}
      </p>}
      <p className="bl-mobile-home-vote-status" role="status">{voteNotice}</p>
      {vote && <div className="bl-mobile-home-ballot">
        <HomeRow id="mobile-home-ballot" title="Vote for POTM" icon="trophy" onClick={() => onBallot(vote._id)}>
          {vote.name}
        </HomeRow>
      </div>}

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
        <HomeRow title="Calendar" icon="calendar" onClick={onCalendar} />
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
