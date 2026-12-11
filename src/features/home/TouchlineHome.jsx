import { useState } from "react";
import HomeAnalyticsHub from "../../components/HomeAnalyticsHub";
import { HighlightRail } from "./MobileHighlights";
import useResource from "../../components/useResource";
import { matchDateKey } from "../../lib/date";
import { date } from "../../lib/format";
import { useLiveRevision } from "../../lib/liveData";
import { fixtureDateLabel, upcomingFixtures } from "../clubs/clubPresentation";
import { useWorkspaceBrand } from "../communities/WorkspaceBrand.jsx";
import BallersIcon from "../ballers/BallersIcon";
import { Scoreboard } from "../matches/Scoreboard";
import nightPitch from "./night-pitch.webp";
import "./home.css";

function HomeLink({ icon, title, description, onClick, id }) {
  return <button type="button" className="mc-home-row mc-home-link" id={id} onClick={onClick}>
    <BallersIcon name={icon} />
    <span><strong>{title}</strong>{description && <small>{description}</small>}</span>
    <span className="mc-home-chevron" aria-hidden="true">›</span>
  </button>;
}

export default function TouchlineHome({
  latestMatch, latestTopScorer, players, loadingPlayers, playersError, matches, loadingMatches, archiveError,
  onRetryArchive, overview, news, newsLoading, newsError, onPlayer, onPlayers, onRecord, onMatch, onHighlight, analyticsPanel, onAnalyticsPanel,
  onFixtures, onFixture, onClubAction, onBallot, linkedPlayerId, refreshKey, fixtureData, showIllustration,
  savedVotes, voteNotice, active, leaderboard, embedded = false,
}) {
  const brand = useWorkspaceBrand();
  const [allNews, setAllNews] = useState(false);
  const [showTotals, setShowTotals] = useState(false);
  const votes = useResource(linkedPlayerId ? "/matches/pending-votes" : null, refreshKey).data;
  const pendingVote = votes?.find(match => !savedVotes?.has(String(match._id)));
  const clubRevision = useLiveRevision("clubs", "club-account");
  const clubHome = useResource(linkedPlayerId ? "/clubs/home" : null, clubRevision).data;
  const clubAction = clubHome?.nextAction;
  const needsClubAction = clubAction && !["all-clear", "match-today", "match-upcoming", "formation-admin-review"].includes(clubAction.type);
  const next = upcomingFixtures([...(clubHome?.todayMatches || []), ...(clubHome?.upcomingMatches || [])])[0]
    || upcomingFixtures(fixtureData.fixtures.data)[0];
  const teams = next && fixtureData.teamsFor(next);
  const isLatestStory = article => latestMatch && String(article.match?._id || article.match) === String(latestMatch._id);
  const stories = news.filter(article => !isLatestStory(article));

  return <section className="mc-home" data-home-current={active || undefined}>
    {!embedded && <div className="mc-home-heading">
      <p>{brand.founding ? "Club home" : brand.name}</p>
      <h1>Matchday</h1>
    </div>}
    <div className="mc-home-hero" data-journal-reveal={embedded ? "" : undefined}>
      {showIllustration && brand.founding && <img className="mc-home-pitch" src={nightPitch} width="898" height="345" alt="" />}
      <section className="mc-home-result" id={embedded ? "journal-matchday-moment" : undefined} tabIndex={embedded ? -1 : undefined} aria-label="Latest result">
        {latestMatch ? <>
          {embedded && <h2 className="bl-home-moment-title">{latestTopScorer?.goals > 1
            ? latestTopScorer.name + " scores " + latestTopScorer.goals + " goals"
            : "Matchday moment"}</h2>}
          <div className="mc-home-score-meta">
            <span className="mc-home-status">Full time</span>
            <time dateTime={matchDateKey(latestMatch.date)}>{date(latestMatch.date)}</time>
          </div>
          <Scoreboard match={latestMatch} pixel />
          <button className="mc-action mc-home-match-link" type="button"
            onClick={() => onMatch(latestMatch._id)}>Match details</button>
        </> : <div className="mc-home-no-result">
          <p role={archiveError ? "alert" : "status"}>{loadingMatches ? "Loading latest result…" : archiveError || "No matches recorded yet."}</p>
          {archiveError && <button type="button" className="secondary-button" onClick={onRetryArchive}>Retry loading matches</button>}
        </div>}
      </section>
    </div>
    <div className="mc-home-next" data-journal-reveal={embedded ? "" : undefined}>
      {pendingVote ? <section className="mc-home-row" aria-label="Pending vote">
        <BallersIcon name="trophy" />
        <div><strong>Player of the Match</strong><small>{pendingVote.name || "Pick your standout player."}</small></div>
        <button type="button" className="mc-action" aria-haspopup="dialog" onClick={() => onBallot(pendingVote._id)}>Vote</button>
      </section> : needsClubAction && <HomeLink icon="clubs" title={clubAction.title}
        description="Review Club action" onClick={() => onClubAction(clubAction)} />}
      {voteNotice && <p className="mc-home-vote-status" role="status">{voteNotice}</p>}
      <section className="mc-home-kickoff" aria-labelledby="mc-kickoff-title">
        <h2 id="mc-kickoff-title">Next kickoff</h2>
        <HomeLink icon="calendar" id="mc-home-fixture"
          title={teams ? teams.map(team => team.name || "Club unavailable").join(" vs ") : "Browse fixtures"}
          description={next ? fixtureDateLabel(next) : "See the fixture schedule"}
          onClick={() => next ? onFixture(next._id) : onFixtures()} />
      </section>
    </div>
    <HighlightRail latestMatch={latestMatch} matches={matches} news={news} newsLoading={newsLoading} newsError={newsError}
      loading={loadingMatches} error={archiveError} retry={onRetryArchive} onOpen={onHighlight} />
    <section className="mc-home-section" id={embedded ? "journal-matchday-news" : undefined}
      tabIndex={embedded ? -1 : undefined} data-journal-reveal={embedded ? "" : undefined}>
      <div className="mc-card-top"><h2>{brand.monogram} Desk</h2>{stories.length > 1 && <button className="text-button" type="button"
        onClick={() => setAllNews(value => !value)}>{allNews ? "Show less" : "More stories"}</button>}</div>
      {stories.slice(0, allNews ? undefined : 1).map(article => <article className="mc-story" key={article._id}>
        <h3>{article.headline}</h3>
        <button type="button" className="text-button" aria-haspopup="dialog"
          onClick={event => { event.currentTarget.focus({ preventScroll: true }); onHighlight("news", article._id); }}>Read article</button>
      </article>)}
      {newsError ? <p role="alert">{newsError} <button type="button" onClick={onRetryArchive}>Retry news</button></p> :
        !stories.length && <p className="muted" role="status">{newsLoading ? "Loading the football desk…" : "No more stories yet."}</p>}
    </section>
    <details className="mc-home-section" onToggle={event => setShowTotals(event.currentTarget.open)}>
      <summary>Season at a glance</summary>
      <HomeAnalyticsHub mobile active={active && (showTotals || Boolean(analyticsPanel))}
        controlledPanel={analyticsPanel} onPanelChange={onAnalyticsPanel}
        players={overview?.players ?? (!players.length && (loadingPlayers || playersError) ? "—" : players.length)}
        matches={overview?.matches ?? "—"} goals={overview?.goals ?? "—"}
        onPlayers={onPlayers} onRecord={onRecord} onPlayer={onPlayer} />
    </details>
    {embedded && leaderboard?.[0] && <section className="mc-home-section" data-journal-reveal="">
      <h2>Current Leader</h2>
      <HomeLink icon="trophy" title={leaderboard[0].name} description={leaderboard[0].goals + " goals · " + leaderboard[0].assists + " assists"}
        onClick={() => onPlayer(leaderboard[0].playerId)} />
    </section>}
    {!embedded && <div className="mc-browse">
      <button className="secondary-button" type="button" onClick={onRecord}>Browse results</button>
      <button className="secondary-button" type="button" onClick={onPlayers}>Browse players</button>
    </div>}
  </section>;
}
