// Presentation evidence derived from the same normalized season facts as
// Wrapped. No independent dates, score interpretation or award decisions.
import { seasonMonth, SEASON_TIME_ZONE } from "../../shared/seasonCalendar.js";
import { buildStatistics, id, sortOverall, sortOffensive, sortDefensive, sortGoldenBoot, sortPlaymaker } from "./statistics.js";
import { effectiveMatchRating } from "./ratings/index.js";

const dateLabel = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: SEASON_TIME_ZONE });
const day = value => dateLabel.format(new Date(value));
const winner = s => s.scoreA > s.scoreB ? "A" : s.scoreB > s.scoreA ? "B" : null;
const total = s => s.scoreA + s.scoreB;
const margin = s => Math.abs(s.scoreA - s.scoreB);
const own = (f, pid) => pid !== null && f.participants.has(pid);
const count = (f, prop, pid) => f[prop].get(pid) || 0;
const sum = (rows, prop, pid) => rows.reduce((n, f) => n + count(f, prop, pid), 0);
const win = (f, pid) => own(f, pid) && winner(f.summary) === f.participants.get(pid).team;
const personalValue = (value, label, detail) => ({ value: String(value), label, ...(detail ? { detail } : {}) });
const group = (label, rows) => ({ label, rows });
const fmt = n => String(Number(n.toFixed(2)));
const plural = (n, word) => n + " " + word + (n === 1 ? "" : "s");
const allAwardSorts = { player: sortOverall, offensive: sortOffensive, defensive: sortDefensive, "golden-boot": sortGoldenBoot, "assist-leader": sortPlaymaker, clasico: sortOverall };

