import assert from "node:assert/strict";
import { test } from "node:test";
import { buildWrappedRecap } from "../server/services/wrappedRecap.js";
import { selectAwards } from "../server/services/statistics.js";
import { WRAPPED_RELEASE_AT } from "../shared/wrappedRelease.js";
import { isEditorialWrapped } from "../src/features/wrapped/wrappedCinematicData.js";

const players=[{_id:"a",name:"Ada"},{_id:"b",name:"Ben"},{_id:"c",name:"Cam"},{_id:"d",name:"Dee"}];
const event=(player,type,n)=>Array.from({length:n},()=>({player,type}));
function game(i,a,b,{date=new Date(Date.UTC(2026,9,i,12)),closed=true,potm="a",rating=7,clasico=true,club=false}={}){
  return {_id:"game"+i,name:clasico?"El Clásico":"Match",date,teamA:{label:"A",score:0},teamB:{label:"B",score:0},
    participants:[{player:"a",team:"A",rating:10,ratingSystem:"gg-v3",defensivePerformance:7},{player:"b",team:"A",rating,defensivePerformance:7},
      {player:"c",team:"B",rating:7,defensivePerformance:7},{player:"d",team:"B",rating:7,defensivePerformance:7}],
    events:[...event("a","goal",a),...event("c","goal",b),...event("b","assist",a)],classification:{clasico,clubMatch:club},votingClosed:closed,motmWinner:potm};
}
const matches=[game(1,5,0),game(2,5,0),game(3,5,4),game(4,5,4),game(5,3,2),game(6,2,1,{closed:false}),game(7,99,0,{date:new Date(WRAPPED_RELEASE_AT)})];
const award=selectAwards(players,matches,{year:2026});
const recap=(playerId="c",awards=award)=>buildWrappedRecap({players,matches,playerId,awards,preview:true});

test("community-first story preserves original honours, season cutoff and physical globe destinations",()=>{
  const data=recap(),e=data.editorial;
  assert.ok(isEditorialWrapped(data));assert.equal(data.community.matches,6);
  assert.equal(e.chapters[0].beats[1].headline,"A year under the lights");
  assert.equal(e.chapters[0].beats[3].headline,"Days on the pitch");
  assert.ok(e.chapters.every(c=>c.id==="honours"||c.id==="identity"||c.beats.filter(b=>!["rare-player","scoring-dates","winning-dates","rivalry-matches"].includes(b.editorial.key)).every((b,i)=>b.editorial.phase===(i%2?"answer":"question"))));
  const old=data.chapters.find(c=>c.id==="honours").beats.filter(b=>b.style!=="list");
  const honours=e.chapters.find(c=>c.id==="honours").beats;
  assert.deepEqual(honours.slice(0,old.length),old);
  assert.ok(old.every(b=>b.personal===undefined));
  assert.equal(honours[old.length].editorial.key,"board");
  assert.deepEqual(honours.slice(old.length+1).map(b=>b.editorial.key),["season-impact","season-impact"]);
  assert.equal(e.chapters.at(-2).id,"honours");
  assert.equal(e.chapters.at(-3).beats.at(-1).editorial.key,"fingerprint");
  assert.equal(e.keepsake[0].faceIndex,0);assert.equal(e.keepsake.at(-1).faceIndex,19);
  assert.equal(e.keepsake.at(-1).chapterId,"identity");
  for(const f of e.keepsake.slice(1)){const b=e.chapters.find(c=>c.id===f.chapterId).beats[f.beatIndex];assert.ok(b);assert.notEqual(b.editorial?.phase,"question");}
  assert.equal(new Set(e.keepsake.map(f=>f.faceIndex)).size,e.keepsake.length);
});
test("records use full eligible season facts, actual ties and no duplicate record scenes",()=>{
  const d=recap(),m=d.editorial.model;
  assert.equal(m.rankings.goals[0].name,"Ada");assert.equal(m.rankings.goals[0].n,25);
  assert.equal(m.rankings.wins[0].n,6);assert.equal(m.rankings.potm[0].n,5);
  assert.equal(m.rankings.perfect[0].n,6);
  assert.equal(m.matchSets.highest.length,2);assert.equal(m.matchSets.biggest.length,2);
  assert.equal(m.matchSets.shutouts.length,0);assert.equal(m.matchSets.tight.length,2);
  assert.equal(m.ownDays,6);
  assert.equal(m.matchSets.biggest.filter(x=>x.played).length,2);
  assert.equal(m.opponents.length,2);assert.deepEqual(m.opponents.map(o=>o.n),[6,6]);
  assert.ok(m.opponents.every(o=>o.w===0&&o.l===6));
  const golden=m.podiums["Golden Boot"];assert.equal(golden.rows[0].name,"Ada");assert.equal(golden.rows[0].rank,1);
  assert.ok(d.editorial.chapters.flatMap(c=>c.beats).filter(b=>b.editorial?.key==="shutouts").length===0);
});
test("unlinked and empty season never construct a fake personal identity or podium",()=>{
  const d=recap(null);
  assert.ok(isEditorialWrapped(d));assert.equal(d.personal,null);
  assert.deepEqual(d.editorial.model.opponents,[]);assert.deepEqual(d.editorial.model.ownResults,[]);
  assert.ok(!d.editorial.chapters.some(c=>c.id==="opponent"||c.id==="duo"));
  assert.equal(d.editorial.model.fingerprint,null);
  assert.ok(d.editorial.model.seasonImpact.every(r=>r.own===null));
  assert.ok(!d.editorial.chapters.flatMap(c=>c.beats).some(b=>b.editorial?.key==="fingerprint"));
  const empty=buildWrappedRecap({players,matches:[],playerId:null});
  assert.equal(empty.editorial,undefined);
});
test("historical podium is not invented if archived winner differs and malformed model falls back",()=>{
  const changed=award.map(a=>a.type==="golden-boot"?{...a,player:"c",playerName:"Cam",value:8}:a);
  const data=recap("c",changed);
  assert.equal(data.editorial.model.podiums["Golden Boot"].unavailable,true);
  const broken=structuredClone(data);broken.editorial.model.matchSets.highest[0].a="fake";
  assert.equal(isEditorialWrapped(broken),false);
  const missing=structuredClone(data);missing.editorial.chapters[0].beats[0].editorial.key="unknown";
  assert.equal(isEditorialWrapped(missing),false);
});

