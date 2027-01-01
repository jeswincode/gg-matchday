import assert from "node:assert/strict";
import { test } from "node:test";
import { buildWrappedFinale } from "../server/services/wrappedFinale.js";
import { buildWrappedRecap } from "../server/services/wrappedRecap.js";

function fact({date="2027-03-03T13:00:00Z", goals=0, assists=0, defense=null, win=false, played=true, otherGoals=0}={}) {
  const participants=new Map([["other",{team:"B",defensivePerformance:6}]]);
  if(played) participants.set("p",{team:"A",defensivePerformance:defense});
  return {summary:{date,scoreA:win?Math.max(goals,otherGoals+1,1):goals,scoreB:win?otherGoals:Math.max(goals+1,otherGoals)},
    participants,goals:new Map([["p",goals],["other",otherGoals]]),assists:new Map([["p",assists]])};
}
const series=(n,fn)=>Array.from({length:n},(_,i)=>fact({date:new Date(Date.UTC(2027,2,i+1,12)).toISOString(),...fn(i)}));
const absent=fact({played:false});
const story=(facts,personal={})=>buildWrappedFinale({facts,playerId:"p",personal});

test("limited appearances get specific positive stories without inflated season claims",()=>{
  assert.equal(story([absent]),null);
  assert.deepEqual(story([fact({assists:2,win:true})]),{title:"Instant Impact",detail:"Your only appearance, on 3 March: 2 assists in a win."});
  assert.equal(story([fact({goals:4,win:true}),fact({goals:2})]).title,"The One-Day Explosion");
  assert.equal(story(Array.from({length:4},()=>fact({assists:1}))).title,"The Four-Match Marathon");
  assert.equal(story([fact(),fact(),fact({win:true})]).title,"The March Battle");
  assert.equal(story([fact({defense:7.4}),fact({defense:6.2})]).title,"First Chapter");
  assert.equal(story([fact({defense:8.2}),fact()]).title,"March Cameo");
});
test("month and date are computed in IST including midnight and future seasons",()=>{
  const march=fact({date:"2028-02-29T18:30:00Z",defense:8.2});
  const feb=fact({date:"2028-02-29T18:29:59Z",defense:8.2});
  assert.equal(story([march,march]).title,"March Cameo");
  assert.equal(story([feb,feb]).title,"February Cameo");
  assert.doesNotMatch(story([march,feb]).title,/March|February/);
  assert.match(story([fact({date:march.summary.date,goals:1})]).detail,/1 March/);
});
test("attendance, peak day, all-rounder, winning, scoring, consistency and defense have distinct criteria",()=>{
  assert.equal(story(series(6,()=>({goals:1}))).title,"The Ever-Present Threat");
  const explosive=[...series(6,()=>({goals:1})),fact({goals:5,win:true}),fact({goals:5,win:true}),absent];
  assert.equal(story(explosive).title,"The Explosive Finisher");
  assert.match(story(explosive).detail,/11 goals on 3 March/);
  assert.equal(story([...series(10,()=>({goals:1,assists:1,defense:8})),absent]).title,"The All-Rounder");
  const winners=[...series(10,i=>({win:i<8})),absent];
  assert.equal(story(winners,{bestTeammate:{name:"Teammate",matchesTogether:5,winsTogether:5,winRate:100}}).title,"The Winning Difference");
  assert.match(story(winners,{bestTeammate:{name:"Teammate",matchesTogether:5,winsTogether:5,winRate:100}}).detail,/With Teammate, you won 5\/5/);
  assert.equal(story([...series(12,i=>({goals:i<7?2:0})),absent]).title,"The Relentless Scorer");
  assert.equal(story([...series(11,i=>({assists:i<10?1:0})),absent]).title,"The Consistent Contributor");
  assert.equal(story([...series(9,i=>({defense:i<3?9.8:7})),absent]).title,"The Defensive Wall");
});
test("official recorded match awards, perfect ratings and shared goals support independent candidates",()=>{
  const fixtures=[...series(8,()=>({})),absent];
  assert.equal(story(fixtures,{potm:3}).title,"The Matchday Spotlight");
  assert.equal(story(fixtures,{bestMatches:{perfectCount:2}}).title,"The Perfect Performances");
  const bestTeammate={name:"A Mate",matchesTogether:4,winsTogether:2,winRate:50,combinedGoals:9,sharedTeamGoals:12,teamGoalShare:75};
  assert.match(story(fixtures,{bestTeammate}).detail,/A Mate scored 9 of your teams' 12 goals together/);
  assert.equal(story(fixtures,{bestTeammate:{...bestTeammate,teamGoalShare:150}}).title,"Part of the Story");
});
test("streak is by appearances, invalid goals from absent players do not form part of it; ties are repeatable",()=>{
  const first=series(5,()=>({goals:2}));
  const rest=series(5,()=>({goals:1}));
  const sequence=[...first,fact({played:false,goals:90}),...rest,fact(),fact()];
  const result=story(sequence);
  assert.equal(result.title,"The Relentless Scorer");
  assert.match(result.detail,/10 consecutive scoring appearances/);
  assert.deepEqual(story(sequence),result);
});
test("recap wires the same selected finale into chapters, editorial and physical keepsake with season isolation",()=>{
  const players=[{_id:"p",name:"A Player"},{_id:"other",name:"Other"}];
  const match=(date,i)=>({_id:"m"+i,date,teamA:{label:"A",score:0},teamB:{label:"B",score:0},
    participants:[{player:"p",team:"A",rating:7,defensivePerformance:8.2},{player:"other",team:"B",rating:7}],
    events:[{player:"other",type:"goal"}],votingClosed:false});
  const matches=[match("2027-04-02T12:00:00Z",1),match("2027-04-02T13:00:00Z",2),match("2028-04-02T12:00:00Z",3)];
  const r=buildWrappedRecap({players,matches,playerId:"p",year:2027});
  assert.equal(r.personal.archetype.title,"April Cameo");
  assert.equal(r.chapters.at(-1).title,r.personal.archetype.title);
  assert.equal(r.editorial.chapters.at(-1).title,r.personal.archetype.title);
  assert.equal(r.keepsake.at(-1).title,r.personal.archetype.title);
  assert.equal(r.editorial.keepsake.at(-1).title,r.personal.archetype.title);
  assert.equal(r.personal.matches,2);
  const guest=buildWrappedRecap({players,matches,year:2027});
  assert.equal(guest.personal,null);
  assert.equal(guest.chapters.at(-1).title,"See you on the pitch");
});
