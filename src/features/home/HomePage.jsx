import PlayerComparisons from '../../components/PlayerComparisons';
import HomeAnalyticsHub from '../../components/HomeAnalyticsHub';
import SectionHeading from '../../components/ui/SectionHeading';
import {formatDate} from '../../lib/date';
import {useWorkspaceBrand} from '../communities/WorkspaceBrand.jsx';
import {useState} from 'react';
import useResource from "../../components/useResource";
import { useLiveRevision } from "../../lib/liveData";
import { clubDateKey, fixtureDateLabel } from "../clubs/clubPresentation";

function MatchdayReminders({ refreshKey, onMatch, onFixtures }) {
  const votes = useResource("/matches/pending-votes", refreshKey).data;
  const clubRevision = useLiveRevision("clubs", "club-account");
  const clubs = useResource("/clubs/home", clubRevision).data;
  const vote = Array.isArray(votes) ? votes[0] : null;
  const today = clubDateKey();
  const fixture = [...(clubs?.todayMatches || []), ...(clubs?.upcomingMatches || [])]
    .find(match => match.status === "accepted" && match.source !== "unbooked" && match.fixtureDate >= today);
  return <>
    {vote && <div className="ballers-home-reminder"><span>Player of the Match vote open · {vote.name}</span>
      <button type="button" className="text-button" onClick={() => onMatch(vote._id)}>Open vote</button></div>}
    {fixture && <div className="ballers-home-reminder"><span>Your next Club fixture · {fixtureDateLabel(fixture)}</span>
      <button type="button" className="text-button" onClick={onFixtures}>View fixtures</button></div>}
  </>;
}

