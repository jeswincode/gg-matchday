import { test } from "node:test";
import assert from "node:assert/strict";
import { newFlickMatch, simulateFlick, validShot, advanceFlick, cpuFlick, FLICK_WIDTH, FLICK_HEIGHT } from "../shared/flickFootball.js";
import { pairKey, resultIncrement, sortFlickRows } from "../server/services/flickStandings.js";

test("flick physics are deterministic, select own discs and reject invalid power",()=>{
  const state=newFlickMatch(),shot={disc:0,x:.1,y:-.9};
  assert.equal(validShot(shot,state),true);
  for(const s of [{disc:3,x:0,y:1},{disc:0,x:NaN,y:1},{disc:0,x:2,y:0},{disc:0,x:0,y:0}]) assert.equal(validShot(s,state),false);
  const a=simulateFlick(state,shot,true),b=simulateFlick(state,shot,true);
  assert.deepEqual(a,b);assert.ok(a.frames.length>0);
  assert.ok(a.pieces.every(p=>p.x>=0&&p.x<=FLICK_WIDTH&&p.y>=0&&p.y<=FLICK_HEIGHT));
  assert.notDeepEqual(a.pieces,state.pieces);
});
test("goal counts exactly once, own goals count, and next kickoff goes to conceding team",()=>{
  const state=newFlickMatch();
  state.ball={x:160,y:52};state.pieces[0]={...state.pieces[0],x:160,y:90};
  const shot={disc:0,x:0,y:-1};
  let result=advanceFlick(state,shot);
  assert.equal(result.state.lastGoal,0);assert.deepEqual(result.state.scores,[1,0]);assert.equal(result.state.turn,1);
  state.scores=[2,1];result=advanceFlick(state,shot);assert.equal(result.state.winner,0);
  const own=newFlickMatch();own.ball={x:160,y:448};own.pieces[0]={...own.pieces[0],x:160,y:410};
  const intoOwn=advanceFlick(own,{disc:0,x:0,y:1});assert.equal(intoOwn.state.lastGoal,1);assert.deepEqual(intoOwn.state.scores,[0,1]);
});
test("turns pass on timeout, ties go to golden goal, CPU always selects a legal shot",()=>{
  const state=newFlickMatch();state.turns=59;state.scores=[1,1];
  const next=advanceFlick(state,null).state;assert.equal(next.turn,1);assert.equal(next.golden,true);
  assert.equal(validShot(cpuFlick(next),next),true);
  state.scores=[2,1];assert.equal(advanceFlick(state,null).state.winner,0);
});
test("unique pairing records ignore invite ordering and rank by win difference",()=>{
  assert.deepEqual(pairKey("duel",["b","a"]),pairKey("duel",["a","b"]));
  assert.equal(resultIncrement({mode:"duel",participants:["b","a"],status:"complete",state:{winner:0}}).index,1);
  assert.equal(resultIncrement({mode:"solo",participants:["b"],status:"complete",state:{winner:1}}).index,1);
  assert.equal(resultIncrement({mode:"solo",participants:["b"],status:"cancelled",state:{winner:0}}),null);
  assert.equal(resultIncrement({mode:"solo",participants:["b"],status:"complete",practice:true,state:{winner:0}}),null);
  assert.deepEqual(sortFlickRows([{key:"a",diff:5,rate:.7,wins:10},{key:"b",diff:7,rate:.6,wins:12},{key:"c",diff:5,rate:.9,wins:6}]).map(r=>r.key),["b","c","a"]);
});
