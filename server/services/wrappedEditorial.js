// The editorial story is derived from the same season-filtered facts as
// the original recap. Keep the legacy cinematic payload during deployment
// so a front-end/back-end version mismatch cannot break Wrapped.
import { SEASON_TIME_ZONE } from "../../shared/seasonCalendar.js";
import { buildStatistics, id, sortOverall, sortOffensive, sortDefensive, sortGoldenBoot, sortPlaymaker } from "./statistics.js";
import { effectiveMatchRating } from "./ratings/index.js";

const dates = new Intl.DateTimeFormat("en-GB", { day:"numeric", month:"short", timeZone:SEASON_TIME_ZONE });
const disp = n => String(n ?? "—");
const score = f => f.summary.scoreA + f.summary.scoreB;
const margin = f => Math.abs(f.summary.scoreA - f.summary.scoreB);
const winSide = f => f.summary.scoreA === f.summary.scoreB ? null : f.summary.scoreA > f.summary.scoreB ? "A" : "B";
const count = (f,key,pid) => f[key].get(pid) || 0;
const round = n => Number.isFinite(n) ? Number(n.toFixed(2)) : null;
const sortByAward = { player:sortOverall, offensive:sortOffensive, defensive:sortDefensive, "golden-boot":sortGoldenBoot, "assist-leader":sortPlaymaker, clasico:sortOverall };

