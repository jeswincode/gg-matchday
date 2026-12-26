import { SEASON_TIME_ZONE } from "../../shared/seasonCalendar.js";
import { WRAPPED_YEAR } from "../../shared/wrappedRelease.js";
import { id, isClasico } from "./statistics.js";
import { buildWrappedEditorial } from "./wrappedEditorial.js";
import { personalizeWrappedHighlights } from "./wrappedPersonalHighlights.js";
import { effectiveMatchRating } from "./ratings/index.js";

const dates = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: SEASON_TIME_ZONE });
const months = new Intl.DateTimeFormat("en-GB", { month: "long", timeZone: SEASON_TIME_ZONE });
const plural = (n, singular, multiple = singular + "s") => n + " " + (n === 1 ? singular : multiple);
const rounded = n => Number(n.toFixed(2));
const display = n => String(n);
const countText = (n, total, label) => n < total ? `Showing ${n} of ${total} ${label}.` : "";
const maxExamples = 6;
const listLimit = 3;
const validSide = side => side === "A" || side === "B";
const otherSide = side => side === "A" ? "B" : "A";
const scoreFor = (summary, side) => side === "A" ? summary.scoreA : summary.scoreB;
const teamFor = (summary, side) => side === "A" ? summary.teamA : summary.teamB;
const scoreline = (summary, side) => side ? `${scoreFor(summary, side)}–${scoreFor(summary, otherSide(side))}` : `${summary.scoreA}–${summary.scoreB}`;
const detailFor = summary => `${summary.name} · ${dates.format(new Date(summary.date))}`;
const winner = summary => summary.scoreA > summary.scoreB ? "A" : summary.scoreB > summary.scoreA ? "B" : null;
const nameOrder = (a, b) => a.name.localeCompare(b.name) || a.playerId.localeCompare(b.playerId);

const item = (label, value, detail) => ({
  label: display(label), value: display(value), ...(detail ? { detail: display(detail) } : {}),
});
const beat = (style, tone, eyebrow, headline, value, detail, items) => ({
  style, tone, ...(eyebrow ? { eyebrow } : {}), ...(headline ? { headline } : {}),
  ...(value !== null && value !== undefined ? { value: display(value) } : {}),
  ...(detail ? { detail } : {}), ...(items?.length ? { items } : {}),
});
const chapter = (id, scope, title, kind, beats) => ({ id, scope, title, kind, beats });

function listBeats(items, eyebrow, headline, tone = "purple") {
  // Even large ties are shown accurately rather than creating hundreds of
  // stories. The full count is retained in the headline/structured evidence.
  const visible = items.slice(0, maxExamples);
  const pages = [];
  for (let i = 0; i < visible.length; i += listLimit) {
    const end = Math.min(i + listLimit, visible.length);
    const detail = items.length > visible.length
      ? `${i + 1}–${end} of ${items.length} recorded results · first ${visible.length} shown.`
      : visible.length > listLimit ? `${i + 1}–${end} of ${items.length}` : "";
    pages.push(beat("list", tone, eyebrow, headline, null, detail, visible.slice(i, end)));
  }
  return pages;
}

function matchItem(summary, side = winner(summary), extra = "") {
  return item(detailFor(summary), scoreline(summary, side), [
    side ? `${teamFor(summary, side)} vs ${teamFor(summary, otherSide(side))}` : `${summary.teamA} vs ${summary.teamB}`,
    extra,
  ].filter(Boolean).join(" · "));
}

function matchFacts(match, summary) {
  const participants = new Map();
  // A missing or invalid side cannot substantiate a rare feat. The normalized
  // team score is still the same as the season and match result views.
  for (const part of match.participants || []) {
    if (part.player && validSide(part.team)) participants.set(id(part.player), part);
  }
  const goals = new Map(), assists = new Map();
  let creditedGoals = 0, recordedAssists = 0;
  for (const event of match.events || []) {
    if (!event.player || !participants.has(id(event.player))) continue;
    const pid = id(event.player);
    if (event.type === "goal") {
      goals.set(pid, (goals.get(pid) || 0) + 1);
      creditedGoals++;
    } else if (event.type === "assist") {
      assists.set(pid, (assists.get(pid) || 0) + 1);
      recordedAssists++;
    }
  }
  let ownGoals = 0;
  for (const part of participants.values()) {
    const n = Number(part.ownGoals || 0);
    if (Number.isFinite(n) && n > 0) ownGoals += n;
  }
  return { summary, participants, goals, assists, creditedGoals, recordedAssists, ownGoals, clasico: isClasico(match) };
}

function streakEvidence(players, facts) {
  const streaks = new Map(players.map(p => [id(p), { playerId: id(p), name: p.name, current: 0, maximum: 0 }]));
  // Consecutive *appearances*, not calendar dates or all community matches.
  // An absence does not break the run, but any appearance without evidence
  // of scoring does: never bridge a legacy score-only data gap.
  for (const f of facts) {
    for (const pid of f.participants.keys()) {
      const row = streaks.get(pid);
      if (!row) continue;
      if (!(f.goals.get(pid) > 0)) { row.current = 0; continue; }
      if (!row.current) row.currentFrom = f.summary.date;
      row.current++;
      if (row.current >= row.maximum) {
        row.maximum = row.current;
        row.from = row.currentFrom;
        row.to = f.summary.date;
      }
    }
  }
  return streaks;
}

