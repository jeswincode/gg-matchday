import { SEASON_TIME_ZONE } from "../../shared/seasonCalendar.js";
import { hasDefensivePerformance } from "./ratings/index.js";

const dayFormat = new Intl.DateTimeFormat("en-GB", {day:"numeric",month:"long",timeZone:SEASON_TIME_ZONE});
const monthFormat = new Intl.DateTimeFormat("en-GB", {month:"long",timeZone:SEASON_TIME_ZONE});
const dayKey = date => dayFormat.format(new Date(date));
const monthName = date => monthFormat.format(new Date(date));
const count = (n, word, plural = word + "s") => `${n} ${n === 1 ? word : plural}`;
const percent = fraction => `${Number((100 * fraction).toFixed(2))}%`;
const ownScore = (f, side) => side === "A" ? f.summary.scoreA : f.summary.scoreB;
const isWin = (f, side) => ownScore(f, side) > ownScore(f, side === "A" ? "B" : "A");

// All measures use valid, season-scoped match facts in chronological order.
// A missed game doesn't break an appearance streak; a played game without
// a recorded goal/assist does. Own goals never count as credited goals.
function profiles(facts) {
  const out = new Map();
  for (const f of facts) for (const [pid, part] of f.participants) {
    const p = out.get(pid) || {matches:0, wins:0, goals:0, assists:0, teamGoals:0,
      contributionGames:0, contributionRun:0, scoringRun:0, winRun:0,
      currentContributionRun:0, currentScoringRun:0, currentWinRun:0,
      defenseTotal:0, defenseCount:0, defensePeak:null, defenseNines:0,
      days:new Map(), months:new Set()};
    const goals = f.goals.get(pid) || 0, assists = f.assists.get(pid) || 0;
    const won = isWin(f, part.team);
    p.matches++; p.goals += goals; p.assists += assists; p.wins += Number(won);
    p.teamGoals += ownScore(f, part.team);
    p.contributionGames += Number(goals + assists > 0);
    p.currentContributionRun = goals + assists > 0 ? p.currentContributionRun + 1 : 0;
    p.currentScoringRun = goals > 0 ? p.currentScoringRun + 1 : 0;
    p.currentWinRun = won ? p.currentWinRun + 1 : 0;
    p.contributionRun = Math.max(p.contributionRun, p.currentContributionRun);
    p.scoringRun = Math.max(p.scoringRun, p.currentScoringRun);
    p.winRun = Math.max(p.winRun, p.currentWinRun);
    const d = part.defensivePerformance;
    if (hasDefensivePerformance(d)) {
      p.defenseCount++; p.defenseTotal += d; p.defenseNines += Number(d >= 9);
      if (p.defensePeak === null || d > p.defensePeak) p.defensePeak = d;
    }
    const day = dayKey(f.summary.date), month = monthName(f.summary.date);
    const row = p.days.get(day) || {day, month, goals:0, assists:0, matches:0, wins:0};
    row.matches++; row.goals += goals; row.assists += assists; row.wins += Number(won);
    p.days.set(day, row); p.months.add(month); out.set(pid,p);
  }
  for (const p of out.values()) {
    const days = [...p.days.values()];
    // Stable ties choose the earliest chronological day.
    p.peakDay = days.reduce((best,d) => !best || d.goals+d.assists > best.goals+best.assists ? d : best, null);
    p.goalDay = days.reduce((best,d) => !best || d.goals > best.goals ? d : best, null);
    p.defenseAverage = p.defenseCount ? p.defenseTotal / p.defenseCount : null;
  }
  return out;
}

const contributions = (goals, assists) => [goals > 0 && count(goals,"goal"), assists > 0 && count(assists,"assist")].filter(Boolean).join(" and ");
const dayDetail = d => `On ${d.day}, you recorded ${contributions(d.goals,d.assists)} in ${count(d.matches,"match","matches")}.`;

