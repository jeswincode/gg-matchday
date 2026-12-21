import { useState } from "react";
import Modal from "../../components/Modal";
import useResource from "../../components/useResource";
import { date } from "../../lib/format";
import BallersIcon from "../ballers/BallersIcon";

const categories = [
  ["all", "All", null], ["recent", "Recent Match", "calendar"], ["potm", "POTM", "trophy"],
  ["featured", "Best Matchday", "recap"], ["news", "News", "recap"],
];

function winnerFor(match) {
  return match?.votingClosed && match.motmWinner
    ? match.participants?.find(({ player }) => String(player?._id || player) === String(match.motmWinner?._id || match.motmWinner))
    : null;
}

function featuredMatch(matches) {
  return matches.slice(0, 8).reduce((best, match) =>
    !best || match.teamA.score + match.teamB.score > best.teamA.score + best.teamB.score ? match : best, null);
}

export function HighlightRail({ latestMatch, matches, news, newsLoading, newsError, loading, error, retry, onOpen }) {
  const [category, setCategory] = useState("all");
  const spotlight = matches.find(match => match.votingClosed && match.motmWinner);
  const featured = featuredMatch(matches);
  const cards = [
    latestMatch && { type: "recent", id: latestMatch._id, heading: "Recent Match", subheading: latestMatch.name },
    spotlight && { type: "potm", id: spotlight._id, heading: "Player of the Match", subheading: winnerFor(spotlight)?.player?.name || spotlight.name },
    featured && { type: "featured", id: featured._id, heading: "Best Matchday", subheading: featured.name },
    news[0] && { type: "news", id: news[0]._id, heading: "News", subheading: news[0].headline },
  ].filter(Boolean);
  const visible = cards.filter(card => category === "all" || card.type === category);
  const categoryLoading = category === "news" ? newsLoading : loading;
  const categoryError = category === "news" ? newsError : error;

  return <section className="mc-home-highlights" aria-labelledby="mc-highlights-title">
    <h2 id="mc-highlights-title">Highlights</h2>
    <div className="mc-tabs mc-pill-rail" role="group" aria-label="Highlight categories" data-no-tab-swipe>
      {categories.map(([value, label]) => <button key={value} type="button" aria-pressed={category === value}
        onClick={() => setCategory(value)}>{label}</button>)}
    </div>
    {visible.map(({ type, id, heading, subheading }) => <button key={type} type="button" className="mc-home-row mc-home-link"
      aria-haspopup="dialog" onClick={event => { event.currentTarget.focus({ preventScroll: true }); onOpen(type, id); }}>
      <BallersIcon name={categories.find(([value]) => value === type)[2]} />
      <span><strong>{heading}</strong><small>{subheading}</small></span>
      <span className="mc-home-chevron" aria-hidden="true">›</span>
    </button>)}
    {categoryLoading && !visible.length && <p role="status">Loading highlights…</p>}
    {categoryError && !visible.length && <div role="alert"><p>{categoryError}</p>
      <button type="button" className="secondary-button" onClick={retry}>Retry highlights</button></div>}
    {!categoryLoading && !categoryError && !visible.length && <p className="muted" role="status">
      {category === "potm" ? "No published Player of the Match in the recent archive." :
        category === "news" ? "No articles yet." : "No recorded match highlights yet."}
    </p>}
  </section>;
}

export default function MobileHighlights({ highlight, fullStory, news, newsLoading, newsError, refreshKey, onClose, onMatch, onPlayer }) {
  const [type, id] = highlight.split(":");
  const [retry, setRetry] = useState(0);
  const resource = useResource(type === "news" ? null : "/matches/" + id, refreshKey + ":" + retry);
  const { match, voting } = resource.data || {};
  const article = type === "news" ? news.find(item => String(item._id) === id) : null;
  const participant = type === "potm" ? winnerFor(match) : null;
  const winnerId = participant?.player?._id || participant?.player;
  const winnerStats = winnerId && voting?.counts.find(row => String(row.playerId) === String(winnerId));
  const title = type === "potm" ? "Player of the Match" : categories.find(([value]) => value === type)[1];
  const story = match && news.find(item => String(item.match?._id || item.match) === id);
  const articleMatchId = article?.match?._id || article?.match;

  const reading = fullStory && type === "news";
  return <Modal title={reading && article?.headline || title} showBrand={false} closeLabel="Close highlights" closeIcon="Close" onClose={onClose} className={reading ? "bl-story-page" : ""} bottomSheet={!reading}>
    {type === "news" ? article ? <article className="mc-quick-summary">
      {!reading && <h3>{article.headline}</h3>}
      {article.createdAt && <p className="muted">{date(article.createdAt)}</p>}
      {reading ? <p style={{ whiteSpace: "pre-wrap" }}>{article.body || article.summary}</p> : <p>{article.summary}</p>}
      {articleMatchId && <button type="button" className="mc-action" onClick={() => onMatch(articleMatchId)}>View match result</button>}
    </article> : <p role={newsError ? "alert" : "status"}>{newsError || (newsLoading ? "Loading article…" : "Article unavailable.")}</p>
      : resource.loading ? <p role="status">Loading match…</p>
        : resource.error ? <><p role="alert">{resource.error}</p>
          <button type="button" className="secondary-button" onClick={() => setRetry(value => value + 1)}>Retry match</button></>
          : match && <section className="mc-quick-summary">
            <p className="muted">{date(match.date)}</p>
            <h3>{type === "potm" ? participant?.player?.name || winnerStats?.name || "No published winner" : match.name}</h3>
            {type === "potm" ? <>
              {winnerId && <p>Finalized winner · {match.name}</p>}
              {winnerStats && <dl className="mc-quick-stats">
                <div><dt>Votes</dt><dd>{winnerStats.count}</dd></div>
                <div><dt>Goals</dt><dd>{winnerStats.goals}</dd></div>
                {winnerStats.rating >= 0 && <div><dt>Rating</dt><dd>{winnerStats.rating.toFixed(2)}</dd></div>}
              </dl>}
              {winnerId && <button type="button" className="mc-action" onClick={() => onPlayer(winnerId)}>View player profile</button>}
            </> : <>
              <p className="mc-quick-score">{match.teamA.label} <b>{match.teamA.score}–{match.teamB.score}</b> {match.teamB.label}</p>
              {story && <p>{story.summary}</p>}
              {type === "featured" && <dl className="mc-quick-stats">
                <div><dt>Goals</dt><dd>{match.teamA.score + match.teamB.score}</dd></div>
                <div><dt>Assists</dt><dd>{match.events.filter(event => event.type === "assist").length}</dd></div>
              </dl>}
            </>}
            <button type="button" className={winnerId ? "secondary-button" : "mc-action"}
              onClick={() => onMatch(match._id, type === "featured" ? "recap" : null)}>Match details</button>
          </section>}
  </Modal>;
}
