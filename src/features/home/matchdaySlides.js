import { matchDateKey } from "../../lib/date.js";
import { effectiveMatchRating } from "../../../server/services/ratings/core.js";

// The archive is newest first. Stop at the first older UTC match day.
export function matchdaySlides(matches, leaderboard, complete = true) {
  const day = matchDateKey(matches[0]?.date);
  if (!day) return [];
  const slides = [];
  const leaders = new Map(leaderboard.map(row => [String(row.playerId), row]));
  let best;
  for (const match of matches) {
    if (matchDateKey(match.date) !== day) break;
    slides.push({ key: match._id, match, title: slides.length ? "Match result" : "Latest result" });
    for (const entry of match.participants || []) {
      const score = effectiveMatchRating(entry);
      const playerId = entry.player?._id ?? entry.player;
      const profile = leaders.get(String(playerId));
      const name = entry.player?.name || profile?.name;
      if (!name || !playerId || score == null || (best && best.score >= score)) continue;
      best = { playerId, name, score, profileImage: entry.player?.profileImage || profile?.profileImage };
    }
  }
  if (complete && best) slides.push({ key: "standout", title: "Day’s standout", player: best, day });
  // The unfiltered leaderboard is already in server rank order, including tie breaks.
  const ranked = [...leaders.values()].filter(row => row.playerId && row.name);
  const first = ranked.find(row => Number.isFinite(row.ggRating) && row.rank != null);
  if (first) slides.push({ key: "rating", title: "Highest rated", player: { ...first, score: first.ggRating } });
  for (const [key, title] of [["assists", "Top assisters"], ["goals", "Top scorers"]]) {
    const players = ranked.filter(row => Number.isFinite(row[key]) && row[key] > 0)
      .sort((a, b) => b[key] - a[key]).slice(0, 3);
    if (players.length) slides.push({ key, title, players });
  }
  return slides;
}