// Select an evidence-backed narrative, not a new official award or GG Rating.
// Eligibility gates keep tiny samples out of season-long claims. Candidate
// weights prioritize demonstrable rarity (record days, full attendance,
// sustained performance), then sustained contributions and partnerships.
// Community maxima are positive evidence, including joint leaders; never
// infer a rank from a missing rating. Templates use no specific names/years.
export function buildWrappedFinale({facts, playerId, personal}) {
  const all = profiles(facts), p = all.get(playerId);
  if (!p || !p.matches) return null;
  const {matches:n, goals:g, assists:a, wins:w, peakDay:day, goalDay} = p;
  const total = g+a, share = p.teamGoals > 0 && g <= p.teamGoals ? g/p.teamGoals : null;
  const days = [...p.days.values()];
  const month = p.months.size === 1 ? [...p.months][0] : null;
  const partner = personal.bestTeammate;
  const highest = metric => Math.max(0,...[...all.values()].map(metric));
  const candidates = [];
  const add = (eligible, score, title, detail) => {
    if (eligible) candidates.push({score,title,detail});
  };
  if (n === 1) {
    const result = w ? " in a win" : "";
    return total ? {title:"Instant Impact",detail:`Your only appearance, on ${day.day}: ${contributions(g,a)}${result}.`}
      : {title:month ? `${month} Cameo` : "First Chapter", detail:`You made your season appearance on ${day.day}${result}.`};
  }
  if (n < 5) {
    if (goalDay.goals >= 4 && goalDay.matches >= 2 && goalDay.goals >= g*.7) {
      return {title:"The One-Day Explosion",detail:dayDetail(goalDay)};
    }
    if (days.length === 1 && n >= 4) return {title:"The Four-Match Marathon",
      detail:`You played ${n} matches on ${day.day}, with ${count(total,"goal contribution")} across the day.`};
    if (w > 0 && days.length === 1 && n >= 3) return {title:`The ${month} Battle`,
      detail:`You played ${n} matches on ${day.day} and earned ${count(w,"win")}.`};
    if (total > 0) return {title:"A Bright First Chapter",
      detail:`In ${count(n,"appearance")}, you recorded ${count(g,"goal")} and ${count(a,"assist")}.`};
    if (month && p.defensePeak !== null && p.defensePeak >= 8) return {title:`${month} Cameo`,
      detail:`You made ${n} appearances in ${month}, with a peak defensive performance of ${p.defensePeak}.`};
    return {title:"First Chapter",detail:`You made ${count(n,"appearance")}${month ? ` in ${month}` : ""}${p.defensePeak !== null ? `, with a peak defensive performance of ${p.defensePeak}` : ""}.`};
  }
  add(n === facts.length, 110, total/n >= .75 ? "The Ever-Present Threat" : "The Ever-Present",
    total ? `You played every match: ${n}/${facts.length}, with ${total} goal contributions in ${p.contributionGames} appearances.`
      : `You played every one of your community's ${facts.length} matches.`);
  add(goalDay.matches >= 2 && goalDay.goals >= 5 && goalDay.goals === highest(x=>x.goalDay.goals),
    105, "The Explosive Finisher",
    `You scored ${goalDay.goals} goals on ${goalDay.day} across ${count(goalDay.matches,"match","matches")}.${share !== null && share >= .5 ? ` You supplied ${percent(share)} of your teams' goals.` : ""}`);
  add(p.defenseCount >= 5 && p.defenseAverage >= 7.5 && g/n >= .5 && a/n >= .5,
    102, "The All-Rounder",
    `You recorded ${count(g,"goal")}, ${count(a,"assist")} and a ${p.defenseAverage?.toFixed(2)} average recorded defensive performance.`);
  add(p.contributionGames/n >= .8 && p.contributionRun >= 5, 85 + Math.min(10,p.contributionRun),
    "The Consistent Contributor",`You scored or assisted in ${p.contributionGames} of ${n} appearances, including ${p.contributionRun} consecutively.`);
  add(w/n>=.7 && w>=5 && w===highest(x=>x.wins), 98, "The Winning Difference",
    `You won ${w} of ${n} matches.${partner?.matchesTogether >= 3 ? ` With ${partner.name}, you won ${partner.winsTogether}/${partner.matchesTogether}.` : ""}`);
  add(p.winRun >= 5 && w/n >= .65, 87 + Math.min(7,p.winRun), "The Winning Connection",
    `You won ${p.winRun} consecutive appearances.${partner?.matchesTogether >= 3 && partner.winsTogether >=3 ? ` With ${partner.name}, you won ${partner.winsTogether}/${partner.matchesTogether}.` : ""}`);
  add(g/n>=1 && p.scoringRun >=5, 88 + Math.min(8,p.scoringRun), "The Relentless Scorer",
    `You scored ${g} goals in ${n} matches, including ${p.scoringRun} consecutive scoring appearances.`);
  add(p.defenseCount>=5 && p.defenseNines>=2 && p.defenseAverage>=7, 93, "The Defensive Wall",
    `You recorded ${p.defenseNines} defensive performances of 9.0 or above, peaking at ${p.defensePeak}.`);
  add(personal.potm >= 3 && personal.potm/n >= .3, 90, "The Matchday Spotlight",
    `You were named Player of the Match ${personal.potm} times in ${n} appearances.`);
  add(personal.bestMatches?.perfectCount >= 2, 89, "The Perfect Performances",
    `You recorded ${personal.bestMatches?.perfectCount} match ratings of exactly 10.0 across the season.`);
  add(day.matches >=2 && day.goals+day.assists>=6 && (day.goals+day.assists)/Math.max(1,total)>=.2, 83,
    `The ${day.month} Standout`,dayDetail(day));
  add(g>=3 && a>=3 && p.defenseCount>=3 && p.defenseAverage>=7,79,"The Versatile Teammate",
    `You recorded ${count(g,"goal")} and ${count(a,"assist")}, plus a peak defensive performance of ${p.defensePeak}.`);
  add(share !== null && share >= .5 && g>=5,78,"The Go-To Goalscorer",
    `You supplied ${percent(share)} of your teams' goals, scoring ${g} of ${p.teamGoals}.`);
  add(partner?.matchesTogether>=3 && partner.teamGoalShare>=75 && partner.teamGoalShare<=100 && partner.combinedGoals>=5, 77.5, "The Scoring Connection",
    `You and ${partner?.name} scored ${partner?.combinedGoals} of your teams' ${partner?.sharedTeamGoals} goals together (${partner?.teamGoalShare}%).`);
  add(partner?.matchesTogether>=3 && partner.winRate>=75 && partner.winsTogether>=3,77,"The Winning Connection",
    `You and ${partner?.name} won ${partner?.winsTogether} of ${partner?.matchesTogether} matches together.`);
  add(g/n>=1 && g>=5,72,"The Finisher",`You scored ${g} goals in ${n} appearances, averaging ${Number((g/n).toFixed(2))} per match.`);
  add(a>=4 && a>=g && a/n>=.5,71,"The Playmaker",`You registered ${a} assists in ${n} appearances.`);
  add(p.defenseCount>=5 && p.defenseAverage>=7,70,"The Reliable Defender",
    `Across ${p.defenseCount} rated appearances, your average recorded defensive performance was ${p.defenseAverage?.toFixed(2)}.`);
  add(total>=3,60,"The Team Contributor",`You recorded ${count(g,"goal")} and ${count(a,"assist")} across ${n} appearances.`);
  add(true,0,"Part of the Story",`You made ${n} appearances across ${count(days.length,"matchday")}, with ${count(w,"win")}.`);
  candidates.sort((left,right)=>right.score-left.score);
  const {title,detail} = candidates[0];
  return {title,detail};
}
