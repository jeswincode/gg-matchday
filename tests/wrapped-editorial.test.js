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
  assert.ok(e.chapters.every(c=>c.id==="honours"||c.id==="identity"||c.beats.every((b,i)=>b.editorial.phase===(i%2?"answer":"question"))));
  const old=data.chapters.find(c=>c.id==="honours").beats.filter(b=>b.style!=="list");
  assert.deepEqual(e.chapters.find(c=>c.id==="honours").beats.slice(0,-1),old);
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
