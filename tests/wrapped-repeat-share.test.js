import assert from "node:assert/strict";
import test from "node:test";
import { readdirSync, readFileSync } from "node:fs";
import { wrappedReleaseStatus, wrappedReleaseAt } from "../shared/wrappedRelease.js";
import { hasSeenWrapped, markWrappedSeen, wrappedSeenKey } from "../src/features/wrapped/wrappedSeen.js";
import { wrappedShareModel } from "../src/features/wrapped/wrappedSharePoster.js";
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

// Vite tries .js before .jsx for extensionless imports. Simulate the
// case-folded filename lookup used by Windows, independently of our host FS.
test("Wrapped share component and poster helper resolve unambiguously on case-insensitive filesystems",()=>{
  const directory=new URL("../src/features/wrapped/",import.meta.url);
  const files=readdirSync(directory);
  const sourceFiles=files.filter(name=>/\.(?:[cm]?[jt]s|[jt]sx)$/i.test(name));
  const stems=sourceFiles.map(name=>name.slice(0,name.lastIndexOf(".")).toLowerCase());
  assert.equal(new Set(stems).size,stems.length,"Wrapped modules must have distinct case-folded basenames");
  const resolveFolded=specifier=>{
    const name=specifier.slice(2);
    const variants=/\.[a-z]+$/i.test(name)?[name]:["",".mjs",".js",".mts",".ts",".jsx",".tsx",".json"].map(ext=>name+ext);
    for(const candidate of variants){
      const found=files.find(file=>file.toLowerCase()===candidate.toLowerCase());
      if(found)return found;
    }
    return null;
  };
  const dialog=readFileSync(new URL("WrappedDialog.jsx",directory),"utf8");
  const card=readFileSync(new URL("WrappedShareCard.jsx",directory),"utf8");
  const dialogImport=dialog.match(/import WrappedShareCard from "([^"]+)";/)?.[1];
  const posterImport=card.match(/import \{ drawWrappedShareCard, wrappedShareModel \} from "([^"]+)";/)?.[1];
  assert.equal(dialogImport,"./WrappedShareCard.jsx");
  assert.equal(posterImport,"./wrappedSharePoster.js");
  assert.equal(resolveFolded(dialogImport),"WrappedShareCard.jsx");
  assert.equal(resolveFolded(posterImport),"wrappedSharePoster.js");
  // Even an extensionless consumer can no longer resolve to the wrong module.
  assert.equal(resolveFolded("./WrappedShareCard"),"WrappedShareCard.jsx");
});