function sweepEvidence(players, facts) {
  const names = new Map(players.map(p => [id(p), p.name]));
  const byPlayer = new Map(), games = [];
  // Count only a winning side whose complete *normalized* score is five,
  // all of which are credited goal events of one roster participant. A
  // legacy stored score, opponent own goal or 5 goals in a 6-goal win is
  // not a clean sweep. On this record pattern at most one player qualifies.
  for (const f of facts) {
    const side = winner(f.summary);
    if (!side || scoreFor(f.summary, side) !== 5) continue;
    for (const [pid, n] of f.goals) {
      if (n !== 5 || f.participants.get(pid)?.team !== side || !names.get(pid)) continue;
      const record = {
        ...f.summary, playerId: pid, playerName: names.get(pid),
        winningSide: side, goals: n,
      };
      games.push(record);
      if (!byPlayer.has(pid)) byPlayer.set(pid, { playerId: pid, name: names.get(pid), count: 0, matches: [] });
      const row = byPlayer.get(pid);
      row.count++;
      row.matches.push(record);
    }
  }
  return {
    count: games.length, playerCount: byPlayer.size,
    players: [...byPlayer.values()].sort((a, b) => b.count - a.count || nameOrder(a, b)),
    matches: games,
  };
}

// Date labels are unique within the already-filtered IST season. Keep
// record order chronological, rather than sorting literal day strings.
function matchdayEvidence(facts, pid = null) {
  const days = new Map();
  for (const f of facts) {
    if (pid !== null && !f.participants.has(pid)) continue;
    const day = dates.format(new Date(f.summary.date));
    const row = days.get(day) || { date: day, matches: 0, goals: 0, assists: 0, first: f.summary.date };
    row.matches++;
    row.goals += pid === null ? f.summary.scoreA + f.summary.scoreB : f.goals.get(pid) || 0;
    row.assists += pid === null ? f.recordedAssists : f.assists.get(pid) || 0;
    days.set(day, row);
  }
  const rows = [...days.values()];
  // Aggregate every matching local calendar day. A single-game peak is
  // already covered by the match reveal; call out a true multi-game day.
  const metric = row => row.goals + (pid === null ? 0 : row.assists);
  const max = Math.max(0, ...rows.map(metric));
  const tied = rows.filter(r => metric(r) === max);
  const peak = max > 0 ? tied.find(r => r.matches >= 2) || null : null;
  return {
    count: rows.length,
    peak: peak ? { date: peak.date, matches: peak.matches, goals: peak.goals, assists: peak.assists, total: max, ties: tied.length } : null,
  };
}

function hatTrickEvidence(players, facts) {
  const names = new Map(players.map(p => [id(p), p.name]));
  const byPlayer = new Map();
  let count = 0;
  for (const f of facts) {
    for (const [pid, goals] of f.goals) {
      if (goals < 3 || !names.get(pid)) continue;
      const row = byPlayer.get(pid) || { playerId: pid, name: names.get(pid), count: 0 };
      row.count++;
      count++;
      byPlayer.set(pid, row);
    }
  }
  const ordered = [...byPlayer.values()].sort((a, b) => b.count - a.count || nameOrder(a, b));
  return { count, playerCount: byPlayer.size, leaders: ordered.slice(0, maxExamples) };
}

function maxRunOfWins(facts, pid, other = null) {
  let current = 0, maximum = 0, from, bestFrom, bestTo;
  for (const f of facts) {
    const part = f.participants.get(pid);
    if (!part || (other !== null && f.participants.get(other)?.team !== part.team)) continue;
    // Count only the chosen player's (or pair's shared) appearances.
    // Any non-win in that sample breaks the run.
    if (winner(f.summary) !== part.team) { current = 0; continue; }
    if (!current) from = f.summary.date;
    current++;
    if (current >= maximum) {
      maximum = current;
      bestFrom = from;
      bestTo = f.summary.date;
    }
  }
  return { count: maximum, from: bestFrom || null, to: bestTo || null, active: maximum > 0 && current === maximum };
}

function bestPersonalMatches(facts, pid) {
  const performances = facts.flatMap(f => {
    const part = f.participants.get(pid);
    const rating = effectiveMatchRating(part);
    if (rating === null) return [];
    return [{
      ...f.summary, side: part.team, rating: rounded(rating), exactRating: rating,
      goals: f.goals.get(pid) || 0, assists: f.assists.get(pid) || 0,
    }];
  });
  if (!performances.length) return null;
  // Same tie convention as the existing personal bestMatch (which rounds
  // to the actual displayed precision), while exposing all tied matches.
  const best = Math.max(...performances.map(p => p.rating));
  const ties = performances.filter(p => p.rating === best);
  const perfectCount = performances.filter(p => p.exactRating === 10).length;
  return { rating: best, count: ties.length, perfectCount, matches: ties.slice(0, maxExamples).map(p => ({
    matchId: p.matchId, date: p.date, name: p.name, teamA: p.teamA, teamB: p.teamB,
    scoreA: p.scoreA, scoreB: p.scoreB, side: p.side, rating: p.rating, goals: p.goals, assists: p.assists,
  })) };
}

