import { HighlightRail, SectionHeader, StateCard } from "../ballers/MobileUI";
import { useEffect, useRef, useState } from "react";
import useResource from "../../components/useResource";
import { date } from "../../lib/format";
import { matchDateKey } from "../../lib/date";
import BallersIcon from "../ballers/BallersIcon";
import BallersAppFooter from "../ballers/BallersAppFooter";
import BroadcastScore from "../ballers/BroadcastScore";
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
  news, companion, analytics, analyticsOpen, linkedPlayerId, refreshKey, savedVotes, voteNotice }) {
  const [fixture] = upcomingFixtures(fixtureData.fixtures.data);
  const clubs = fixture && fixtureData.teamsFor(fixture);
  const fixtureNames = clubs?.map(club => club.name || "Club unavailable");
  const result = latest && [latest.teamA, latest.teamB];
  const resultClubs = latest && fixtureData.clubsForMatch(latest._id);
  const schedule = fixtureData.fixtures;
  const votes = useResource(linkedPlayerId ? "/matches/pending-votes" : null, refreshKey);
  const vote = votes.data?.find(match => !savedVotes?.has(String(match._id)));
  const fixtureDescription = result ? "mobile-home-next-description" : undefined;
  const [statsOpened, setStatsOpened] = useState(false);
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
    {header}
    <div className="bl-mobile-home-field">
      <section className="bl-mobile-home-lead" aria-labelledby="journal-matchday-moment">
        {result ? <>
          <h1 id="journal-matchday-moment" tabIndex={-1}>Latest result</h1>
          <div className="bl-mobile-home-result-hit-area">
            <BroadcastScore names={result.map(team => team.label)} clubs={resultClubs} score={result.map(team => team.score)} teams={result}
              descriptionId="mobile-home-score-description" />
            <p><time dateTime={matchDateKey(latest.date)}>{date(latest.date)}</time> · Full time</p>
            <HomeAction id="mobile-home-result" score onClick={() => onMatch(latest._id)}>View match</HomeAction>
          </div>
        </> : fixture && !loading ? <>
          <h1 id="journal-matchday-moment" tabIndex={-1}>Next kickoff</h1>
          <BroadcastScore names={fixtureNames} clubs={clubs} />
          <p><FixtureWhen fixture={fixture} /></p>
          <HomeAction id="mc-home-fixture" onClick={() => onFixture(fixture._id)}>View fixture</HomeAction>
        </> : <>
          <h1 id="journal-matchday-moment" tabIndex={-1}>Matchday</h1>
          {loading || schedule.loading ? <StateCard loading>Loading matches…</StateCard>
            : error || schedule.error ? <>
              <StateCard error>Matchday is temporarily unavailable.</StateCard>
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
        <div className="bl-next-match">
          <HomeShortcut id="mobile-home-next" title="Next match" icon="calendar" description={fixtureDescription}
            onClick={fixture ? () => onFixture(fixture._id) : onFixtures} />
          {fixtureDescription && <div id={fixtureDescription} className="bl-next-copy">
            {fixture ? <>
              <strong>{fixtureNames[0]} <span>vs</span> {fixtureNames[1]}</strong>
              <span><FixtureWhen fixture={fixture} /></span>
            </> : schedule.loading ? "Loading fixtures…" : schedule.error ? "Fixtures unavailable" : "No confirmed fixture"}
          </div>}
          <BallersIcon name="right" />
        </div>
        <HighlightRail label="Quick actions" className="bl-quick-actions" count={4}>
          <li><HomeShortcut id="mobile-home-squad" title="Squad" icon="players" onClick={onSquad} /></li>
          <li><HomeShortcut id="mobile-home-rankings" title="Rankings" icon="leaderboard" onClick={onRankings} /></li>
          <li><HomeShortcut id="mobile-home-calendar" title="Calendar" icon="calendar" onClick={onCalendar} /></li>
          <li><HomeShortcut id="mobile-home-compare" title="Compare players" icon="profile" onClick={onCompare} /></li>
        </HighlightRail>
      </section>
      {organizer && (result || fixture) && <HomeRow id="mobile-home-record" title="Record a match" icon="record" onClick={onRecord} />}
      <p className="bl-mobile-home-vote-status" role="status">{voteNotice}</p>
      {vote && <div className="bl-mobile-home-ballot">
        <HomeRow id="mobile-home-ballot" title="Vote for POTM" icon="trophy" onClick={() => onBallot(vote._id)}>
          {vote.name}
        </HomeRow>
      </div>}

      <section className="bl-mobile-home-more" aria-labelledby="journal-matchday-news">
        <SectionHeader id="journal-matchday-news" tabIndex={-1}>Matchday moments</SectionHeader>
        <MatchdayNews {...news} onMatch={onMatch} compact />
      </section>

      {companion && <section className="bl-mobile-home-companion" aria-label={brand.companion}>
        <div><h2>{brand.companion}</h2><p>Tap for a matchday tip</p></div>
        {companion}
      </section>}
      <section className="bl-mobile-home-more" aria-labelledby="journal-recent-results">
        <SectionHeader id="journal-recent-results" tabIndex={-1}>More from Matchday</SectionHeader>
        <HomeRow title="Match archive" icon="recap" onClick={onArchive} />
        <details className="bl-mobile-home-stats" onToggle={event => setStatsOpened(event.currentTarget.open)}>
          <summary className="bl-mobile-home-row">
            <BallersIcon name="leaderboard" /><strong>Season and player stats</strong><BallersIcon name="down" />
          </summary>
          {(statsOpened || analyticsOpen) && analytics}
        </details>
      </section>
      <BallersAppFooter theme={theme} onArena={onHome} backLabel="Back to Matchday top" communityName={brand.name} />
    </div>
  </div>;
}