export default function HomePage({
  latestMatch,
  latestTopScorer,
  players,
  loadingPlayers,
  playersError,
  matches,
  loadingMatches,
  archiveError,
  onRetryArchive,
  overview,
  totalAllTimeGoals,
  news,
  newsLoading,
  leaderboard,
  onHallOfFame,
  onPlayer,
  onLeaderboard,
  onPlayers,
  onRecord,
  onOpenPlayer,
  mobile,
  onMatch,
  onHighlights,
  onFixtures,
  linked,
  refreshKey,
}) {
  const brand = useWorkspaceBrand();
  const [allNews, setAllNews] = useState(false);
  const leader = mobile ? leaderboard.find(player => player.rank === 1 && player.ggRating != null) : leaderboard[0];
  const Score = mobile ? "button" : "div";
  const analytics = <HomeAnalyticsHub mobile={mobile}
    players={!players.length && (loadingPlayers || playersError) ? "…" : players.length}
    matches={overview?.matches ?? ((loadingMatches || archiveError) && !matches.length ? "…" : matches.length)}
    goals={overview?.goals ?? ((loadingMatches || archiveError) && !matches.length ? "…" : totalAllTimeGoals)}
    onPlayers={onPlayers} onRecord={onRecord} onPlayer={onPlayer} />;
  const newsFeed = (
      <section className="home-section">
        <SectionHeading eyebrow={mobile ? undefined : `THE ${brand.monogram} DESK`} title="Latest News"
          action={mobile && news.length > 3 ? (allNews ? "Show fewer stories" : "See all news") : undefined}
          onAction={() => setAllNews(value => !value)} />

        {newsLoading ? (
          <div className="loading-panel">
            Loading the football desk...
          </div>
        ) : news.length === 0 ? (
          <div className="empty-state">
            <span>📰</span>
            <h3>No stories yet</h3>
            <p>
              Match reports will appear here as
              your football archive grows.
            </p>
          </div>
        ) : (
          <div className={"news-list" + (mobile && !allNews ? " ballers-feed-stack" : "")}>
            {news.slice(0, mobile && !allNews ? 3 : 6).map((article, index) => (
              <article className="news-card" key={article._id}>
                {mobile && index === 0
                  ? <img className="ballers-news-cover" loading="lazy" decoding="async"
                      src={article.featuredPlayer?.profileImage || "/ballers-entry.webp"} alt="" />
                  : <div className="news-icon">{article.icon || "⚽"}</div>}
                <div className="news-content">
                  <span className="news-type">
                    {article.generatedBy === "gemini"
                      ? `THE ${mobile ? brand.monogram : "GG"} DESK`
                      : "MATCH REPORT"}
                  </span>
                  <h3>{article.headline}</h3>
                  <p>{article.summary}</p>
                  <small>{formatDate(article.createdAt)}</small>
                  {mobile && article.match?._id && <button type="button" className="text-button"
                    onClick={() => onMatch(article.match._id)}>View match result</button>}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
  );
  return (
    <section className="tab-content home-page">
      <section className="home-hero">
        <p className="eyebrow">YOUR FOOTBALL JOURNAL</p>
        <h2 className="home-hero-title">Welcome to<br />{brand.name}</h2>
        <p className="home-intro">
          Matches, players, rankings and
          every part of your football story in one
          place.
        </p>
        <button className="gg-hall-entry secondary-button" onClick={onHallOfFame}>
          ★ Hall of Fame →
        </button>
      </section>

      <section className="home-feature-card">
        <div className="feature-label">⚡ MATCHDAY MOMENT</div>
        <h2>
          {latestMatch
            ? latestTopScorer && latestTopScorer.goals >= 4
              ? `${latestTopScorer.name} dominates with a ${latestTopScorer.goals}-goal haul.`
              : latestTopScorer && latestTopScorer.goals === 3
                ? `${latestTopScorer.name} lights up the match with a hat-trick.`
                : latestTopScorer && latestTopScorer.goals === 2
                  ? `${latestTopScorer.name} delivers a two-goal performance.`
                  : `${latestMatch.name} adds another chapter to the ${brand.monogram} story.`
            : loadingMatches ? "Loading the latest Matchday…"
              : archiveError ? "Matchday archive unavailable" : "Your football story starts here."}
        </h2>
        <p>
          {latestMatch
            ? `${latestTopScorer?.name || "The players"} ${latestTopScorer
                ? `recorded ${latestTopScorer.goals} goal${latestTopScorer.goals === 1 ? "" : "s"}`
                : "featured in the latest match"}.`
            : !loadingMatches && !archiveError && "Record your first match and the Matchday story will appear here."}
        </p>

        {!latestMatch && archiveError && <button type="button" className="secondary-button" onClick={onRetryArchive}>
          Retry Matchday data
        </button>}

        {latestMatch && (
          <Score className={mobile ? "feature-score ballers-home-score" : "feature-score"}
            {...(mobile ? { type: "button", onClick: () => onMatch(latestMatch._id), "aria-label": "Open latest match" } : {})}>
            <div>
              <span>{latestMatch.teamA?.label}</span>
              <strong>{latestMatch.teamA?.score}</strong>
            </div>
            <span>:</span>
            <div>
              <span>{latestMatch.teamB?.label}</span>
              <strong>{latestMatch.teamB?.score}</strong>
            </div>
          </Score>
        )}
        {mobile && linked && <MatchdayReminders refreshKey={refreshKey} onMatch={onMatch} onFixtures={onFixtures} />}
      </section>
      {analytics}
      {newsFeed}

      <PlayerComparisons
        players={players}
        playersLoading={loadingPlayers}
        playersError={playersError}
      />

      {(leader || onHighlights) && (
        <section className="home-section">
          <SectionHeading
            eyebrow={`${mobile ? brand.monogram : "GG"} RANKINGS`}
            title="Current Leader"
            action={onHighlights ? "Rankings" : "Leaderboard"}
            onAction={onLeaderboard}
          />

          {leader ? <button
            type="button"
            className="home-player-feature"
            onClick={() => {
              const player = players.find(
                (item) => String(item._id) === String(leader.playerId)
              );
              if (player) onOpenPlayer(player);
            }}
          >
            <div className="home-player-medal">🥇</div>
            <div>
              <span>CURRENT #1</span>
              <strong>{leader.name}</strong>
              <small>
                {leader.goals} goals · {leader.assists} assists
              </small>
            </div>
            <b>→</b>
          </button> : <p className="muted">A leader will appear once a player earns an eligible rating.</p>}
        </section>
      )}
      {onHighlights && <button className="ballers-home-highlights secondary-button" type="button" onClick={onHighlights}>
        {brand.founding ? "GG" : brand.name} Highlights <span aria-hidden="true">↗</span>
      </button>}
    </section>
  );
}