function pairEvidence(facts, self, partner) {
  const rows = facts.filter(f => {
    const a = f.participants.get(self.playerId), b = f.participants.get(partner.playerId);
    return a && b && a.team === b.team;
  });
  const own = { goals: 0, assists: 0 }, mate = { goals: 0, assists: 0 };
  let bothScored = 0, sharedTeamGoals = 0;
  const allScoringNights = [];
  for (const f of rows) {
    const a = f.goals.get(self.playerId) || 0, b = f.goals.get(partner.playerId) || 0;
    const ac = f.assists.get(self.playerId) || 0, bc = f.assists.get(partner.playerId) || 0;
    own.goals += a; mate.goals += b;
    own.assists += ac; mate.assists += bc;
    const side = f.participants.get(self.playerId).team;
    if (a > 0 && b > 0) bothScored++;
    sharedTeamGoals += scoreFor(f.summary, side);
    // A pair jointly supplied every credited goal in a five-or-more-goal
    // win. Both scored, and own goals cannot be included. Assists are
    // aggregate events only: the schema does not link assister to scorer.
    if (winner(f.summary) === side && scoreFor(f.summary, side) >= 5 &&
        a > 0 && b > 0 && a + b === scoreFor(f.summary, side)) {
      allScoringNights.push({
        ...f.summary, winningSide: side, clasico: f.clasico,
        playerGoals: a, teammateGoals: b, playerAssists: ac, teammateAssists: bc,
      });
    }
  }
  const night = allScoringNights.sort((a, b) =>
    (b.playerGoals + b.teammateGoals) - (a.playerGoals + a.teammateGoals) ||
    Number(b.clasico) - Number(a.clasico) ||
    (b.playerAssists + b.teammateAssists) - (a.playerAssists + a.teammateAssists) ||
    a.date.localeCompare(b.date) || a.matchId.localeCompare(b.matchId))[0] || null;
  return {
    playerGoals: own.goals, teammateGoals: mate.goals, combinedGoals: own.goals + mate.goals,
    playerAssists: own.assists, teammateAssists: mate.assists, combinedAssists: own.assists + mate.assists,
    bothScored, sharedTeamGoals,
    teamGoalShare: sharedTeamGoals > 0 ? rounded(100 * (own.goals + mate.goals) / sharedTeamGoals) : null,
    winningRun: maxRunOfWins(facts, self.playerId, partner.playerId),
    scoringNights: allScoringNights.length, night,
  };
}

function playerArchetype(self, personal, community) {
  const n = personal.matches;
  if (!n) return null;
  // A descriptive, non-competitive identity, not an award. Use per-game
  // thresholds and require enough appearances before declaring a dominant
  // trait. A newcomer is never called an elite specialist from one match.
  if (n < 5) return { title: "The Rising Baller", detail: "Your first chapter on the pitch." };
  const goals = personal.goals / n, assists = personal.assists / n;
  const ratedDefense = self.defensiveRatedMatches >= 3 && self.defensivePerformanceAverage !== null;
  if (goals >= 1 && assists >= .4 && goals + assists >= 1.8) return {
    title: "The Game Breaker",
    detail: "You changed games with goals and assists.",
  };
  if (goals >= 1 && goals > assists) return { title: "The Finisher", detail: "You kept finding the back of the net." };
  if (assists >= .75 && assists >= goals) return { title: "The Playmaker", detail: "You kept creating chances." };
  if (ratedDefense && self.defensivePerformanceAverage >= 7 &&
      (self.defensiveCleanSheetRate >= .2 || self.defensivePerformanceAverage >= 8)) return {
    title: "The Wall", detail: "You made the defensive work count.",
  };
  if (personal.potm / n >= .2 || self.winRate >= .7) return {
    title: "The Difference Maker", detail: "Your performances made an impact.",
  };
  if (community.matches > 0 && n / community.matches >= .8) return {
    title: "The Ever-Present", detail: "You kept showing up for your community.",
  };
  if (goals + assists >= .75) return { title: "The Spark", detail: "You kept adding to the scoreline." };
  return { title: "The Team Player", detail: "Every appearance was part of the story." };
}

function awardMetric(award) {
  if (award.metric === "goals") return plural(award.value, "goal");
  if (award.metric === "assists") return plural(award.value, "assist");
  if (award.metric === "ggRating") return `${award.value} GG Rating`;
  if (award.metric === "offensiveRating") return `${award.value} offensive rating`;
  if (award.metric === "defensiveRating") return `${award.value} defensive rating`;
  return display(award.value);
}

function awardQuestion(award) {
  switch (award.type) {
    case "player": return "Who topped the eligible GG Ratings?";
    case "offensive": return "Who led the eligible offensive ratings?";
    case "defensive": return "Who led the eligible defensive ratings?";
    case "golden-boot": return "Who led the eligible goalscorers?";
    case "assist-leader": return "Who led the eligible assist totals?";
    case "clasico": return "Who topped the eligible El Clásico ratings?";
    default: return "Who earned this season's honour?";
  }
}

