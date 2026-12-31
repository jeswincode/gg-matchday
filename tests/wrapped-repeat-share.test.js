import assert from "node:assert/strict";
import test from "node:test";
import { wrappedReleaseStatus, wrappedReleaseAt } from "../shared/wrappedRelease.js";
import { hasSeenWrapped, markWrappedSeen, wrappedSeenKey } from "../src/features/wrapped/wrappedSeen.js";
import { wrappedShareModel } from "../src/features/wrapped/wrappedShareCard.js";
const scope=JSON.stringify(["community-a","account-a","player-a"]);
const released=year=>wrappedReleaseStatus(wrappedReleaseAt(year),year);
const storage=()=>{
  const m=new Map();
  return {m,getItem:key=>m.get(key),setItem:(key,value)=>m.set(key,value)};
};

test("completion is a boolean scoped to account, community, linked player, and season",()=>{
  const storageA=storage(), recap=released(2026);
  assert.equal(hasSeenWrapped(scope,recap,storageA),false);
  markWrappedSeen(scope,recap,storageA);
  assert.equal(hasSeenWrapped(scope,recap,storageA),true);
  assert.deepEqual([...storageA.m],[[wrappedSeenKey(scope,2026),"1"]]);
  for(const other of [
    JSON.stringify(["community-b","account-a","player-a"]),
    JSON.stringify(["community-a","account-b","player-a"]),
    JSON.stringify(["community-a","account-a","player-b"]),
    "",
  ]) assert.equal(hasSeenWrapped(other,recap,storageA),false);
  assert.equal(hasSeenWrapped(scope,released(2027),storageA),false);
});
test("preview, unreleased, forged and invalid recap cannot mark an edition",()=>{
  const store=storage(), key=scope+"preview";
  const locked=wrappedReleaseStatus(wrappedReleaseAt(2027)-1,2027);
  for(const recap of [{...locked,preview:true},locked,{...locked,revealed:true},{year:2027,revealed:true},{...released(2027),preview:true}]){
    markWrappedSeen(key,recap,store);
    assert.equal(hasSeenWrapped(key,recap,store),false);
  }
  assert.equal(hasSeenWrapped(key,released(2027),store),false);
  assert.equal(store.m.size,0);
});
test("unavailable storage does not block the story or same-session revisit",()=>{
  const unavailable={getItem(){throw new Error("blocked");},setItem(){throw new Error("quota");}};
  const key=scope+"blocked";
  assert.equal(hasSeenWrapped(key,released(2026),unavailable),false);
  markWrappedSeen(key,released(2026),unavailable);
  assert.equal(hasSeenWrapped(key,released(2026),unavailable),true);
  assert.equal(hasSeenWrapped(key,released(2027),unavailable),false);
});
test("card selects exact viewer and community season stats, preserves zero, missing and precision",()=>{
  const data={year:2027,community:{matches:13,goals:44,recordedAssists:20,players:5,cleanSweeps:{count:4,playerCount:2,players:[{playerId:"private-player-id",count:1}]},awards:[{playerName:"Other Person"}]},
    personal:{name:"A Baller",playerId:"private-player-id",matches:7,goals:12,assists:3,wins:6,draws:0,losses:1,potm:4,cleanSheets:0,ggRating:7.36,
      longestScoringStreak:4,winningRun:{count:3},archetype:{title:"The finisher"},awards:[{title:"Golden Boot"},{title:"Private provisional",provisional:true}],bestTeammate:{name:"Other Person"}},
    editorial:{model:{rankings:{perfect:[{name:"Other Person",mine:false,n:9},{name:"A Baller",mine:true,n:2}]}}}};
  const model=wrappedShareModel(data,"Test Community");
  assert.equal(model.year,2027);
  assert.equal(model.name,"A Baller");
  assert.equal(model.communityName,"Test Community");
  const own=Object.fromEntries(model.own.map(row=>[row.label,row.value]));
  assert.equal(own.Goals,"12");assert.equal(own.Draws,"0");assert.equal(own["GG rating"],"7.36");assert.equal(own["Perfect 10s"],"2");assert.equal(own["Clean sweeps"],"1");assert.equal(model.contributions,"15");
  assert.deepEqual(model.honours,["Golden Boot"]);
  assert.doesNotMatch(JSON.stringify(model),/Other Person|private-player-id|Private provisional/);
  const neutral=wrappedShareModel({year:2026,community:{matches:0,players:0},personal:null},"Test Community");
  assert.equal(neutral.linked,false);assert.deepEqual(neutral.own,[]);assert.deepEqual(neutral.honours,[]);
  assert.deepEqual(neutral.community.map(row=>row.value),["0","—","—","0"]);
});