function rankRows(rows, key, pid) {
  const sorted = rows.filter(row => row[key] > 0).sort((a, b) => b[key] - a[key] || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  let rank = 0, previous = null;
  return sorted.map((row, index) => {
    if (row[key] !== previous) { rank = index + 1; previous = row[key]; }
    return { label: row.name, value: String(row[key]), rank, mine: row.id === pid };
  });
}

function matchRow(f, pid, extra = "") {
  const s = f.summary;
  const played = own(f, pid);
  const side = f.participants.get(pid)?.team;
  const result = winner(s) === null ? "D" : winner(s) === side ? "W" : "L";
  return {
    label: s.name + " · " + day(s.date),
    value: s.scoreA + "–" + s.scoreB,
    detail: [s.teamA + " vs " + s.teamB, extra, pid === null ? "" : played ? ({W:"Won",D:"Drew",L:"Lost"}[result]) + " · " + plural(count(f, "goals", pid), "goal") + " · " + plural(count(f, "assists", pid), "assist") : "You did not play"].filter(Boolean).join(" · "),
    mine: played,
  };
}

// The honours board retains a stationary final review. Other evidence
// belongs to the specific reveal, not an unrelated end screen.
function evidenceBeat(headline, groups, personal, tone = "purple", eyebrow = "THE FULL PICTURE") {
  const nonempty = groups.filter(g => g.rows.length);
  return { style: "list", tone, eyebrow, headline, detail: "Scroll to explore. Tap right to continue.", groups: nonempty, items: nonempty.flatMap(g => g.rows).slice(0, 3), ...(personal ? { personal } : {}) };
}

export function personalizeWrappedHighlights({ chapters, panels, secondary, players, period, facts, streaks, personal, community, preview, legacyClubMatchIds, winningRuns }) {
  const pid = personal?.playerId ?? null;
  const myFacts = facts.filter(f => own(f, pid));
  const byChapter = new Map(chapters.map(ch => [ch.id, ch]));
  const beat = (ch, headline) => byChapter.get(ch)?.beats.find(b => b.headline === headline);
  const set = (ch, headline, value, label, detail) => {
    const b = beat(ch, headline);
    if (b && personal) b.personal = personalValue(value, label, detail);
  };
  const ownMatches = rows => rows.filter(f => own(f, pid));
  const ownLine = rows => {
    const my = ownMatches(rows);
    return personal && personalValue(my.length + "/" + rows.length, "YOUR APPEARANCES", plural(my.filter(f => win(f, pid)).length, "win") + " · " + plural(sum(my, "goals", pid), "goal") + " · " + plural(sum(my, "assists", pid), "assist"));
  };

  // Remember old beat objects before consolidating example pages. The face
  // remapping below is identity based, not fragile numeric offsets.
  const oldTarget = new Map([...panels, ...secondary.map(x => x.panel)].map(p => [p, byChapter.get(p.chapterId)?.beats[p.beatIndex]]));
  const end = (ch, b) => {
    const chapter = byChapter.get(ch);
    if (!chapter || !b.groups.length) return;
    chapter.beats = chapter.beats.filter(entry => entry.style !== "list" && !["At your peak", "All five, again", "The clean-sweep scorers"].includes(entry.headline));
    chapter.beats.push(b);
  };
  const getEnd = ch => byChapter.get(ch)?.beats.at(-1);
  const attach = (ch, headline, groups) => {
    const target = beat(ch, headline);
    const valid = groups.filter(g => g.rows.length);
    if (!target || !valid.length) return;
    target.groups = valid;
    target.inline = true;
  };
  const removeExamples = ch => {
    const chapter = byChapter.get(ch);
    if (chapter) chapter.beats = chapter.beats.filter(entry => entry.inline || (entry.style !== "list" && !["At your peak", "All five, again", "The clean-sweep scorers"].includes(entry.headline)));
  };

  const memberIds = new Set(facts.flatMap(f => [...f.participants.keys()]));
  const rows = players.filter(p => memberIds.has(id(p))).map(p => {
    const playerId = id(p);
    return { id: playerId, name: p.name, scoring: streaks.get(playerId)?.maximum || 0,
      winning: winningRuns.get(playerId)?.count || 0,
      hat: facts.filter(f => count(f, "goals", playerId) >= 3).length, sweeps: 0 };
  });
  const byId = new Map(rows.map(row => [row.id, row]));
  const sweepMatches = [];
  const sweepByPlayer = new Map();
  for (const f of facts) {
    const s = f.summary, side = winner(s);
    if (!side || (side === "A" ? s.scoreA : s.scoreB) !== 5) continue;
    for (const [playerId, goals] of f.goals) {
      const row = byId.get(playerId);
      if (goals !== 5 || f.participants.get(playerId)?.team !== side || !row) continue;
      row.sweeps++;
      sweepMatches.push(matchRow(f,pid,row.name + " · 5 goals"));
      if (!sweepByPlayer.has(playerId)) sweepByPlayer.set(playerId,[]);
      sweepByPlayer.get(playerId).push(f);
    }
  }
  const me = byId.get(pid) || { scoring: 0, winning: 0, hat: 0, sweeps: 0 };

  if (personal) {
    set("community", "A year under the lights", personal.matches + "/" + community.matches, "YOUR MATCHES");
    set("community", "Days on the pitch", new Set(myFacts.map(f => day(f.summary.date))).size, "YOUR MATCHDAYS");
    set("community", "The players who made it", personal.matches ? "YOU" : "0", personal.matches ? "ONE OF " + community.players + " BALLERS" : "YOUR APPEARANCES");
    set("community", "Goals on the record", personal.goals, "YOUR GOALS");
    set("community", "Assists on the record", personal.assists, "YOUR ASSISTS");
    const monthBeat = byChapter.get("months")?.beats.find(b => b.style === "months");
    if (monthBeat) {
      const myMonths = new Map();
      for (const f of myFacts) {
        const month = seasonMonth(f.summary.date);
        myMonths.set(month, (myMonths.get(month) || 0) + 1);
      }
      monthBeat.items = monthBeat.items.map((row, i) => ({ ...row, personal: String(myMonths.get(community.months[i].month) || 0) }));
      const best = community.busiestMonth;
      const tied = community.months.filter(m => m.matches === best.matches);
      monthBeat.personal = personalValue(tied.length === 1 ? (myMonths.get(best.month) || 0) + "/" + best.matches : tied.reduce((n, m) => n + (myMonths.get(m.month) || 0), 0) + "/" + tied.reduce((n, m) => n + m.matches, 0), "YOUR APPEARANCES IN " + (tied.length === 1 ? best.name.toUpperCase() : "THE BUSIEST MONTHS"));
    }
  }

  if (community.matchdays.peak) {
    const matches = facts.filter(f => day(f.summary.date) === community.matchdays.peak.date);
    const title = community.matchdays.peak.ties === 1 ? "Highest-scoring matchday" : "A joint-highest-scoring matchday";
    set("months", title, plural(sum(matches, "goals", pid), "goal") + " · " + plural(sum(matches, "assists", pid), "assist"), "YOUR CONTRIBUTION", plural(ownMatches(matches).length, "appearance") + " that day");
    attach("months", title, [group("Matches on " + community.matchdays.peak.date, matches.map(f => matchRow(f,pid)))]);
  }

  if (byChapter.has("thrillers")) {
    const highest = facts.filter(f => total(f.summary) === community.highestScoringMatches.goals);
    const biggest = facts.filter(f => margin(f.summary) === community.biggestWins.margin && winner(f.summary));
    const tight = facts.filter(f => margin(f.summary) === 1);
    const shutouts = facts.filter(f => winner(f.summary) && Math.min(f.summary.scoreA, f.summary.scoreB) === 0);
    const sets = [
      ["Most goals in one match", "Highest-scoring matches", highest],
      ["The biggest margin", "Biggest wins", biggest],
      ["Just one goal in it", "One-goal thrillers", tight],
      ["Nothing got past them", "Shutout wins", shutouts],
    ];
    for (const [title, label, subset] of sets) {
      const b = beat("thrillers", title); if (personal && b) b.personal = ownLine(subset);
      attach("thrillers", title, [group(label, subset.map(f=>matchRow(f,pid)))]);
    }
    removeExamples("thrillers");
  }

  if (byChapter.has("sweeps")) {
    set("sweeps", "Clean sweeps", me.sweeps, "YOUR FIVE-GOAL SWEEPS", "All five goals in a five-goal win.");
    attach("sweeps", "Clean sweeps", [group("All five scorers",rankRows(rows,"sweeps",pid)),group("The matches",sweepMatches)]);
    // Each winner reveal includes the viewer's involvement in those same matches.
    for (const [playerId, matches] of sweepByPlayer) {
      const name=byId.get(playerId).name;
      // Identical names cannot identify a winner slide unambiguously.
      // All matches remain accessible in Clean sweeps.
      if (rows.filter(r=>r.name===name).length!==1) continue;
      const b=beat("sweeps",name);
      if (b && personal) b.personal=ownLine(matches);
      attach("sweeps",name,[group(name+"'s five-goal wins",matches.map(f=>matchRow(f,pid,name+" · 5 goals")))]);
    }
    removeExamples("sweeps");
  }

  if (byChapter.has("streaks")) {
    const scoring = rankRows(rows, "scoring", pid), winning = rankRows(rows, "winning", pid), hat = rankRows(rows, "hat", pid);
    const rankingDetail = ranked => {
      const mine = ranked.find(row => row.mine);
      return mine ? (mine.rank===1 ? (ranked.filter(r=>r.rank===1).length>1 ? "You share the community record!" : "You lead the community!") : "Rank " + mine.rank + " of " + ranked.length) : "No qualifying performance this season";
    };
    set("streaks", "Longest scoring streak", me.scoring, "YOUR SCORING STREAK", rankingDetail(scoring));
    set("streaks", "Longest winning streak", me.winning, "YOUR WINNING STREAK", rankingDetail(winning));
    set("streaks", "The three-goal club", me.hat, "YOUR 3+ GOAL PERFORMANCES", rankingDetail(hat));
    attach("streaks","Longest scoring streak",[group("Scoring streak ranking",scoring)]);
    attach("streaks","Longest winning streak",[group("Winning streak ranking",winning)]);
    attach("streaks","The three-goal club",[group("3+ goals in a match",hat)]);
    removeExamples("streaks");
  }

  if (byChapter.has("perfect") && personal?.bestMatches) {
    const best = personal.bestMatches;
    const tied = myFacts.filter(f => {
      const rating = effectiveMatchRating(f.participants.get(pid));
      return rating !== null && Number(rating.toFixed(2)) === best.rating;
    });
    const title=best.perfectCount>0?"The perfect ten":"Your highest-rated match";
    attach("perfect",title,[group("Highest-rated appearances",tied.map(f=>matchRow(f,pid,"Rating "+best.rating)))]);
    removeExamples("perfect");
  }

  if (byChapter.has("rivalries")) {
    const legacy = new Set(legacyClubMatchIds.map(String));
    const club = facts.filter((f, i) => period[i].classification ? period[i].classification.clubMatch === true : legacy.has(f.summary.matchId));
    for (const [title, subset] of [["El Clásico matches", facts.filter(f => f.clasico)], ["Club football", club]]) {
      const b = beat("rivalries", title); if (b && personal) b.personal = ownLine(subset);
      attach("rivalries",title,[group(title,subset.map(f=>matchRow(f,pid)))]);
    }
  }

  if (byChapter.has("honours")) {
    const honours = byChapter.get("honours");
    const seasonStats = personal ? buildStatistics(players, period) : [];
    const rivalryStats = personal ? buildStatistics(players, period.filter((_, i) => facts[i].clasico), { minimumMatches: 3 }) : [];
    const label = preview ? "PROVISIONAL HONOURS" : "SEASON HONOURS";
    for (const award of community.awards) {
      const reveal = honours.beats.find(b => b.style === "stat" && b.headline === award.title);
      if (!reveal || !personal) continue;
      const eligible = (award.type === "clasico" ? rivalryStats : seasonStats).filter(s => {
        if (["player", "clasico"].includes(award.type)) return s.ggRating !== null;
        if (award.type === "defensive") return s.eligible && s.defensiveEligible;
        if (award.type === "golden-boot") return s.eligible && s.goals > 0;
        if (award.type === "assist-leader") return s.eligible && s.assists > 0;
        return s.eligible && s.offensiveRating !== null;
      }).sort(allAwardSorts[award.type]);
      const rank = eligible.findIndex(s => s.playerId === pid);
      const stat = eligible[rank]?.[award.metric];
      const kind = award.metric === "goals" ? "goals" : award.metric === "assists" ? "assists" : "rating";
      reveal.personal = rank >= 0 && Number.isFinite(stat)
        ? personalValue(fmt(stat), "YOUR " + kind.toUpperCase(), award.playerId === pid ? (preview ? "You lead this provisional category." : "You earned this honour.") : "Position " + (rank + 1) + " of " + eligible.length + " eligible players")
        : personalValue("—", "YOUR RESULT", "Not eligible for this category");
    }
    const awards = community.awards.map(a => ({
      label: a.title, value: a.playerName, detail: String(a.value) + (a.metric === "goals" ? " goals" : a.metric === "assists" ? " assists" : " rating") + (preview ? " · not finalized" : " · finalized"),
      mine: a.playerId === pid,
    }));
    end("honours", evidenceBeat("The honours board", [group(preview ? "Provisional season leaders" : "Season honours", awards)], personal && personalValue(personal.awards.length, preview ? "YOUR PROVISIONAL HONOURS" : "YOUR SEASON HONOURS", preview ? "Finalized at midnight IST." : "Finalized awards for 2026."), "gold", label));
  }

  // Preserve the original mapping for unaffected faces; removed example
  // pages resolve to a real reveal rather than an out-of-range index.
  for (const [p, target] of oldTarget) {
    const chapter = byChapter.get(p.chapterId);
    if (!chapter) continue;
    const i = chapter.beats.indexOf(target);
    p.beatIndex = i >= 0 ? i : chapter.beats.length - 1;
  }

  for (const [id,headline] of [["thrillers","Most goals in one match"],["sweeps","Clean sweeps"],["streaks","Longest scoring streak"],["perfect",personal?.bestMatches?.perfectCount?"The perfect ten":"Your highest-rated match"],["duo-night","Together you delivered"]]) {
    const panel=panels.find(p=>p.chapterId===id);
    const chapter=byChapter.get(id);
    const target=beat(id,headline) || chapter?.beats.find(b=>b.inline);
    if(panel&&target) panel.beatIndex=chapter.beats.indexOf(target);
  }
  if (!personal) return;
  const setFace = (p, ch, b, title, value, detail, eyebrow = "YOUR 2026") => {
    if (!p || !b) return;
    Object.assign(p, { chapterId: ch, title, value: String(value), detail, scope: "personal", eyebrow, beatIndex: byChapter.get(ch).beats.indexOf(b) });
  };
  const main = ch => panels.find(p => p.chapterId === ch);
  const extra = (ch, title) => secondary.find(x => x.panel.chapterId === ch && x.panel.title === title);
  const addExtra = (ch, b, title, value, detail, priority) => {
    if (!b) return;
    const p = {}; setFace(p, ch, b, title, value, detail); secondary.push({ priority, panel: p });
  };
  // Six secondary faces remain in the densest 13-chapter story. Reserve
  // those for personal totals and records, ahead of redundant community
  // totals. All primary chapters and both opposite poles remain accessible.
  setFace(main("community"), "community", beat("community", "A year under the lights"), "Your matches", personal.matches, "Of " + community.matches + " recorded matches");
  const goalsFace = extra("community", "Goals on the record");
  const assistsFace = extra("community", "Recorded assists");
  for (let i = secondary.length - 1; i >= 0; i--) if (secondary[i].panel.chapterId === "contributions" && ["Your goals", "Your assists"].includes(secondary[i].panel.title)) secondary.splice(i, 1);
  if (goalsFace) { setFace(goalsFace.panel, "community", beat("community", "Goals on the record"), "Your goals", personal.goals, "Of " + community.goals + " community goals"); goalsFace.priority = 0; }
  if (assistsFace) { setFace(assistsFace.panel, "community", beat("community", "Assists on the record"), "Your assists", personal.assists, "Of " + community.recordedAssists + " recorded assists"); assistsFace.priority = 1; }
  const monthBeat = byChapter.get("months")?.beats.find(b => b.style === "months");
  if (monthBeat?.personal) setFace(main("months"), "months", monthBeat, "Busiest month", monthBeat.personal.value, monthBeat.personal.label === "YOUR APPEARANCES IN THE BUSIEST MONTHS" ? "Your appearances in the tied months" : "Your appearances in " + (community.busiestMonth?.name || "the busiest month"));
  const scoreBeat = beat("thrillers", "Most goals in one match");
  if (scoreBeat?.personal) setFace(main("thrillers"), "thrillers", scoreBeat, "Highest-scoring matches", scoreBeat.personal.value, "Your appearances");
  const marginBeat = beat("thrillers", "The biggest margin"), marginFace = extra("thrillers", "Biggest win");
  if (marginBeat?.personal && marginFace) { setFace(marginFace.panel, "thrillers", marginBeat, "Biggest wins", marginBeat.personal.value, "Your appearances"); marginFace.priority = 4; }
  setFace(main("sweeps"), "sweeps", beat("sweeps","Clean sweeps"), "Your clean sweeps", me.sweeps, "All five goals in a win");
  const scoringBeat = beat("streaks", "Longest scoring streak"), winBeat = beat("streaks", "Longest winning streak"), hatBeat = beat("streaks", "The three-goal club");
  const records = [[scoringBeat, "Your scoring streak", me.scoring, "Consecutive scoring appearances"], [hatBeat, "Your 3+ goal matches", me.hat, "Games with at least 3 goals"], [winBeat, "Your win streak", me.winning, "Consecutive appearances won"]].filter(([b]) => b);
  if (records.length) {
    setFace(main("streaks"), "streaks", ...records[0]);
    records.slice(1).forEach(([b,title,value,detail],i) => addExtra("streaks", b, title, value, detail, 2 + i));
  }
  if (personal.bestTeammate) setFace(main("duo"), "duo", beat("duo", "Your winning combination"), "Best teammate", personal.bestTeammate.name, personal.bestTeammate.winsTogether + " wins in " + personal.bestTeammate.matchesTogether + " together");
  const rivalry = main("rivalries"), rivalryBeat = beat("rivalries", "El Clásico matches") || beat("rivalries", "Club football");
  if (rivalryBeat?.personal) setFace(rivalry, "rivalries", rivalryBeat, rivalryBeat.headline === "Club football" ? "Your Club matches" : "Your El Clásico matches", rivalryBeat.personal.value, "Your appearances");
  const clubFace = extra("rivalries","Club matches"), clubBeat = beat("rivalries","Club football");
  if (clubFace && clubBeat?.personal) setFace(clubFace.panel,"rivalries",clubBeat,"Your Club matches",clubBeat.personal.value,"Your appearances");
  setFace(main("personal"), "personal", beat("personal", "Your results"), "Your match wins", personal.wins, [personal.wins + "W", ...(personal.draws ? [personal.draws + "D"] : []), personal.losses + "L"].join(" · "));
  const repeatedWins = extra("personal", "Your match wins");
  if (repeatedWins) secondary.splice(secondary.indexOf(repeatedWins), 1);
  setFace(main("honours"), "honours", getEnd("honours"), "Your honours", personal.awards.length, preview ? "Provisional until midnight IST" : "Finalized season honours", preview ? "PROVISIONAL HONOURS" : "YOUR HONOURS");
}