export function buildWrappedCinematic({
  year = WRAPPED_YEAR, players, period, summaries, self, personal, partner, community, monthCounts, preview, legacyClubMatchIds = [],
}) {
  const facts = period.map((match, index) => matchFacts(match, summaries[index]));
  const draws = summaries.filter(s => s.scoreA === s.scoreB).length;
  const recordedAssists = facts.reduce((sum, f) => sum + f.recordedAssists, 0);
  const creditedGoals = facts.reduce((sum, f) => sum + f.creditedGoals, 0);
  const ownGoals = facts.reduce((sum, f) => sum + f.ownGoals, 0);
  const monthsPlayed = [...monthCounts.entries()].sort((a, b) => a[0] - b[0]).map(([month, matches]) => ({
    month, name: months.format(new Date(Date.UTC(year, month - 1, 15))), matches,
  }));
  const highestTotal = community.highestScoringMatch ? community.highestScoringMatch.scoreA + community.highestScoringMatch.scoreB : null;
  const highest = highestTotal === null ? [] : summaries.filter(s => s.scoreA + s.scoreB === highestTotal);
  const largestMargin = community.biggestWin ? Math.abs(community.biggestWin.scoreA - community.biggestWin.scoreB) : null;
  const margins = largestMargin === null ? [] : summaries.filter(s => Math.abs(s.scoreA - s.scoreB) === largestMargin);
  const allCleanSweeps = sweepEvidence(players, facts);
  // Keep the legacy summary bounded; the editorial reel receives complete evidence.
  const cleanSweeps = { ...allCleanSweeps, players: allCleanSweeps.players.slice(0, maxExamples)
    .map(row => ({ ...row, matches: row.matches.slice(0, maxExamples) })), matches: allCleanSweeps.matches.slice(0, maxExamples) };
  const matchdays = matchdayEvidence(facts);
  const oneGoalMatches = summaries.filter(s => Math.abs(s.scoreA - s.scoreB) === 1).length;
  const shutoutWins = summaries.filter(s => winner(s) && Math.min(s.scoreA, s.scoreB) === 0).length;
  const hatTricks = hatTrickEvidence(players, facts);
  const streaks = streakEvidence(players, facts);
  const winningRuns = new Map(players.map(p => [id(p), maxRunOfWins(facts, id(p))]));
  const longestWinning = Math.max(0, ...[...winningRuns.values()].map(r => r.count));
  const longest = Math.max(0, ...[...streaks.values()].map(s => s.maximum));
  const scoringLeaders = longest ? [...streaks.values()].filter(s => s.maximum === longest).sort(nameOrder).map(s => ({
    playerId: s.playerId, name: s.name, appearances: s.maximum, from: s.from, to: s.to,
    active: s.current === s.maximum,
  })) : [];
  Object.assign(community, {
    recordedAssists, creditedGoals, ownGoals, draws, decidedMatches: community.matches - draws,
    months: monthsPlayed,
    highestScoringMatches: { count: highest.length, goals: highestTotal, matches: highest.slice(0, maxExamples) },
    biggestWins: { count: margins.length, margin: largestMargin, matches: margins.slice(0, maxExamples) },
    cleanSweeps, matchdays, oneGoalMatches, shutoutWins, hatTricks,
    scoringStreak: { appearances: longest, count: scoringLeaders.length, players: scoringLeaders.slice(0, maxExamples) },
  });
  if (personal && self) {
    const ownFacts = facts.filter(f => f.participants.has(self.playerId));
    const bestTied = bestPersonalMatches(facts, self.playerId);
    const evidencedGoals = ownFacts.reduce((n, f) => n + (f.goals.get(self.playerId) || 0), 0);
    const peakDay = matchdayEvidence(ownFacts, self.playerId).peak;
    const fiveContributionMatches = ownFacts.filter(f => (f.goals.get(self.playerId) || 0) + (f.assists.get(self.playerId) || 0) >= 5).length;
    Object.assign(personal, {
      creditedGoals: evidencedGoals, communityGoalShare: creditedGoals ? rounded(100 * evidencedGoals / creditedGoals) : null,
      peakContributionDay: peakDay, fiveContributionMatches, winningRun: winningRuns.get(self.playerId),
      goalContributions: personal.goals + personal.assists, scoringAppearances: ownFacts.filter(f => f.goals.get(self.playerId) > 0).length,
      threeGoalMatches: ownFacts.filter(f => f.goals.get(self.playerId) >= 3).length,
      longestScoringStreak: streaks.get(self.playerId)?.maximum || 0,
      bestMatches: bestTied, archetype: playerArchetype(self, personal, community),
    });
    if (partner && personal.bestTeammate) Object.assign(personal.bestTeammate, {
      playerId: partner.playerId, drawsTogether: partner.drawsTogether, lossesTogether: partner.lossesTogether,
      ...pairEvidence(facts, self, partner),
    });
  }

  const chapters = [];
  const panels = [];
  const secondary = [];
  function add(ch, highlight, extras = []) {
    chapters.push(ch);
    const panel = entry => ({
      chapterId: ch.id, title: entry.title, value: display(entry.value), detail: entry.detail || "",
      scope: ch.scope, eyebrow: entry.eyebrow || (ch.scope === "personal" ? "YOUR SEASON" : `${year} · MATCHDAY`),
      // Reopening a specific secondary highlight starts at its own beat,
      // not at an unrelated teaser earlier in the same chapter.
      beatIndex: entry.targetHeadline ? Math.max(0, ch.beats.findIndex(b =>
        b.headline === entry.targetHeadline && (!entry.targetStyle || b.style === entry.targetStyle))) : 0,
    });
    panels.push(panel(highlight));
    extras.forEach(extra => secondary.push({ priority: extra.priority ?? 99, panel: panel(extra) }));
  }
  const K = `GG MATCHDAY · ${year}`, Y = `YOUR ${year}`;
  const headline = (title, value, detail, tone = "purple") => beat("stat", tone, K, title, value, detail);
  const personalStat = (title, value, detail, tone = "purple", items) => beat("stat", tone, Y, title, value, detail, items);

  if (community.matches) {
    const goalBreakdown = creditedGoals + ownGoals === community.goals && ownGoals
      ? `${plural(creditedGoals, "credited player goal")} · ${plural(ownGoals, "own goal")}.` : "Across the season's recorded results.";
    const extent = [
      headline("A year under the lights", community.matches, "One season. One community."),
      ...(matchdays.count > 1 ? [headline("Days on the pitch", matchdays.count, `${community.matches} matches across different days on the pitch.`, "mint")] : []),
      headline("The players who made it", community.players, "Players who took part this season."),
      headline("Goals on the record", community.goals, goalBreakdown),
      headline("Assists on the record", recordedAssists, "Recorded assists across the community.", "mint"),

    ];
    add(chapter("community", "community", "Under the floodlights", "stat", extent),
      { title: "Matches played", value: community.matches, detail: `On the record in ${year}.` },
      [
        { title: "Goals on the record", value: community.goals, detail: goalBreakdown, targetHeadline: "Goals on the record", priority: 1 },
        { title: "The players", value: community.players, detail: "Distinct season participants.", targetHeadline: "The players who made it", priority: 6 },
        { title: "Recorded assists", value: recordedAssists, detail: "Across all matches.", targetHeadline: "Assists on the record", priority: 9 },
      ]);
  }

  if (monthsPlayed.length) {
    const best = community.busiestMonth;
    const tied = monthsPlayed.filter(m => m.matches === best.matches);
    add(chapter("months", "community", "The season had a pulse", "months", [
      beat("tease", "purple", K, "When did the pitch get busiest?", null, "Every match counted."),
      beat("months", "purple", "MATCHDAY RHYTHM", tied.length === 1 ? best.name : "Busiest months", best.matches,
        tied.length === 1 ? `${plural(best.matches, "match", "matches")} in ${best.name}.` : `${tied.map(m => m.name).join(", ")} tied at ${plural(best.matches, "match", "matches")} each.`,
        monthsPlayed.map(m => item(m.name.slice(0, 3).toUpperCase(), m.matches, m.name))),
      ...(matchdays.peak ? [
        beat("tease", "purple", "THE BIG MATCHDAYS", "Which day had the most goals?", null, "Every goal, across every match that day."),
        beat("stat", "gold", "THE BIG MATCHDAYS", matchdays.peak.ties === 1 ? "Highest-scoring matchday" : "A joint-highest-scoring matchday",
          matchdays.peak.goals, `${matchdays.peak.date} · ${plural(matchdays.peak.matches, "match", "matches")} in one local day.` +
          (matchdays.peak.ties > 1 ? ` ${plural(matchdays.peak.ties, "day")} tied at this total.` : "")),
      ] : []),
    ]), { title: "Busiest month", value: tied.length === 1 ? best.name : best.matches,
      detail: tied.length === 1 ? plural(best.matches, "match", "matches") : `${plural(tied.length, "month")} tied` });
  }

  if (highest.length || margins.length) {
    const beats = [];
    if (highest.length) {
      const first = highest[0];
      beats.push(beat("tease", "purple", "MATCHDAY THRILLERS", "How many goals fit into one match?", null, "The highest-scoring game of the season."), beat("score", "purple", "MATCHDAY THRILLERS", "Most goals in one match", scoreline(first, winner(first)),
        `${plural(highestTotal, "total goal")} · ${highest.length === 1 ? "One match reached this total." : plural(highest.length, "match", "matches") + " tied at this total."}`,
        [matchItem(first)]));
      if (highest.length > 1) beats.push(...listBeats(highest.map(s => matchItem(s)), "MATCHDAY THRILLERS", "Highest-scoring matches"));
    }
    if (margins.length) {
      const first = margins[0];
      beats.push(beat("tease", "gold", "BIGGEST WIN", "Which result was the most decisive?", null, "The biggest gap between two teams."), beat("score", "gold", "BIGGEST WIN", "The biggest margin", scoreline(first, winner(first)),
        `${plural(largestMargin, "goal")} between the teams · ${plural(margins.length, "win")} at this margin.`,
        [matchItem(first)]));
      if (margins.length > 1) beats.push(...listBeats(margins.map(s => matchItem(s)), "BIGGEST WIN", "The biggest wins", "gold"));
    }
    if (oneGoalMatches >= 1) beats.push(beat("stat", "purple", "MATCHDAY THRILLERS", "Just one goal in it", oneGoalMatches,
      "One goal made all the difference."));
    if (shutoutWins > 0) beats.push(beat("stat", "mint", "BIGGEST WIN", "Nothing got past them", shutoutWins,
      `${plural(shutoutWins, "win")} without conceding a single goal.`));
    add(chapter("thrillers", "community", "Neck and neck", "score", beats),
      { title: "Highest-scoring match", value: highestTotal, detail: plural(highest.length, "match", "matches") + " at this total." },
      margins.length ? [{ title: "Biggest win", value: scoreline(margins[0], winner(margins[0])), detail: plural(margins.length, "win") + " at this margin.", targetHeadline: "The biggest margin", priority: 2 }] : []);
  }

  if (cleanSweeps.count) {
    const leaders = cleanSweeps.players;
    const matchesForDisplay = cleanSweeps.matches.map(m => matchItem(m, m.winningSide, m.playerName + " · 5 goals"));
    const sweepBeats = [
      beat("tease", "purple", "THE RARE MOMENTS", "One player. Five goals.", null, "Every goal in a five-goal win."),
      beat("tokens", "purple", "ALL FIVE", "Every goal", 5, "All five team goals by the same scorer."),
      beat("stat", "purple", "ALL FIVE", "Clean sweeps", cleanSweeps.count,
        `${plural(cleanSweeps.playerCount, "player")} scored all five goals in ${plural(cleanSweeps.count, "win")}.`),
    ];
    for (const row of leaders) {
      sweepBeats.push(beat("stat", row.count > 1 ? "purple" : "gold", "THE CLEAN-SWEEP SCORERS", row.name, `${row.count}×`,
        `${plural(row.count, "five-goal win")} with every team goal scored by this player.`,
        row.matches.slice(0, listLimit).map(m => matchItem(m, m.winningSide, "5 goals"))));
    }
    if (cleanSweeps.playerCount > leaders.length) sweepBeats.push(beat("stat", "purple", "ALL FIVE", "The clean-sweep scorers", cleanSweeps.playerCount, countText(leaders.length, cleanSweeps.playerCount, "players")));
    sweepBeats.push(...listBeats(matchesForDisplay, "ALL FIVE", "The matches"));
    if (cleanSweeps.count > cleanSweeps.matches.length) sweepBeats.push(beat("stat", "purple", "ALL FIVE", "All five, again",
      cleanSweeps.count, countText(cleanSweeps.matches.length, cleanSweeps.count, "clean sweeps")));
    add(chapter("sweeps", "community", "One player. Five goals.", "tokens", sweepBeats),
      { title: "Clean sweeps", value: cleanSweeps.count, detail: "All five winning-team goals by one player." });
  }

  // A single goal is ordinary, not a streak highlight. Hat-trick
  // performances count player/match pairs, never distinct matches.
  if (longest >= 2 || hatTricks.count > 0 || longestWinning >= 2) {
    const leaderItems = scoringLeaders.slice(0, maxExamples).map(s => item(s.name, s.appearances,
      dates.format(new Date(s.from)) + " – " + dates.format(new Date(s.to)) + (s.active ? " · still active" : "")));
    const scoringBeats = [];
    if (longest >= 2) scoringBeats.push(
      beat("tease", "purple", "SCORING RUNS", "How long could a Baller keep finding the net?", null, "A goal in game after game."),
      beat("tokens", "purple", "SCORING RUNS", "Longest scoring streak", longest,
        `${plural(scoringLeaders.length, "player")} scored in ${plural(longest, "match", "matches")} in a row.`,
        leaderItems.slice(0, listLimit)),
      ...(leaderItems.length > listLimit ? listBeats(leaderItems, "SCORING RUNS", "The scoring streak leaders") : []));
    if (longestWinning >= 2) scoringBeats.push(beat("tease","mint","WINNING RUNS","Who kept winning, game after game?",null,"From one win to the next."), beat("stat", "mint", "WINNING RUNS", "Longest winning streak", longestWinning, "Wins in consecutive matches a player appeared in."));
    if (hatTricks.count > 0) {
      const runners = hatTricks.leaders.slice(0, listLimit);
      scoringBeats.push(
        beat("tokens", "purple", "HAT-TRICK CLUB", "Three. Or more.", 3, "Three or more goals by one player in a single game."),
        beat("stat", "gold", "HAT-TRICK CLUB", "The three-goal club", hatTricks.count,
          `${plural(hatTricks.playerCount, "player")} scored 3 or more goals in a game. Counted once per player per match.`,
          runners.map(p => item(p.name, p.count, "3+ goal appearances."))));
    }
    add(chapter("streaks", "community", "Kept finding the net", "tokens", scoringBeats), longest >= 2
      ? { title: "Scoring streak", value: longest, detail: "Consecutive scoring appearances." }
      : hatTricks.count > 0 ? { title: "3+ goal performances", value: hatTricks.count, detail: "Player appearances with at least three goals." } : { title: "Winning streak", value: longestWinning, detail: "Consecutive winning appearances." });
  }

  if (personal && self && personal.matches > 0) {
    const appearancesDetail = personal.matches === community.matches
      ? "You appeared in every recorded match." : `${personal.matches} of ${community.matches} recorded matches.`;
    const recordItems = [item("Won", personal.wins), ...(personal.draws ? [item("Drawn",personal.draws)] : []), item("Lost", personal.losses)];
    const personalBeats = [
      personalStat("You showed up", personal.matches, appearancesDetail),
      beat("list", "mint", Y, "Your results", personal.wins, "Matches won.", recordItems),
      personalStat("Player of the match", personal.potm, "Wins in closed POTM votes.", "gold"),
    ];
    if (personal.ggRating !== null) personalBeats.push(personalStat("Your GG Rating", personal.ggRating, preview ? "Your season GG Rating so far." : "Your final season GG Rating."));
    else if (personal.averageRating !== null) personalBeats.push(personalStat("Your average match rating", personal.averageRating, "Season GG Rating eligibility was not met."));
    if (personal.cleanSheets > 0) personalBeats.push(personalStat("Clean sheets with your team", personal.cleanSheets, "Appearances without conceding.", "mint"));
    if (personal.winningRun.count >= 2) personalBeats.push(personalStat("Your longest winning run", personal.winningRun.count,
      `${dates.format(new Date(personal.winningRun.from))} – ${dates.format(new Date(personal.winningRun.to))} · consecutive appearances won.`, "mint"));
    add(chapter("personal", "personal", "Your season on the record", "stat", personalBeats),
      { title: "Your appearances", value: personal.matches, detail: appearancesDetail },
      [
        { title: "Your match wins", value: personal.wins, detail: `${personal.wins}W · ${personal.draws}D · ${personal.losses}L`, targetHeadline: "Your results", priority: 7 },
        ...(personal.potm > 0 ? [{ title: "POTM wins", value: personal.potm, detail: "Closed POTM votes.", targetHeadline: "Player of the match", priority: 3 }] : []),
        ...(personal.ggRating !== null ? [{ title: "Your GG Rating", value: personal.ggRating, detail: preview ? "Season rating so far." : "Final season rating.", targetHeadline: "Your GG Rating", priority: 4 }] : []),
      ]);

    const contributions = personal.goalContributions;
    const scoringRows = [item("Goals", personal.goals), item("Assists", personal.assists)];
    const contributionBeats = [
      personalStat("You changed the scoreline", contributions, "Recorded goals + assists.", "purple", scoringRows),
      personalStat("Goals scored", personal.goals, "Your goals on the record."),
      personalStat("Assists recorded", personal.assists, "Your creative contribution.", "mint"),
    ];
    if (personal.scoringAppearances > 0) contributionBeats.push(beat("tokens", "purple", Y, "Scoring appearances",
      personal.scoringAppearances, `Recorded goals in ${personal.scoringAppearances} of ${personal.matches} appearances.`));
    if (personal.threeGoalMatches > 0) contributionBeats.push(personalStat("Three or more", personal.threeGoalMatches, "Appearances with at least three recorded goals.", "gold"));
    if (personal.longestScoringStreak >= 2) contributionBeats.push(personalStat("Your longest scoring run", personal.longestScoringStreak, "Consecutive scoring appearances."));
    if (personal.creditedGoals > 0 && personal.communityGoalShare !== null) contributionBeats.push(personalStat("Your share of the goals", `${personal.communityGoalShare}%`,
      `${personal.creditedGoals} of ${community.creditedGoals} goals credited to players across the community.`));
    if (personal.fiveContributionMatches > 0) contributionBeats.push(personalStat("Five contributions or more", personal.fiveContributionMatches,
      "Matches with at least five recorded goals and assists combined.", "gold"));
    if (personal.peakContributionDay) {
      const day = personal.peakContributionDay;
      contributionBeats.push(personalStat(day.ties === 1 ? "Your biggest contribution day" : "A joint-biggest contribution day", day.total,
        `${day.date} · ${plural(day.matches, "appearance")}. Goals and recorded assists combined.`, "mint",
        [item("Goals", day.goals), item("Assists", day.assists)]));
    }
    add(chapter("contributions", "personal", "You changed the scoreline", "stat", contributionBeats),
      { title: "Goal contributions", value: contributions, detail: `${personal.goals} goals + ${personal.assists} assists.` },
      [
        { title: "Your goals", value: personal.goals, detail: `Recorded goals in ${year}.`, targetHeadline: "Goals scored", priority: 8 },
        { title: "Your assists", value: personal.assists, detail: `Recorded assists in ${year}.`, targetHeadline: "Assists recorded", priority: 10 },
      ]);

    const best = personal.bestMatches;
    if (best) {
      const first = best.matches[0];
      const matchRows = best.matches.map(m => matchItem(m, m.side, `${m.goals}G · ${m.assists}A`));
      const bestBeats = [
        beat("tease","gold",Y,"When were you at your very best?",null,"Your highest-rated performance of the season."),
        personalStat(best.perfectCount > 0 ? "The perfect ten" : "Your highest-rated match", best.perfectCount > 0 ? "10/10" : best.rating,
          best.count > 1 ? `${plural(best.count, "appearance")} reached your highest effective rating.` : detailFor(first), "gold"),
        ...(best.perfectCount > 1 ? [personalStat("Perfect tens", best.perfectCount, "Appearances rated exactly 10/10.", "gold")] : []),
        ...listBeats(matchRows, "YOUR BEST RATING", best.count > 1 ? "Your highest-rated matches" : "Your standout match", "gold"),
      ];
      if (best.count > best.matches.length) bestBeats.push(personalStat("At your peak", best.count,
        countText(best.matches.length, best.count, "tied matches"), "gold"));
      add(chapter("perfect", "personal", best.perfectCount > 0 ? "The perfect ten" : "Your standout performance", "list", bestBeats),
        { title: "Highest match rating", value: best.perfectCount > 0 ? "10/10" : best.rating,
          detail: plural(best.count, "match", "matches") + " at your best rating." });
    }

    const duo = personal.bestTeammate;
    if (duo) {
      const pair = `${personal.name} + ${duo.name}`;
      add(chapter("duo", "personal", "Better together", "duo", [
        beat("tease", "mint", Y, "Who was your best teammate?", null, "At least three matches together."),
        beat("duo", "mint", "YOUR BEST TEAMMATE", "Your winning combination", duo.name, pair,
          [item("Shared appearances", duo.matchesTogether)]),
        beat("stat", "mint", "YOUR BEST TEAMMATE", "Wins together", `${duo.winsTogether} / ${duo.matchesTogether}`,
          `${duo.winRate}% win rate together.`,
          [item("Won", duo.winsTogether), ...(duo.drawsTogether ? [item("Drawn",duo.drawsTogether)] : []), item("Lost", duo.lossesTogether)]),
        beat("stat", "purple", "YOUR BEST TEAMMATE", "Combined goals", duo.combinedGoals,
          "Goals in the matches you played on the same team.",
          [item(personal.name, duo.playerGoals), item(duo.name, duo.teammateGoals)]),
        beat("stat", "mint", "YOUR BEST TEAMMATE", "Combined assists", duo.combinedAssists,
          "Recorded assists in the matches you shared.",
          [item(personal.name, duo.playerAssists), item(duo.name, duo.teammateAssists)]),
        ...(duo.bothScored > 0 ? [
          beat("stat", "gold", "YOUR BEST TEAMMATE", "Both on target", duo.bothScored,
            `You both scored in ${duo.bothScored} of ${duo.matchesTogether} same-team appearances.`),
        ] : []),
        ...(duo.teamGoalShare !== null && duo.combinedGoals > 0 ? [
          beat("stat", "purple", "YOUR BEST TEAMMATE", "Your share of team goals", `${duo.teamGoalShare}%`,
            `${duo.combinedGoals} of ${duo.sharedTeamGoals} team goals when playing together were scored by you two.`),
        ] : []),
        ...(duo.winningRun.count >= 2 ? [
          beat("stat", "mint", "YOUR BEST TEAMMATE", "Your winning run together", duo.winningRun.count,
            `${dates.format(new Date(duo.winningRun.from))} – ${dates.format(new Date(duo.winningRun.to))} · consecutive shared-team appearances won.`),
        ] : []),
      ]), { title: "Best teammate", value: duo.name, detail: `${duo.winsTogether} wins in ${duo.matchesTogether} together.` },
      [{ title: "Wins together", value: `${duo.winsTogether}/${duo.matchesTogether}`, detail: pair + ` · ${duo.winRate}%.`, targetHeadline: "Wins together", priority: 5 }]);

      if (duo.night) {
        const night = duo.night;
        const total = night.playerGoals + night.teammateGoals;
        add(chapter("duo-night", "personal", "A night to remember", "score", [
          beat("tease","gold","A NIGHT TO REMEMBER","One match. A partnership to remember.",null,"When both of you changed the game."),
          beat("score", "gold", "A NIGHT TO REMEMBER", "Together you delivered", scoreline(night, night.winningSide),
            `${detailFor(night)} · ${teamFor(night, night.winningSide)} won.`),
          beat("duo", "mint", "A NIGHT TO REMEMBER", "Two names. Every goal.", total,
            "Together you scored every goal in this win.",
            [item(personal.name, `${night.playerGoals}G · ${night.playerAssists}A`), item(duo.name, `${night.teammateGoals}G · ${night.teammateAssists}A`)]),
        ]), { title: "A night to remember", value: scoreline(night, night.winningSide), detail: `${detailFor(night)} · ${pair}.` });
      }
    }
  }

  if (community.clasicoMatches > 0 || (community.clubMatches !== null && community.clubMatches > 0)) {
    const rivalryBeats = [];
    const extras = [];
    if (community.clasicoMatches > 0) rivalryBeats.push(headline("El Clásico matches", community.clasicoMatches, `${plural(community.clasicoGoals, "goal")} in the rivalry.`));
    if (community.clubMatches !== null && community.clubMatches > 0) {
      rivalryBeats.push(headline("Club football", community.clubMatches,
        community.dualMatches > 0 ? `${plural(community.dualMatches, "match", "matches")} also counted as El Clásico.` : "Confirmed Club matches.", "gold"));
      if (community.clasicoMatches > 0) extras.push({ title: "Club matches", value: community.clubMatches, detail: "Confirmed Club matches.", targetHeadline: "Club football", priority: 11 });
    }
    if (personal && self && personal.matches > 0) {
      const played = facts.filter(f => f.clasico && f.participants.has(self.playerId));
      if (played.length) {
        const g = played.reduce((n, f) => n + (f.goals.get(self.playerId) || 0), 0);
        const a = played.reduce((n, f) => n + (f.assists.get(self.playerId) || 0), 0);
        const wins = played.filter(f => winner(f.summary) === f.participants.get(self.playerId).team).length;
        rivalryBeats.push(personalStat("Your El Clásico record", played.length, "Rivalry appearances.", "mint",
          [item("Wins", wins), item("Goals", g), item("Assists", a)]));
      }
    }
    add(chapter("rivalries", "community", "When rivals met", "score", rivalryBeats),
      community.clasicoMatches > 0
        ? { title: "El Clásico", value: community.clasicoMatches, detail: plural(community.clasicoGoals, "goal") + " in the rivalry." }
        : { title: "Club matches", value: community.clubMatches, detail: "Confirmed Club matches." }, extras);
  }

  if (community.awards.length) {
    const label = preview ? "PROVISIONAL HONOURS" : "SEASON HONOURS";
    const awards = community.awards;
    const titles = awards.map(a => item(a.title, a.playerName,
      awardMetric(a) + (preview ? " · not finalized" : "")));
    const honourBeats = [
      beat("tease", "gold", label, "Hall of Fame", null,
        preview ? "Provisional leaders. Finalized at midnight IST." : "The season's finalized awards. The moment of truth."),
    ];
    for (const award of awards) {
      // Never disclose the winner or numeric result on the suspense beat.
      // Each official category has a distinct question, then a single
      // authoritative winner/leader payoff. Preview is never a final award.
      honourBeats.push(
        beat("tease", "gold", label, award.title, null, awardQuestion(award)),
        beat("stat", "gold", label, award.title, award.playerName,
          awardMetric(award) + (preview ? " · provisional leader, not finalized." : " · finalized season honour.")),
      );
    }
    honourBeats.push(...listBeats(titles, label, preview ? "Leaders so far · not finalized" : "The honours board", "gold"));
    add(chapter("honours", "community", "Hall of Fame", "list", honourBeats),
      { title: preview ? "Provisional honours" : "Season honours", value: awards.length,
        detail: preview ? "Not finalized." : "Finalized season awards.", eyebrow: label,
        targetHeadline: awards[0].title, targetStyle: "stat" });
  }

  // An empty or unlinked season is never given a fabricated player type.
  const identity = personal?.archetype;
  const closingTitle = identity?.title || "See you on the pitch";
  const closingScope = identity ? "personal" : "community";
  const closingBeat = identity
    ? beat("identity", "purple", `YOUR ${year+1}`, identity.title, String(year+1),
      `${personal.name} · ${identity.detail}`,
      [item("Goals", personal.goals), item("Assists", personal.assists), item("POTM", personal.potm)])
    : beat("identity", "purple", K, closingTitle, String(year+1),
      community.matches ? "A new season begins." : "A new year. Your story is still to come.");
  chapters.push(chapter("identity", closingScope, closingTitle, "identity", [closingBeat]));

  // 0 and 19 are opposite physical panels in the globe. Give every
  // populated chapter one primary panel before using remaining capacity
  // for distinct actual stats, without duplicating arbitrary fillers.
  personalizeWrappedHighlights({ year, chapters, panels, secondary, players, period, facts, streaks, personal, community, preview, legacyClubMatchIds, winningRuns });
  const available = Math.max(0, 18 - panels.length);
  const extras = secondary.sort((a, b) => a.priority - b.priority).slice(0, available).map(x => x.panel);
  const ordered = panels.flatMap(panel => [panel, ...extras.filter(x => x.chapterId === panel.chapterId)]);
  const keepsake = [{
    faceIndex: 0, chapterId: "opening", title: "Our season", value: display(year),
    detail: `${plural(community.matches, "match", "matches")} · ${plural(community.players, "player")}`,
    scope: "community", eyebrow: "A SEASON TO REMEMBER", beatIndex: 0,
  }, ...ordered.slice(0, 18).map((p, i) => ({ faceIndex: i + 1, ...p })), {
    faceIndex: 19, chapterId: "identity", title: closingTitle, value: String(year+1),
    detail: identity ? `${personal.name} · ${identity.detail}` : "A new season begins.",
    scope: closingScope, eyebrow: identity ? `YOUR ${year+1}` : `BALLERS · ${year+1}`, beatIndex: 0,
  }];
  const editorial = buildWrappedEditorial({year,players,period,facts,community,personal,chapters,keepsake,preview,legacyClubMatchIds,allCleanSweeps,streaks,winningRuns});
  return { chapters, keepsake, ...(editorial ? {editorial} : {}) };
}