test("season impact and football fingerprint use season-scoped facts and actual active player means",()=>{
  const d=recap("a"),m=d.editorial.model;
  assert.deepEqual(m.seasonImpact.map(r=>[r.key,r.total,r.own]),[
    ["matches",6,6],["goals",36,25],["assists",25,0],["clean-sheets",2,2],
  ]);
  const axes=Object.fromEntries(m.fingerprint.axes.map(a=>[a.key,a]));
  assert.equal(axes.goals.value,25/6);
  assert.equal(axes.goals.scale,25/6);
  assert.equal(axes.goals.mean,36/24);
  assert.equal(axes.assists.mean,25/24);
  assert.equal(axes.wins.value,100);
  assert.equal(axes.wins.mean,50);
  assert.equal(axes.attendance.value,100);
  assert.equal(axes.attendance.scale,100);
  assert.ok(axes.defensive.value<=10);
  const sparse=buildWrappedRecap({players,matches:[game(1,2,1)],playerId:"a"});
  assert.ok(isEditorialWrapped(sparse));
  const rating=sparse.editorial.model.fingerprint.axes.find(a=>a.key==="offensive");
  assert.equal(rating.value,null);assert.equal(rating.mean,null);
  const bad=structuredClone(d);bad.editorial.model.fingerprint.axes[0].value=100;
  assert.equal(isEditorialWrapped(bad),false);
});
test("clean sweep player reveals contain all exact matches, support ties, no cap and no fake participation",()=>{
  const manyPlayers=Array.from({length:21},(_,i)=>({_id:"p"+i,name:"Scorer "+String(i).padStart(2,"0")}));
  manyPlayers.push({_id:"other",name:"Opponent"});
  const fixture=manyPlayers.slice(0,-1).flatMap((p,i)=>Array.from({length:i===0?8:1},(_,j)=>({
    _id:p._id+"-"+j,name:"Football Match",date:new Date(Date.UTC(2026,8,i+1,12)),
    teamA:{label:"Home",score:5},teamB:{label:"Away",score:0},participants:[{player:p._id,team:"A"},{player:"other",team:"B"}],
    events:event(p._id,"goal",5),
  })));
  const d=buildWrappedRecap({players:manyPlayers,matches:fixture,playerId:"p0"});
  assert.ok(isEditorialWrapped(d));
  const {model,chapters}=d.editorial;
  assert.equal(model.sweepPlayers.length,21);
  assert.equal(model.sweepPlayers.at(-1).count,8);
  assert.equal(model.sweepPlayers.at(-1).matches.length,8);
  assert.ok(model.sweepPlayers.at(-1).matches.every(r=>r.played&&r.goals===5));
  assert.ok(model.sweepPlayers[0].matches.every(r=>!r.played&&r.goals===0&&r.assists===0));
  const beats=chapters.find(c=>c.id==="sweeps").beats;
  assert.equal(beats.filter(b=>b.editorial.key==="rare-player").length,21);
  assert.ok(beats.filter(b=>b.editorial.key==="rare-player").slice(0,-1).every(b=>b.editorial.replayThrough));
  assert.equal(d.community.cleanSweeps.players.length,6); // legacy summaries remain bounded
  assert.equal(d.community.cleanSweeps.count,28);
  assert.equal(d.editorial.keepsake.at(-1).faceIndex,19);
  const malformed=structuredClone(d);malformed.editorial.model.sweepPlayers.at(-1).matches.pop();
  assert.equal(isEditorialWrapped(malformed),false);
});