function ranking(rows, key, pid) {
  const sorted = rows.map(r=>({name:r.name, id:r.id, n:r[key]})).filter(r=>Number.isFinite(r.n) && r.n>=0)
    .sort((a,b)=>b.n-a.n || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  let previous=null, rank=0;
  return sorted.map((r,i)=>{
    if (previous!==r.n) { previous=r.n;rank=i+1; }
    return {name:r.name,n:r.n,rank,mine:r.id===pid};
  });
}
// Reuse the exact canonical run and tie ordering already used by the headline.
function streakTimeline(players, runs, pid, winning) {
  const ranked = players.flatMap(p => {
    const playerId=id(p), run=runs.get(playerId), n=winning?run?.count:run?.maximum;
    if (!n) return [];
    return [{id:playerId,name:p.name,n,from:run.from,to:run.to,
      active:winning?run.active:run.current===run.maximum}];
  }).sort((a,b)=>b.n-a.n || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  let rank=0,previous=null;
  return ranked.map((r,i)=>{
    if(previous!==r.n){previous=r.n;rank=i+1;}
    return {name:r.name,n:r.n,rank,mine:r.id===pid,
      from:dates.format(new Date(r.from)),to:dates.format(new Date(r.to)),active:r.active};
  });
}
function matchRecord(f,pid) {
  const part = f.participants.get(pid), winning=winSide(f);
  return {id:f.summary.matchId, date:dates.format(new Date(f.summary.date)), name:f.summary.name,
    teamA:f.summary.teamA, teamB:f.summary.teamB, a:f.summary.scoreA, b:f.summary.scoreB,
    played:Boolean(part), result:part?winning===null?"D":winning===part.team?"W":"L":null,
    goals:count(f,"goals",pid),assists:count(f,"assists",pid)};
}
function podiumsFor(awards,players,period,facts,pid) {
  const all=buildStatistics(players,period), rivalry=buildStatistics(players,period.filter((_,i)=>facts[i].clasico),{minimumMatches:3});
  return Object.fromEntries(awards.map(a=>{
    const pool=(a.type==="clasico"?rivalry:all).filter(r=>{
      if (a.type==="player"||a.type==="clasico") return r.ggRating!==null;
      if (a.type==="defensive") return r.eligible&&r.defensiveEligible;
      if (a.type==="golden-boot") return r.eligible&&r.goals>0;
      if (a.type==="assist-leader") return r.eligible&&r.assists>0;
      return r.eligible&&r.offensiveRating!==null;
    }).sort(sortByAward[a.type]);
    // Persisted honours are authoritative. If corrected records no longer
    // match, never claim an unrecorded historical podium.
    if (pool[0]?.playerId!==a.playerId || round(pool[0]?.[a.metric])!==round(a.value)) return [a.title,{unavailable:true,rows:[]}];
    const rank=pool.findIndex(r=>r.playerId===pid);
    const rows=[...pool.slice(0,3),...(rank>=3?[pool[rank]]:[])].map(r=>({name:r.name,value:round(r[a.metric]),rank:pool.indexOf(r)+1,mine:r.playerId===pid}));
    return [a.title,{rows,eligible:rank>=0}];
  }));
}

// Use the same active-player rates and official eligible ratings as the season
// statistics. A missing rating stays null (not a zero on the radar).
function footballFingerprint(statRows, official, pid, matchCount) {
  const active=statRows.map(row=>{
    const stat=official.get(row.id);
    return {id:row.id,goals:row.goals/row.matches,assists:row.assists/row.matches,
      offensive:stat?.offensiveRating??null,defensive:stat?.defensiveRating??null,
      wins:row.wins/row.matches*100,attendance:row.matches/matchCount*100};
  });
  const self=active.find(row=>row.id===pid);
  if(!self)return null;
  const axes=[["goals","Goals / match","rate"],["assists","Assists / match","rate"],
    ["offensive","Offensive","rating"],["defensive","Defensive","rating"],
    ["wins","Win rate","percent"],["attendance","Attendance","percent"]].map(([key,label,unit])=>{
      const values=active.map(row=>row[key]).filter(Number.isFinite);
      const scale=unit==="rate"?(Math.max(0,...values)||1):unit==="rating"?10:100;
      const mean=values.length?values.reduce((n,v)=>n+v,0)/values.length:null;
      return {key,label,unit,scale,value:self[key],mean};
    });
  const edge=axes.filter(a=>Number.isFinite(a.value)&&Number.isFinite(a.mean)&&a.value>a.mean)
    .sort((a,b)=>(b.value-b.mean)/b.scale-(a.value-a.mean)/a.scale)[0]?.key??null;
  return {axes,edge};
}

export function buildWrappedEditorial({year=2026,players,period,facts,community,personal,chapters,keepsake,preview,legacyClubMatchIds=[],allCleanSweeps,streaks,winningRuns}) {
  // A zero-match recap keeps its simple existing opening/closing path.
  if (!facts.length) return null;
  const pid=personal?.playerId??null, roster=new Map(players.map(p=>[id(p),p.name]));
  const memberIds=new Set(facts.flatMap(f=>[...f.participants.keys()]));
  const statRows=players.filter(p=>memberIds.has(id(p))).map(p=>{
    const playerId=id(p), mine=facts.filter(f=>f.participants.has(playerId));
    return {id:playerId,name:p.name,matches:mine.length,wins:mine.filter(f=>winSide(f)===f.participants.get(playerId).team).length,
      goals:mine.reduce((n,f)=>n+count(f,"goals",playerId),0),assists:mine.reduce((n,f)=>n+count(f,"assists",playerId),0),
      perfect:mine.filter(f=>effectiveMatchRating(f.participants.get(playerId))===10).length,
      cleanSheets:mine.filter(f=>f.participants.get(playerId).team==="A"?f.summary.scoreB===0:f.summary.scoreA===0).length,
      potm:period.filter(m=>m.votingClosed&&id(m.motmWinner)===playerId).length};
  });
  const rankings=Object.fromEntries(["matches","wins","goals","assists","perfect","cleanSheets","potm"].map(key=>[key,ranking(statRows,key,pid)]));
  const opponents=new Map();
  for(const f of facts){
    const me=f.participants.get(pid);if(!me)continue;
    for(const [other,part] of f.participants){
      if(other===pid||part.team===me.team||!roster.has(other))continue;
      const r=opponents.get(other)||{id:other,name:roster.get(other),n:0,w:0,l:0,d:0};r.n++;
      const w=winSide(f);if(w===null)r.d++;else if(w===me.team)r.w++;else r.l++;opponents.set(other,r);
    }
  }
  const allOpponents=[...opponents.values()].sort((a,b)=>b.n-a.n||a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
  const rivals=allOpponents.filter(r=>r.n===allOpponents[0]?.n).map(r=>({name:r.name,n:r.n,w:r.w,l:r.l,d:r.d}));
  const old=(chapter,title)=>chapters.find(c=>c.id===chapter)?.beats.find(b=>b.headline===title);
  const month=chapters.find(c=>c.id==="months")?.beats.find(b=>b.style==="months");
  const scoring=old("streaks","Longest scoring streak"),winning=old("streaks","Longest winning streak"),hat=old("streaks","The three-goal club");
  const clean=old("sweeps","Clean sweeps");
  const maxScore=facts.reduce((n,f)=>Math.max(n,score(f)),0);
  const highest=facts.filter(f=>score(f)===maxScore);
  const biggestMargin=facts.reduce((n,f)=>Math.max(n,margin(f)),0);
  const biggest=biggestMargin>0?facts.filter(f=>margin(f)===biggestMargin):[];
  const peak=community.matchdays.peak?facts.filter(f=>dates.format(new Date(f.summary.date))===community.matchdays.peak.date):[];
  const tight=facts.filter(f=>margin(f)===1),shutouts=facts.filter(f=>winSide(f)&&Math.min(f.summary.scoreA,f.summary.scoreB)===0);
  const same=(a,b)=>a.length===b.length&&a.every(x=>b.includes(x));
  const extraTight=same(highest,tight)?[]:tight.filter(f=>!highest.includes(f));
  const extraShutouts=same(biggest,shutouts)?[]:shutouts.filter(f=>!biggest.includes(f));
  const matchSets={peak:peak.map(f=>matchRecord(f,pid)),highest:highest.map(f=>matchRecord(f,pid)),biggest:biggest.map(f=>matchRecord(f,pid)),tight:extraTight.map(f=>matchRecord(f,pid)),shutouts:extraShutouts.map(f=>matchRecord(f,pid))};
  const legacy=new Set(legacyClubMatchIds.map(String));
  const club=facts.filter((f,i)=>period[i].classification?period[i].classification.clubMatch===true:legacy.has(f.summary.matchId));
  const clasico=facts.filter(f=>f.clasico);
  matchSets.clasico=clasico.map(f=>matchRecord(f,pid));
  matchSets.club=club.map(f=>matchRecord(f,pid));
  const streakTimelines={scoring:streakTimeline(players,streaks,pid,false),winning:streakTimeline(players,winningRuns,pid,true)};
  const allRatingValues=facts.flatMap(f=>[...f.participants.values()].map(effectiveMatchRating).filter(x=>x!==null));
  const highRating=allRatingValues.length?allRatingValues.reduce((n,r)=>Math.max(n,r),-Infinity):null;
  const personalRow=statRows.find(row=>row.id===pid);
  const seasonStats=new Map(buildStatistics(players,period).map(row=>[row.playerId,row]));
  const fingerprint=footballFingerprint(statRows,seasonStats,pid,facts.length);
  const seasonImpact=[
    {key:"matches",label:"Matches",total:facts.length,own:personal?personalRow?.matches??0:null},
    {key:"goals",label:"Goals",total:community.goals,own:personal?personalRow?.goals??0:null},
    {key:"assists",label:"Assists",total:community.recordedAssists,own:personal?personalRow?.assists??0:null},
    {key:"clean-sheets",label:"Clean sheets",total:facts.reduce((n,f)=>n+Number(f.summary.scoreA===0)+Number(f.summary.scoreB===0),0),own:personal?personalRow?.cleanSheets??0:null},
  ];
  const factById=new Map(facts.map(f=>[f.summary.matchId,f]));
  const sweepPlayers=(allCleanSweeps?.players??[]).map(row=>({
    name:row.name,count:row.count,mine:row.playerId===pid,
    matches:row.matches.map(m=>matchRecord(factById.get(m.matchId),pid)),
  })).sort((a,b)=>a.count-b.count||a.name.localeCompare(b.name));
  // Equal top counts are joint records; reveal in ascending count order.
  const model={rankings,matchSets,month,scoring,winning,hat,clean,seasonImpact,fingerprint,sweepPlayers,streakTimelines,
    opponents:rivals,ownDays:new Set(facts.filter(f=>f.participants.has(pid)).map(f=>dates.format(new Date(f.summary.date)))).size,ownResults:facts.filter(f=>f.participants.has(pid)).map(f=>matchRecord(f,pid)),
    highRating:round(highRating),highRatingHolders:highRating===null?[]:players.filter(p=>facts.some(f=>effectiveMatchRating(f.participants.get(id(p)))===highRating)).map(p=>p.name),
    rivalry:{clasico:clasico.filter(f=>f.participants.has(pid)).length,club:club.filter(f=>f.participants.has(pid)).length},
    podiums:podiumsFor(community.awards,players,period,facts,pid)};
  // Scope-safe model contains no hidden contact or account identity fields.
  const out=[], targets=new Map();
  const add=(chapter,title,kind,scope,key,question,answer,tone="purple",holdMs=5600,interactive=false)=>{
    let ch=out.at(-1);
    if(ch?.id!==chapter){ch={id:chapter,title,kind,scope,beats:[]};out.push(ch);}
    ch.beats.push({style:"editorial",tone,headline:question,editorial:{key,phase:"question",kind,holdMs:3500}});
    targets.set(key,{chapterId:chapter,beatIndex:ch.beats.length});
    ch.beats.push({style:"editorial",tone,headline:answer,editorial:{key,phase:"answer",kind,holdMs,interactive}});
  };
  add("community","The season","pitch","community","attendance","How much football did we play?","A year under the lights","purple",6200);
  add("community","The season","pitch","community","days","How many days did we spend on the pitch?","Days on the pitch","mint",5200);
  add("community","The season","ribbon","community","impact","How many times did we change the scoreline?","Goals and assists on the record","purple",7400);
  if(month) add("months","Matchday rhythm","tunnel","community","rhythm","When did the pitch get busiest?","The busiest month","purple",6500);
  if(peak.length) add("months","Matchday rhythm","tunnel","community","matchday","Which day had the most goals?",community.matchdays.peak?.ties>1?"A joint-highest-scoring matchday":"Highest-scoring matchday","gold",7500,true);
  if(highest.length&&score(highest[0])>0) add("thrillers","Matchday classics","ribbon","community","thriller","How many goals could fit into a single match?","Most goals in one match","purple",7500,true);
  if(biggest.length&&!same(highest,biggest)) add("thrillers","Matchday classics","ribbon","community","margin","What was the most decisive result?","The biggest margin","gold",7500,true);
  if(extraTight.length) add("thrillers","Matchday classics","ribbon","community","tight","Which other games came down to one goal?","One-goal thrillers","purple",7000,true);
  if(extraShutouts.length) add("thrillers","Matchday classics","ribbon","community","shutouts","Which other sides kept a clean sheet?","Other shutout wins","gold",7000,true);
  if(clean&&community.cleanSweeps.count) {
    add("sweeps","The five-goal feat","pitch","community","rare","Could one Baller score all five?","Clean sweeps","gold",6500);
    const beats=out.at(-1).beats;
    if(sweepPlayers.length)beats.at(-1).editorial.replayThrough=true;
    sweepPlayers.forEach((_,i)=>beats.push({style:"editorial",tone:"gold",headline:"All five. One Baller.",
      editorial:{key:"rare-player",phase:"answer",kind:"pitch",holdMs:8000,interactive:true,playerIndex:i,replayThrough:i<sweepPlayers.length-1}}));
  }
  if(hat?.groups?.[0]?.rows.length) add("streaks","The record runs","ribbon","community","hat","Who joined the three-goal club most often?","The three-goal club","purple",6500,true);
  const appendDetails=(key,headline,tone,kind)=>{
    const beats=out.at(-1).beats;
    beats.at(-1).editorial.replayThrough=true;
    beats.push({style:"editorial",tone,headline,editorial:{key,phase:"answer",kind,holdMs:8000,interactive:true}});
  };
  if(scoring?.groups?.[0]?.rows.length) {
    add("streaks","The record runs","ribbon","community","scoring-streak","How long could a Baller keep scoring?","Longest scoring streak","purple",6600,true);
    appendDetails("scoring-dates","The run that made history","purple","ribbon");
  }
  if(winning?.groups?.[0]?.rows.length) {
    add("streaks","The record runs","pitch","community","winning-streak","Who kept winning, game after game?","Longest winning streak","gold",6600,true);
    appendDetails("winning-dates","The winning run in dates","gold","pitch");
  }
  if(rankings.wins[0]?.n>0) add("personal","The winning standard","pitch","community","results","Who won more matches than anyone?","The winning standard","purple",6600);
  if(highRating!==null) add("perfect","The high point","season","community","performance","Who reached the highest match rating?","At the highest level","gold",6500);
  if(rankings.potm[0]?.n>0) add("potm","Player of the Match","season","community","potm","Who collected the most matchday awards?","The spotlight","gold",6200,true);
  if(rivals.length) add("opponent","Across the pitch","duo","personal","opponent","Who did you keep meeting on the other side?","Your most-faced rivals","purple",7000);
  if(personal?.bestTeammate) add("duo","Winning combinations","duo","personal","duo","Who made the perfect partner for your year?","Some combinations just click","mint",7200);
  if(clasico.length||club.length) {
    add("rivalries","Rivalries and club nights","tunnel","community","rivalry","When did it become a rivalry?","Rivalries and club nights","purple",6500);
    appendDetails("rivalry-matches","The rivalry matchday reel","purple","tunnel");
  }
  // Related story beats share the existing physical face rather than adding
  // impossible extra faces or removing any approved printed highlight.
  const appendRecap=(key,question,answer,tone,kind,holdMs)=>{
    const ch=out.at(-1);
    if(ch.beats.at(-1).editorial)ch.beats.at(-1).editorial.replayThrough=true;
    add(ch.id,ch.title,kind,ch.scope,key,question,answer,tone,holdMs);
  };
  if(fingerprint)appendRecap("fingerprint","What is the shape of your game?","Your football fingerprint","purple","ribbon",11000);
  const honours=chapters.find(c=>c.id==="honours");
  if(honours) {
    const preserved=honours.beats.filter(b=>b.style!=="list");
    targets.set("honours",{chapterId:"honours",beatIndex:preserved.length});
    out.push({...honours,beats:[...preserved,{style:"editorial",tone:"gold",headline:"The honours board",editorial:{key:"board",phase:"answer",kind:"season",holdMs:8000,interactive:true}}]});
  }
  appendRecap("season-impact","What did we leave on the pitch?","A season of impact","purple","pitch",11500);
  const identity=chapters.at(-1);
  targets.set("identity",{chapterId:"identity",beatIndex:0});
  out.push({...identity,beats:[{style:"editorial",tone:"purple",headline:identity.title,editorial:{key:"identity",phase:"answer",kind:"season",holdMs:9000}}]});
  const sourceFace=(title)=>keepsake.find(f=>f.title===title);
  const buildFace=(key,title,value,detail,scope="community")=>targets.has(key)?{...targets.get(key),title,value:disp(value),detail,scope,eyebrow:scope==="personal"?`YOUR ${year}`:`BALLERS · ${year}`}:null;
  const original=(key,face,title,value,detail,scope)=>targets.has(key)&&face?{...face,...targets.get(key)}:buildFace(key,title,value,detail,scope);
  const me=Boolean(personal);
  const panels=[
    original("attendance",sourceFace("Your matches"),"Matches",me?personal.matches:community.matches,me?("Of "+community.matches+" matches"):"Recorded matches",me?"personal":"community"),
    buildFace("impact",me?"Your goals":"Goals",me?personal.goals:community.goals,me?"Your scoring contribution":"Community total",me?"personal":"community"),
    buildFace("impact",me?"Your assists":"Assists",me?personal.assists:community.recordedAssists,me?"Your assists":"Recorded assists",me?"personal":"community"),
    buildFace("rhythm","Busiest month",month?.personal?.value??community.busiestMonth?.matches,community.busiestMonth?.name??"",me?"personal":"community"),
    buildFace("matchday","Highest-scoring day",community.matchdays.peak?.goals,community.matchdays.peak?.date??""),
    buildFace("thriller","Highest-scoring matches",old("thrillers","Most goals in one match")?.personal?.value??highest.length,"Highest-scoring games",me?"personal":"community"),
    buildFace("margin","Biggest wins",old("thrillers","The biggest margin")?.personal?.value??biggest.length,"Biggest-margin games",me?"personal":"community"),
    buildFace("rare",me?"Your clean sweeps":"Five-goal sweeps",me?clean?.personal?.value:community.cleanSweeps.count,"All five goals in a win",me?"personal":"community"),
    buildFace("scoring-streak",me?"Your scoring streak":"Scoring record",me?personal.longestScoringStreak:scoring?.value,"Consecutive scoring appearances",me?"personal":"community"),
    buildFace("hat",me?"Your 3+ goal matches":"3+ goal performances",me?personal.threeGoalMatches:community.hatTricks.count,"At least three goals",me?"personal":"community"),
    buildFace("winning-streak",me?"Your win streak":"Winning streak",me?personal.winningRun?.count:winning?.value,"Consecutive appearances won",me?"personal":"community"),
    buildFace("results",me?"Your match wins":"Most wins",me?personal.wins:rankings.wins[0]?.n,"Winning record",me?"personal":"community"),
    buildFace("performance",me?"Your highest rating":"Peak rating",me?personal.bestMatches?.rating:highRating,"Highest match rating",me?"personal":"community"),
    buildFace("potm",me?"Your POTM":"POTM leader",me?personal.potm:rankings.potm[0]?.n,"Confirmed Player of the Match awards",me?"personal":"community"),
    buildFace("opponent","Most-faced rivals",rivals[0]?.n,rivals.map(r=>r.name).join(" · "),"personal"),
    buildFace("duo","Best teammate",personal?.bestTeammate?.name,"Your winning combination","personal"),
    buildFace("rivalry",clasico.length?"El Clásico matches":"Club matches",me?(clasico.length?model.rivalry.clasico:model.rivalry.club):(clasico.length?clasico.length:club.length),me?"Your appearances":"Recorded fixtures",me?"personal":"community"),
    buildFace("honours",me?"Your honours":"Season honours",me?personal.awards.length:community.awards.length,preview?"Provisional until midnight IST":"Season honours",me?"personal":"community"),
    buildFace("fingerprint","Your football fingerprint",fingerprint?Math.round(fingerprint.axes.at(-1).value)+"%":"—","Attendance · six dimensions of your game","personal"),
    buildFace("season-impact","A season of impact",community.matches,"Community matches · your contribution"),
  ].filter(Boolean);
  // All chapter entry points need a unique physical face; the remaining
  // spaces can represent additional related highlights. No synthetic stats.
  const unique=panels.slice(0,18);
  // Retain the approved order of the printed summary, including the
  // opposite opening/identity faces. Sparse seasons leave unused faces blank.
  const physical=[{...keepsake[0]},...unique.slice(0,18).map((panel,i)=>({...panel,faceIndex:i+1})),{...keepsake.at(-1),beatIndex:0}];
  return {chapters:out,keepsake:physical,model};
}
