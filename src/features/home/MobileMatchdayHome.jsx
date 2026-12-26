import { HighlightRail, SectionHeader, StateCard } from "../ballers/MobileUI";
import { useEffect, useRef, useState } from "react";
import useResource from "../../components/useResource";
import MatchdayShowcase from "./MatchdayShowcase";
import MobileWorldEntrance from "./MobileWorldEntrance";
import MobileWrapped from "../wrapped/MobileWrapped";
import BallersIcon from "../ballers/BallersIcon";
import BallersAppFooter from "../ballers/BallersAppFooter";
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

function HomeAction({ children, onClick }) {
  return <button className="bl-mobile-home-action" type="button" onClick={onClick}>{children}</button>;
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

export default function MobileMatchdayHome({ header, brand, theme, jump, matches, leaderboard, onPlayer, selection, onSelect, active, complete, showcaseReady, loading, error, onRetry, fixtureData, organizer,
  onMatch, onFixture, onFixtures, onArchive, onRecord, onSquad, onRankings, onCalendar, onCompare, onHonours, onAwards, onHome, onBallot,
  news, worldEntrance, worldRevealed, onWorldOpen, analytics, analyticsOpen, wrappedScope, linkedPlayerId, refreshKey, savedVotes, voteNotice }) {
  const [fixture] = upcomingFixtures(fixtureData.fixtures.data);
  const clubs = fixture && fixtureData.teamsFor(fixture);
  const fixtureNames = clubs?.map(club => club.name || "Club unavailable");
  const schedule = fixtureData.fixtures;
  const votes = useResource(linkedPlayerId ? "/matches/pending-votes" : null, refreshKey);
  const vote = votes.data?.find(match => !savedVotes?.has(String(match._id)));
  const [statsOpened, setStatsOpened] = useState(false);
  const momentsRegion = useRef(null);


  useEffect(() => {
    if (jump) {
      const frame = requestAnimationFrame(() => scrollMatchdaySection(jump, true));
      return () => cancelAnimationFrame(frame);
    }
  }, [jump]);

  return <div className="bl-mobile-home">
    {header}
    <div className="bl-mobile-home-body">
      {matches.length ? <div className="bl-mobile-home-field">
        <MatchdayShowcase matches={matches} leaderboard={leaderboard} clubsForMatch={fixtureData.clubsForMatch}
          ratingName={brand.rating} onMatch={onMatch} onPlayer={onPlayer} active={active} selected={selection} onSelect={onSelect} complete={complete} ready={showcaseReady} />
      </div> : !fixture && <section className="bl-mobile-home-lead" aria-labelledby="journal-matchday-moment">
        <h1 id="journal-matchday-moment" tabIndex={-1}>Matchday</h1>
        {loading || schedule.loading ? <StateCard loading>Loading matches…</StateCard>
          : !error && !schedule.error && <>
            <p>No results or confirmed fixtures yet.</p>
            {!organizer && <HomeAction onClick={onFixtures}>Browse fixtures</HomeAction>}
          </>}
      </section>}
      {wrappedScope && <MobileWrapped key={wrappedScope} active={active} scope={wrappedScope} communityName={brand.name} />}
      <section className="bl-mobile-home-shortcuts" aria-label="Matchday shortcuts">
        {fixture && <div className="bl-next-match">
          <HomeShortcut id="mobile-home-next" title="Next match" icon="calendar" description="mobile-home-next-description"
            onClick={() => onFixture(fixture._id)} />
          <div id="mobile-home-next-description" className="bl-next-copy">
            <strong>{fixtureNames[0]} <span>vs</span> {fixtureNames[1]}</strong>
            <span><FixtureWhen fixture={fixture} /></span>
          </div>
          <BallersIcon name="right" />
        </div>}
        <HighlightRail label="Quick actions" className="bl-quick-actions" count={4}>
          <li><HomeShortcut id="mobile-home-squad" title="Squad" icon="players" onClick={onSquad} /></li>
          <li><HomeShortcut id="mobile-home-rankings" title="Rankings" icon="leaderboard" onClick={onRankings} /></li>
          <li><HomeShortcut id="mobile-home-calendar" title="Calendar" icon="calendar" onClick={onCalendar} /></li>
          <li><HomeShortcut id="mobile-home-compare" title="Compare players" icon="profile" onClick={onCompare} /></li>
        </HighlightRail>
      </section>
      {(error || schedule.error) && <StateCard error>
        {error ? "Could not refresh results." : "Could not refresh fixtures."}
        <HomeAction onClick={onRetry}>Try again</HomeAction>
      </StateCard>}
      {organizer && <HomeRow id="mobile-home-record" title="Record a match" icon="record" onClick={onRecord} />}
      <section ref={momentsRegion} className="bl-mobile-home-more" aria-labelledby="journal-matchday-news">
        <SectionHeader id="journal-matchday-news" tabIndex={-1}>Matchday moments</SectionHeader>
        <MatchdayNews {...news} onMatch={onMatch} compact />
      </section>

      <p className="bl-mobile-home-vote-status" role="status">{voteNotice}</p>
      {vote && <div className="bl-mobile-home-ballot">
        <HomeRow id="mobile-home-ballot" title="Vote for POTM" icon="trophy" onClick={() => onBallot(vote._id)}>
          {vote.name}
        </HomeRow>
      </div>}

      {worldEntrance && <MobileWorldEntrance active={active} theme={theme} momentsRegion={momentsRegion} revealed={worldRevealed} onOpen={onWorldOpen} />}
      <section className="bl-mobile-home-more" aria-labelledby="journal-recent-results">
        <SectionHeader id="journal-recent-results" tabIndex={-1}>More from Matchday</SectionHeader>
        <HomeRow title="Match archive" icon="recap" onClick={onArchive} />
        <HomeRow id="mobile-home-honours" title="Hall of Fame" icon="trophy" onClick={onHonours} />
        <HomeRow id="mobile-home-awards" title="Awards" icon="trophy" onClick={onAwards} />
        <HomeRow id="mobile-home-more-compare" title="Compare players" icon="profile" onClick={onCompare} />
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
