import { useState } from "react";
import HomeAnalyticsHub from "../../components/HomeAnalyticsHub";
import useResource from "../../components/useResource";
import { formatDate } from "../../lib/date";
import { rating } from "../../lib/format";
import { useLiveRevision } from "../../lib/liveData";
import { clubDateKey, upcomingFixtures } from "../clubs/clubPresentation";
import { useWorkspaceBrand } from "../communities/WorkspaceBrand.jsx";
import { FixtureCard } from "../ballers/FixtureSchedule";
import { Scoreboard } from "../matches/Scoreboard";
import { Gaffer } from "../matchday/MatchdayShell";

export default function HomePage({
  latestMatch, latestTopScorer, players, loadingPlayers, playersError, matches, loadingMatches, archiveError,
  onRetryArchive, overview, totalAllTimeGoals, news, newsLoading, onPlayer, onLeaderboard, onPlayers,
  onRecord, onMatch, onHighlights, onFixtures, onFixture, onClubAction, linked, refreshKey, fixtureData, showGaffer,
}) {
  const brand = useWorkspaceBrand();
  const [allNews, setAllNews] = useState(false);
  const season = clubDateKey().slice(0, 4);
  const rankings = useResource("/stats/leaderboard?year=" + season, refreshKey);
  const leaders = (rankings.data?.leaderboard || []).filter(player => player.rank && player.ggRating != null).slice(0, 3);
  const votes = useResource(linked ? "/matches/pending-votes" : null, refreshKey).data;
  const clubRevision = useLiveRevision("clubs", "club-account");
  const clubHome = useResource(linked ? "/clubs/home" : null, clubRevision).data;
  const clubAction = clubHome?.nextAction;
  const needsClubAction = clubAction && !["match-today", "match-upcoming", "formation-admin-review"].includes(clubAction.type);
  const memberFixture = upcomingFixtures([...(clubHome?.todayMatches || []), ...(clubHome?.upcomingMatches || [])])[0];
  const next = upcomingFixtures(fixtureData.fixtures.data)[0];
  const isLatestStory = article => latestMatch && String(article.match?._id || article.match) === String(latestMatch._id);
  const matchStory = news.find(isLatestStory);
  const stories = news.filter(article => !isLatestStory(article));
  return <section className="mc-home">
    <div className="mc-page-heading"><h1>Match centre</h1><span>{season} season</span></div>
    <section className="mc-scoreboard" aria-labelledby="latest-result">
      <div className="mc-card-top">
        <h2 id="latest-result">Latest result</h2>
        {latestMatch && <span className="mc-status">Full time</span>}
      </div>
      {latestMatch ? <>
        <p className="mc-match-date">{formatDate(latestMatch.date)} · {latestMatch.name}</p>
        <Scoreboard match={latestMatch} clubs={fixtureData.clubsForMatch(latestMatch._id)} />
        {matchStory ? <details className="mc-match-moment"><summary><strong>Matchday Moment</strong> {matchStory.headline}</summary><p>{matchStory.summary}</p></details>
          : latestTopScorer && <p className="mc-match-moment"><strong>Matchday Moment</strong> {latestTopScorer.name} scored {latestTopScorer.goals} {latestTopScorer.goals === 1 ? "goal" : "goals"}.</p>}
        <button className="mc-action" type="button" onClick={() => onMatch(latestMatch._id)}>View match <span aria-hidden="true">→</span></button>
      </> : <p role={archiveError ? "alert" : "status"}>{loadingMatches ? "Loading latest result…" : archiveError || "No matches recorded yet."}</p>}
      {!latestMatch && archiveError && <button type="button" className="secondary-button" onClick={onRetryArchive}>Retry loading matches</button>}
    </section>
    {next && <section className="mc-home-section">
      <div className="mc-card-top"><h2>Next fixture</h2><button className="text-button" type="button" onClick={onFixtures}>All fixtures</button></div>
      <FixtureCard fixture={next} teams={fixtureData.teamsFor(next)} onOpen={() => onFixture(next._id)} />
    </section>}
    <section className="mc-home-section">
      <div className="mc-card-top"><h2>Season leaders</h2><button className="text-button" type="button" onClick={onLeaderboard}>Rankings</button></div>
      {leaders.length ? <ol className="mc-leaders">{leaders.map(player => <li key={player.playerId}>
        <button type="button" onClick={() => onPlayer(player.playerId)}>
          <span>{player.rank}</span><strong>{player.name}</strong><span aria-label={brand.rating}>{rating(player.ggRating)}</span>
        </button>
      </li>)}</ol> : <p className="muted" role={rankings.error ? "alert" : undefined}>{rankings.error || (rankings.loading ? "Loading rankings…" : "Season rankings appear when players have enough recorded matches.")}</p>}
    </section>
    <section className="mc-home-section">
      <div className="mc-card-top"><h2>{brand.monogram} Desk</h2>{stories.length > 1 && <button className="text-button" type="button"
        onClick={() => setAllNews(value => !value)}>{allNews ? "Show less" : "More stories"}</button>}</div>
      {stories.slice(0, allNews ? undefined : 1).map(article => <article className="mc-story" key={article._id}>
        <h3>{article.headline}</h3><p>{article.summary}</p>
        {article.match?._id && <button type="button" className="text-button" onClick={() => onMatch(article.match._id)}>View match result</button>}
      </article>)}
      {!stories.length && <p className="muted">{newsLoading ? "Loading the football desk…" : "No more stories yet."}</p>}
    </section>
    {showGaffer && <Gaffer><strong>Gaffer</strong><p>Welcome to the touchline.</p></Gaffer>}
    {(votes?.[0] || memberFixture || needsClubAction) && <section className="mc-home-section">
      <h2>Your matchday</h2>
      {votes?.[0] && <button className="secondary-button" type="button" onClick={() => onMatch(votes[0]._id)}>Open Player of the Match vote</button>}
      {memberFixture && <button className="secondary-button" type="button" onClick={() => onFixture(memberFixture._id)}>View your next Club fixture</button>}
      {needsClubAction && <div className="ballers-home-reminder">
        <span>{clubAction.title}</span><button type="button" className="text-button" onClick={() => onClubAction(clubAction)}>Review Club action</button>
      </div>}
    </section>}
    <details className="mc-home-section">
      <summary>Matchday totals</summary>
      <HomeAnalyticsHub players={!players.length && (loadingPlayers || playersError) ? "…" : players.length}
        matches={overview?.matches ?? matches.length} goals={overview?.goals ?? totalAllTimeGoals}
        onPlayers={onPlayers} onRecord={onRecord} onPlayer={onPlayer} />
    </details>
    <div className="mc-browse">
      <button className="secondary-button" type="button" onClick={onRecord}>Browse results</button>
      <button className="secondary-button" type="button" onClick={onPlayers}>Browse players</button>
      {onHighlights && <button className="secondary-button" type="button" onClick={onHighlights}>Matchday highlights</button>}
    </div>
  </section>;
}
