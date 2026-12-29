import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { newFlickMatch } from "../shared/flickFootball.js";

test("Flick: authorized 1v1, server verified results, idempotence, private standings and practice", {timeout:120_000}, async t=>{
  process.env.NODE_ENV="test";process.env.V42_COMMUNITIES="true";process.env.E2E_TEST_AUTH_SECRET="flick-test-only";
  const mongo=await MongoMemoryReplSet.create({binary:{version:"8.2.6"},replSet:{count:1}});
  let server;
  const {connectClubsDatabase,disconnectClubsDatabase}=await import("../server/config/clubsDatabase.js");
  t.after(async()=>{if(server?.listening){server.closeAllConnections();server.close();await once(server,"close");}await Promise.allSettled([mongoose.disconnect(),disconnectClubsDatabase()]);await mongo.stop();});
  await mongoose.connect(mongo.getUri("flick-core-test"));process.env.CLUBS_MONGODB_URI=mongo.getUri("flick-clubs-test");await connectClubsDatabase();
  const {default:app}=await import("../server/app.js");
  const {prepareCommunityPlatform,communityStore}=await import("../server/services/communityPlatform.js");
  const {inWorkspace}=await import("../server/config/workspaceModels.js");
  const {default:FlickMatch}=await import("../server/models/FlickMatch.js");
  const {default:FlickStanding}=await import("../server/models/FlickStanding.js");
  const {default:User}=await import("../server/models/User.js");
  const {defaultBrand}=await import("../packages/branding/identity.ts");
  await prepareCommunityPlatform();const platform=communityStore();
  const a=await platform.account("e2e-test:viewer:unlinked",{username:"flickalpha",displayName:"Alpha Baller"});
  const b=await platform.account("e2e-test:editor:unlinked",{username:"flickbeta",displayName:"Beta Baller"});
  const c=await platform.account("e2e-test:admin:unlinked",{username:"flickthird",displayName:"Third Baller"});
  const alpha=await platform.createCommunity(a,defaultBrand("Flick Arcade"),"flicka");
  const beta=await platform.createCommunity(c,defaultBrand("Other Arcade"),"flickb");
  const {token}=await platform.invite(a,alpha.id);await platform.redeem(b,alpha.id,token);
  server=app.listen(0,"127.0.0.1");await once(server,"listening");
  const base="http://127.0.0.1:"+server.address().port+"/api/workspaces/";
  const call=async(workspace,path,role,body)=>{
    const response=await fetch(base+workspace.id+"/companion-game/flick/"+path,{method:body!==undefined?"POST":"GET",
      headers:{"Content-Type":"application/json",...(role?{"X-E2E-Test-Token":process.env.E2E_TEST_AUTH_SECRET,"X-E2E-Test-Role":role}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{})});
    return {status:response.status,data:await response.json()};
  };
  assert.equal((await call(alpha,"lobby",null)).status,401);
  assert.equal((await call(alpha,"lobby","admin")).status,404);
  assert.equal((await call(alpha,"lobby","editor")).status,200);
  const lobby=await call(alpha,"lobby","viewer");assert.equal(lobby.status,200);assert.equal(lobby.data.players.length,1);
  const other=lobby.data.players[0].id;
  const invite=await call(alpha,"invite","viewer",{opponent:other});assert.equal(invite.status,201);assert.equal(invite.data.status,"invited");
  const id=invite.data.id;
  assert.equal((await call(beta,"match/"+id,"admin")).status,404);
  assert.equal((await call(alpha,"match/"+id+"/accept","viewer",{})).status,409);
  const joined=await call(alpha,"match/"+id+"/accept","editor",{});assert.equal(joined.status,200);assert.equal(joined.data.status,"active");
  assert.equal((await call(alpha,"match/"+id+"/shot","editor",{seq:joined.data.seq,shot:{disc:0,x:0,y:-1}})).status,409);
  assert.equal((await call(alpha,"match/"+id+"/shot","viewer",{seq:joined.data.seq,shot:{disc:3,x:0,y:-1}})).status,400);
  // Set up a late-match situation on the isolated fixture; only the actual
  // legal shot accepted by the API may decide the result.
  const state=newFlickMatch();state.scores=[2,0];state.ball={x:160,y:52};state.pieces[0]={...state.pieces[0],x:160,y:90};
  await inWorkspace(alpha.id,()=>FlickMatch.updateOne({_id:id},{$set:{state,readyAt:Date.now()-10,deadline:Date.now()+15_000}}));
  const shot={seq:joined.data.seq,shot:{disc:0,x:0,y:-1}};
  const attempts=await Promise.all([call(alpha,"match/"+id+"/shot","viewer",shot),call(alpha,"match/"+id+"/shot","viewer",shot)]);
  assert.ok(attempts.some(r=>r.status===200&&r.data.state.winner===0));
  const finished=await call(alpha,"match/"+id,"editor");assert.equal(finished.data.status,"complete");assert.equal(finished.data.saved,true);
  await Promise.all([call(alpha,"match/"+id,"viewer"),call(alpha,"match/"+id,"editor")]);
  assert.equal(await inWorkspace(alpha.id,()=>FlickStanding.countDocuments()),1);
  const standings=await call(alpha,"leaderboard?mode=duel&opponent="+other,"viewer");assert.equal(standings.data.own.wins,1);assert.equal(standings.data.own.losses,0);
  assert.equal((await call(beta,"leaderboard?mode=duel","admin")).data.entries.length,0);
  const solo=await call(alpha,"solo","viewer",{});assert.equal(solo.status,201);
  await inWorkspace(alpha.id,()=>FlickMatch.updateOne({_id:solo.data.id},{$set:{state,readyAt:Date.now()-10,deadline:Date.now()+15_000}}));
  const soloWinner=await call(alpha,"match/"+solo.data.id+"/shot","viewer",{seq:0,shot:{disc:0,x:0,y:-1}});
  assert.equal(soloWinner.data.state.winner,0);assert.equal((await call(alpha,"leaderboard?mode=solo","viewer")).data.own.wins,1);
  assert.equal(await inWorkspace(alpha.id,()=>FlickStanding.countDocuments()),2);
  const abandoned=await call(alpha,"solo","viewer",{});await call(alpha,"match/"+abandoned.data.id+"/leave","viewer",{});
  assert.equal((await call(alpha,"leaderboard?mode=solo","viewer")).data.own.wins,1);
  // Practice policy independently enforced at write boundary.
  const own=await inWorkspace(alpha.id,()=>User.findOne({firebaseUid:"e2e-test:viewer:unlinked"}).lean());
  const {recordFlick}=await import("../server/services/flickStandings.js");
  await inWorkspace(alpha.id,async()=>{await User.updateOne({_id:own._id},{$set:{email:"jeswincode@gmail.com"}});
    assert.equal(await recordFlick({_id:"practice-test",mode:"solo",participants:[String(own._id)],status:"complete",state:{winner:0}}),false);});
});
