import { SEASON_TIME_ZONE, seasonMonth } from "../../shared/seasonCalendar.js";
import { WRAPPED_YEAR } from "../../shared/wrappedRelease.js";
import {
  buildStatistics, findBestTeammate, getMatchScores, id, inPeriod, isClasico, sortOverall,
  sortGoldenBoot, sortPlaymaker,
} from "./statistics.js";
import { effectiveMatchRating } from "./ratings/index.js";
import { buildWrappedCinematic } from "./wrappedCinematic.js";

export const ANNUAL_AWARD_LABELS = {
  player: "Player of the Year",
  offensive: "Best Offensive Player",
  defensive: "Best Defensive Player",
  "golden-boot": "Golden Boot",
  "assist-leader": "Assist Leader",
  clasico: "El Clásico Player of the Season",
};

const months = new Intl.DateTimeFormat("en-GB", { month: "long", timeZone: SEASON_TIME_ZONE });
const dates = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: SEASON_TIME_ZONE });
const rounded = number => number == null ? null : Number(number.toFixed(2));
const plural = (count, singular, multiple = singular + "s") => `${count} ${count === 1 ? singular : multiple}`;
const scoreline = match => `${match.scoreA}–${match.scoreB}`;
const resultTitle = match => `${match.teamA} vs ${match.teamB} · ${dates.format(new Date(match.date))}`;
const chronological = (a, b) => +new Date(a.date) - +new Date(b.date) ||
  +new Date(a.createdAt || 0) - +new Date(b.createdAt || 0) || id(a).localeCompare(id(b));

function matchSummary(match) {
  const scores = getMatchScores(match);
  if (!Number.isFinite(scores.teamA) || !Number.isFinite(scores.teamB)) throw new Error("Invalid historical score.");
  return {
    matchId: id(match), date: new Date(match.date).toISOString(),
    name: match.name || "Football Match",
    teamA: match.teamA?.label || "Team A", teamB: match.teamB?.label || "Team B",
    scoreA: scores.teamA, scoreB: scores.teamB,
  };
}

function bestBy(items, metric) {
  // The chronological input supplies an explicit, stable tie-breaker.
  return items.reduce((best, item) => !best || metric(item) > metric(best) ? item : best, null);
}

function awardValue(award) {
  if (award.metric === "goals") return plural(award.value, "goal");
  if (award.metric === "assists") return plural(award.value, "assist");
  return String(award.value);
}

function recognizedAwards(awards, year) {
  return Object.keys(ANNUAL_AWARD_LABELS).flatMap(type => {
    const award = awards.find(row => row.type === type && Number(row.year) === year &&
      row.month == null && row.player && row.playerName && Number.isFinite(row.value));
    return award ? [{
      type, title: ANNUAL_AWARD_LABELS[type], playerId: id(award.player),
      playerName: award.playerName, metric: award.metric, value: award.value,
    }] : [];
  });
}

function lead(row, metric) {
  return row ? { playerId: row.playerId, name: row.name, value: rounded(row[metric]) } : null;
}