test("streak timeline dates use consecutive appearances, tie ordering and the latest equal best run",()=>{
  const fixtures=[
    game(1,2,0,{date:new Date("2026-10-01T20:00:00Z")}),
    game(2,2,0),game(3,2,0),game(4,0,2),
    game(5,2,0),game(6,2,0),game(7,2,0),
  ];
  // A missing appearance is not a break for Ada; a draw/non-scoring
  // appearance is a break. Equal best runs resolve to the latest evidence.
  fixtures[1].participants=fixtures[1].participants.filter(p=>p.player!=="a");
  const d=buildWrappedRecap({players,matches:fixtures,playerId:"a",preview:true});
  const m=d.editorial.model;
  assert.ok(isEditorialWrapped(d));
  assert.deepEqual(m.streakTimelines.scoring[0],{name:"Ada",n:3,rank:1,mine:true,from:"5 Oct",to:"7 Oct",active:true});
  assert.deepEqual(m.streakTimelines.winning[0],{name:"Ada",n:3,rank:1,mine:true,from:"5 Oct",to:"7 Oct",active:true});
  assert.equal(m.streakTimelines.winning.find(r=>r.mine).n,3);
  assert.equal(m.streakTimelines.winning.find(r=>r.mine).rank,1);
  const beats=d.editorial.chapters.find(c=>c.id==="streaks").beats;
  for(const key of ["scoring","winning"]){
    const index=beats.findIndex(b=>b.editorial.key===key+"-streak"&&b.editorial.phase==="answer");
    assert.equal(beats[index].editorial.replayThrough,true);
    assert.equal(beats[index+1].editorial.key,key+"-dates");
    assert.equal(beats[index+1].editorial.interactive,true);
  }
  const bad=structuredClone(d);bad.editorial.model.streakTimelines.scoring[0].n=100;
  assert.equal(isEditorialWrapped(bad),false);
});
test("rivalry and club reels retain all classified and legacy matches, and each viewer's contributions",()=>{
  const fixtures=[game(1,5,1,{clasico:true,club:true}),game(2,3,1,{clasico:true}),game(3,2,0,{clasico:false,club:true}),game(4,1,0,{clasico:false})];
  delete fixtures[3].classification;
  fixtures[2].participants=fixtures[2].participants.filter(p=>p.player!=="a");
  const d=buildWrappedRecap({players,matches:fixtures,playerId:"a",legacyClubMatchIds:["game4"]});
  assert.ok(isEditorialWrapped(d));
  assert.equal(d.community.clasicoMatches,2);
  assert.equal(d.community.clubMatches,3);
  const sets=d.editorial.model.matchSets;
  assert.deepEqual(sets.clasico.map(r=>r.id),["game1","game2"]);
  assert.deepEqual(sets.club.map(r=>r.id),["game1","game3","game4"]);
  assert.equal(sets.club[1].played,false);
  assert.equal(sets.clasico[0].goals,5);
  const beats=d.editorial.chapters.find(c=>c.id==="rivalries").beats;
  assert.equal(beats[2].editorial.key,"rivalry-matches");
  assert.equal(beats[1].editorial.replayThrough,true);
  const bad=structuredClone(d);bad.editorial.model.matchSets.club.pop();assert.equal(isEditorialWrapped(bad),false);
});