export function buildWrappedRecap({
  year = WRAPPED_YEAR, players, matches, awards = [], playerId = null, legacyClubMatchIds = [], clubDataComplete = true, preview = false,
}) {
  // The source is already workspace-scoped, and the calendar filter is
  // repeated here so purely computed recaps cannot accidentally include Jan 1.
  const period = inPeriod(matches, year).sort(chronological);
  const summaries = period.map(matchSummary);
  const stats = buildStatistics(players, period);
  const participantIds = new Set();
  const monthCounts = new Map();
  const legacyClubs = new Set(legacyClubMatchIds.map(String));
  let clubs = 0, clasico = 0, dual = 0, clasicoGoals = 0;
  for (const [index, match] of period.entries()) {
    const summary = summaries[index];
    for (const part of match.participants || []) {
      if (part.player && ["A", "B"].includes(part.team)) participantIds.add(id(part.player));
    }
    const month = seasonMonth(match.date);
    monthCounts.set(month, (monthCounts.get(month) || 0) + 1);
    const club = match.classification ? match.classification.clubMatch === true : legacyClubs.has(id(match));
    const rivalry = isClasico(match);
    if (club) clubs++;
    if (rivalry) {
      clasico++;
      clasicoGoals += summary.scoreA + summary.scoreB;
    }
    if (club && rivalry) dual++;
  }

  const bestMonth = [...monthCounts.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
  const busiestMonth = bestMonth ? {
    month: bestMonth[0], name: months.format(new Date(Date.UTC(year, bestMonth[0] - 1, 15))),
    matches: bestMonth[1],
  } : null;
  const highestScoringMatch = bestBy(summaries, match => match.scoreA + match.scoreB);
  const biggestWin = bestBy(summaries.filter(match => match.scoreA !== match.scoreB),
    match => Math.abs(match.scoreA - match.scoreB));
  // The ordinary caller supplies only persisted awards; the authorized
  // preview supplies in-memory selections and must mark every honour.
  const finalizedAwards = recognizedAwards(awards, year);
  const rated = [...stats].filter(row => row.ggRating !== null).sort(sortOverall)[0];
  const eligible = stats.filter(row => row.eligible);
  const topScorer = [...eligible].filter(row => row.goals > 0).sort(sortGoldenBoot)[0];
  const topAssister = [...eligible].filter(row => row.assists > 0).sort(sortPlaymaker)[0];
  const community = {
    matches: period.length,
    players: participantIds.size,
    goals: summaries.reduce((sum, match) => sum + match.scoreA + match.scoreB, 0),
    clubMatches: clubDataComplete ? clubs : null,
    clasicoMatches: clasico,
    dualMatches: clubDataComplete ? dual : null,
    clasicoGoals,
    highestScoringMatch,
    biggestWin,
    busiestMonth,
    leaders: {
      overall: lead(rated, "ggRating"),
      goals: lead(topScorer, "goals"),
      assists: lead(topAssister, "assists"),
    },
    awards: finalizedAwards.map(award => preview ? { ...award, provisional: true } : award),
  };

  const self = playerId == null ? null : stats.find(row => row.playerId === String(playerId));
  let personal = null;
  let partner = null;
  if (self) {
    const performances = period.flatMap((match, index) => {
      const participant = (match.participants || []).find(part => id(part.player) === self.playerId);
      if (!participant) return [];
      const rating = effectiveMatchRating(participant);
      if (rating === null) return [];
      return [{ ...summaries[index], rating: rounded(rating) }];
    });
    const bestMatch = bestBy(performances, match => match.rating);
    partner = self.matches ? findBestTeammate(players, period, self.playerId) : null;
    personal = {
      playerId: self.playerId, name: self.name, matches: self.matches,
      wins: self.wins, draws: self.draws, losses: self.losses, goals: self.goals,
      assists: self.assists, cleanSheets: self.cleanSheets,
      ggRating: rounded(self.ggRating), averageRating: rounded(self.averageRating),
      bestMatch,
      bestTeammate: partner ? {
        name: partner.name, matchesTogether: partner.sharedMatches,
        winsTogether: partner.winsTogether, winRate: rounded(100 * partner.winRate),
      } : null,
      potm: period.filter(match => match.votingClosed && id(match.motmWinner) === self.playerId).length,
      awards: finalizedAwards.filter(award => award.playerId === self.playerId).map(award => preview ? { ...award, provisional: true } : award),
    };
  }

  const slides = [];
  const add = (key, scope, eyebrow, title, value, detail) =>
    slides.push({ id: key, scope, eyebrow, title, value: String(value), detail });
  const comm = (key, eyebrow, title, value, detail) => add(key, "community", eyebrow, title, value, detail);
  const own = (key, eyebrow, title, value, detail) => add(key, "personal", eyebrow, title, value, detail);

  comm("season", `${year} · YOUR COMMUNITY`, "A year under the lights", community.matches,
    community.matches ? plural(community.matches, "recorded match") + ` in ${year}.` : "No matches were recorded this season.");
  if (community.matches) {
    comm("goals", "THE SEASON IN NUMBERS", "Goals on the record", community.goals, "Across all recorded matches.");
    comm("players", "THE SEASON IN NUMBERS", "The players", community.players,
      plural(community.players, "player") + " appeared on the pitch.");
    if (highestScoringMatch) comm("highest-scoring", "MATCHDAY MOMENTS",
      biggestWin?.matchId === highestScoringMatch.matchId ? "Highest-scoring match & biggest win" : "Highest-scoring match",
      scoreline(highestScoringMatch), resultTitle(highestScoringMatch));
    if (biggestWin && biggestWin.matchId !== highestScoringMatch?.matchId) comm("biggest-win", "MATCHDAY MOMENTS", "Biggest win",
      scoreline(biggestWin), resultTitle(biggestWin));
    if (busiestMonth) comm("busiest-month", "MATCHDAY MOMENTS", "Busiest month",
      busiestMonth.name, plural(busiestMonth.matches, "match") + " recorded.");
    if (rated && !finalizedAwards.some(award => award.type === "player")) comm("standout", "TOP PERFORMERS", "Top GG Rating", rated.name,
      `${rounded(rated.ggRating)} GG Rating · ${plural(rated.matches, "appearance")}`);
    if (community.clubMatches !== null) comm("clubs", "CLUB FOOTBALL", "Club matches", community.clubMatches,
      community.dualMatches ? `${plural(community.dualMatches, "match")} also counted as El Clásico.` : "Recorded Club matches.");
    comm("clasico", "EL CLÁSICO", "The rivalry", community.clasicoMatches,
      `${plural(community.clasicoGoals, "goal")} recorded in El Clásico.`);
  }
  if (personal) {
    own("your-season", "YOUR SEASON", "Your appearances", personal.matches,
      personal.matches ? `${personal.name} · ${plural(personal.wins, "win")}${personal.potm ? " · " + personal.potm + " POTM" : ""}` : `${personal.name} · no appearances in ${year}.`);
    if (personal.matches) {
      own("your-contributions", "YOUR SEASON", "Your goals & assists", `${personal.goals} + ${personal.assists}`,
        `${plural(personal.goals, "goal")} and ${plural(personal.assists, "assist")}.`);
      if (personal.ggRating !== null) own("your-rating", "YOUR SEASON", "Your GG Rating",
        personal.ggRating, preview ? "Your season GG Rating so far." : "Your final season GG Rating.");
      else if (personal.averageRating !== null) own("your-rating", "YOUR SEASON", "Your average match rating",
        personal.averageRating, "Season GG Rating eligibility was not met.");
      if (personal.bestMatch) own("your-best", "YOUR SEASON", "Your highest-rated match",
        personal.bestMatch.rating, `${personal.bestMatch.name} · ${dates.format(new Date(personal.bestMatch.date))}`);
      if (personal.bestTeammate) own("your-partner", "YOUR SEASON", "Your winning combination",
        personal.bestTeammate.name, `${plural(personal.bestTeammate.winsTogether, "win")} in ${plural(personal.bestTeammate.matchesTogether, "match")} together.`);
    }
  }
  // These rows are persisted annual awards, never provisional rankings. Keep
  // the number of recap panels within the globe's twenty hexagonal faces.
  for (const award of finalizedAwards) {
    const scope = personal && award.playerId === personal.playerId ? "personal" : "community";
    add(`honour-${award.type}`, scope, preview ? "PROVISIONAL HONOURS" : scope === "personal" ? "YOUR HONOURS" : "SEASON HONOURS",
      award.title, award.playerName, preview ? awardValue(award) + " · not finalized" : awardValue(award));
  }
  comm("closing", `BALLERS · ${year}`, "See you on the pitch", String(year + 1), preview ? "The new season begins January 1." : "A new season begins.");
  const cinematic = buildWrappedCinematic({ year, players, period, summaries, self, personal, partner, community, monthCounts, preview, legacyClubMatchIds });
  return { community, personal, slides, ...cinematic };
}
