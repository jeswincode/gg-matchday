import test,{before,after,mock} from 'node:test';import assert from 'node:assert/strict';import mongoose from 'mongoose';import {MongoMemoryReplSet} from 'mongodb-memory-server';
import { migrateV4ProfileLinks } from '../server/services/profileLinks.js';
process.env.ADMIN_EMAIL='admin@example.invalid';process.env.GEMINI_API_KEY='';process.env.CHAT_ENABLED='true';
mock.module('../server/config/firebaseAdmin.js',{defaultExport:()=>({verifyIdToken:async token=>{if(!['admin','viewer','other','racer','unverified-admin'].includes(token))throw new Error('Invalid test token');const email=token==='unverified-admin'?'admin@example.invalid':`${token}@example.invalid`;return {uid:`test-${token}`,email,email_verified:token!=='unverified-admin',name:`Test ${token}`};}})});
const {default:app}=await import('../server/app.js');const {default:User}=await import('../server/models/User.js');const {default:Match}=await import('../server/models/Match.js');const {default:Player}=await import('../server/models/Player.js');const {default:Award}=await import('../server/models/Award.js');const {default:Achievement}=await import('../server/models/Achievement.js');const {default:Vote}=await import('../server/models/Vote.js');const {default:ProfileChangeRequest}=await import('../server/models/ProfileChangeRequest.js');const {default:RatingDispute}=await import("../server/models/RatingDispute.js");const {default:ChatMessage}=await import('../server/models/ChatMessage.js');const {syncHistory}=await import('../server/services/history.js');
let database,server,origin,p1,p2,matchId,viewer;
async function request(path,{token,method='GET',body}={}){const response=await fetch(origin+'/api'+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})},...(body?{body:JSON.stringify(body)}:{})});return {status:response.status,requestId:response.headers.get('x-request-id'),data:await response.json()};}
before(async()=>{database=await MongoMemoryReplSet.create({binary:{version:'8.2.6'},replSet:{count:1}});await mongoose.connect(database.getUri());await Promise.all([User,Match,Player,Award,Achievement,Vote,ProfileChangeRequest,RatingDispute,ChatMessage].map(m=>m.init()));server=app.listen(0,'127.0.0.1');await new Promise(r=>server.on('listening',r));origin=`http://127.0.0.1:${server.address().port}`;for(const token of ['admin','viewer','other'])await request('/auth/me',{token});viewer=await User.findOne({firebaseUid:'test-viewer'});p1=await Player.create({name:'Test Forward'});p2=await Player.create({name:'Test Keeper'});}, {timeout:120000});
after(async()=>{await syncHistory().catch(()=>{});server?.closeAllConnections();if(server)await new Promise(r=>server.close(r));await mongoose.disconnect();await database?.stop();});
const payload=()=>({date:'2026-01-04',name:'Test Sunday',teamA:{label:'Test A',score:99},teamB:{label:'Test B',score:99},participants:[{player:String(p1._id),team:'A',rating:8.9,defensivePerformance:8},{player:String(p2._id),team:'B',rating:7,defensivePerformance:6}],events:[{player:String(p1._id),type:'goal'}]});
test('API responses include a safe request id and invalid ids remain client errors',async()=>{const health=await request('/health');assert.equal(health.status,503);assert.equal(health.data.status,'degraded');assert.equal(health.data.database,'connected');assert.equal(health.data.clubsDatabase,'disconnected');assert.match(health.requestId,/^[0-9a-f-]{36}$/i);const invalid=await request('/players/not-an-object-id');assert.equal(invalid.status,400);assert.equal(invalid.data.message,'Invalid resource id.');assert.match(invalid.requestId,/^[0-9a-f-]{36}$/i);assert.doesNotMatch(JSON.stringify(invalid.data),/mongodb|secret|password/i);});
test('API rejects unauthenticated and viewer match writes',async()=>{assert.equal((await request('/matches',{method:'POST',body:payload()})).status,401);assert.equal((await request('/matches',{token:'viewer',method:'POST',body:payload()})).status,403);assert.equal((await request('/auth/me',{token:'invalid'})).status,401);});
test("Companion appearance saves the character and only accepts an administrator's celebration preference", async () => {
  const appearance = { character: "captain", style: "striker", complexion: "sand", kit: "signature", celebration: "messi" };
  const save = (token, body) => request("/world/appearance", { token, method: "PUT", body });
  await User.updateOne({ _id: viewer._id }, { $set: { companion: null } });
  assert.equal((await save("viewer", appearance)).status, 200);
  const member = await User.findById(viewer._id).lean();
  assert.equal(member.companion.character, "captain");
  assert.equal(member.companion.celebration, undefined);
  const admin = await save("admin", { ...appearance, character: "winger" });
  assert.equal(admin.status, 200);
  assert.equal(admin.data.look.celebration, "messi");
  assert.equal((await save("viewer", { ...appearance, character: "unknown" })).status, 400);
});
test("Companion reminders only include recent open votes for the linked participant", async () => {
  const path = "/matches/pending-votes";
  assert.equal((await request(path)).status, 401);
  assert.deepEqual((await request(path, { token: "viewer" })).data, []);
  const recent = new Date(Date.now() - 60_000);
  const older = new Date(Date.now() - 15 * 86400000);
  const match = fields => Match.create({ ...payload(), date: recent, ...fields });
  const [eligible, closed, expired, unrelated] = await Promise.all([
    match({ name: "Eligible vote" }),
    match({ name: "Closed vote", votingClosed: true }),
    match({ name: "Older match", date: older }),
    match({ name: "Other match", participants: [payload().participants[1]], events: [] }),
  ]);
  try {
    await User.updateOne({ _id: viewer._id }, { $set: { playerProfile: p1._id } });
    await Vote.create({ match: eligible._id, player: p1._id, voter: (await User.findOne({ firebaseUid: "test-other" }))._id });
    const result = await request(path, { token: "viewer" });
    assert.equal(result.status, 200);
    assert.deepEqual(result.data.map(row => row.name), ["Eligible vote"]);
    const vote = await request("/matches/" + eligible._id + "/votes", {
      token: "viewer", method: "POST", body: { playerId: String(p2._id) },
    });
    assert.equal(vote.status, 201);
    assert.deepEqual((await request(path, { token: "viewer" })).data, []);
  } finally {
    await Vote.deleteMany({ match: eligible._id });
    await Match.deleteMany({ _id: { $in: [eligible, closed, expired, unrelated].map(row => row._id) } });
    await User.updateOne({ _id: viewer._id }, { $set: { playerProfile: null } });
  }
});
test("community ballots page through all open results and exclude only the current account's votes", async () => {
  const path = "/matches/pending-votes?scope=community";
  const read = (page = 1, token = "viewer") => request(path + "&page=" + page, { token });
  assert.equal((await request(path)).status, 401);
  assert.equal((await read(0)).status, 400);
  const now = Date.now();
  const rows = await Match.insertMany([
    ...Array.from({ length: 6 }, (_, i) => ({ ...payload(), name: "League " + i, date: new Date(now - (i + 15) * 86400000) })),
    { ...payload(), date: new Date(now - 10000), votingClosed: true },
    { ...payload(), date: new Date(now - 10000), participants: [], events: [] },
    { ...payload(), date: new Date(now + 86400000) },
  ]);
  const ids = rows.map(row => String(row._id));
  try {
    const first = await read();
    assert.equal(first.status, 200);
    assert.deepEqual(first.data.matches.map(row => row._id), ids.slice(0, 5));
    assert.equal(first.data.hasMore, true);
    assert.equal(first.data.matches[0].teamA.score, 1);
    assert.equal(first.data.matches[0].teamB.score, 0);
    assert.equal(first.data.matches[0].participants, undefined);
    const last = await read(2);
    assert.deepEqual(last.data.matches.map(row => row._id), [ids[5]]);
    assert.equal(last.data.hasMore, false);
    const vote = () => request("/matches/" + ids[0] + "/votes", {
      token: "viewer", method: "POST", body: { playerId: String(p1._id) },
    });
    assert.equal((await vote()).status, 201);
    assert.equal((await vote()).status, 409);
    assert.deepEqual((await read()).data.matches.map(row => row._id), ids.slice(1, 6));
    assert.equal((await read(1, "other")).data.matches[0]._id, ids[0]);
    assert.deepEqual((await request("/matches/pending-votes", { token: "viewer" })).data, []);
  } finally {
    await Vote.deleteMany({ match: { $in: ids } });
    await Match.deleteMany({ _id: { $in: ids } });
  }
});
test("Companion trends use actual recent ratings and compare ranks across matchdays", async () => {
  const rows = Array.from({ length: 8 }, (_, index) => {
    const latest = index >= 5;
    const seed = payload();
    return { ...seed, date: new Date(Date.UTC(2030, 0, latest ? 2 : 1, index)),
      participants: [
        { ...seed.participants[0], rating: latest ? 10 : 4, defensivePerformance: latest ? 10 : 5 },
        { ...seed.participants[1], rating: latest ? 1 : 5, defensivePerformance: latest ? 1 : 6 },
      ],
      events: latest ? seed.events : [{ player: p2._id, type: "goal" }],
    };
  });
  const matches = await Match.create(rows);
  try {
    const { status, data } = await request("/stats/companion-trends");
    assert.equal(status, 200);
    assert.deepEqual(data.improvement, { name: p1.name, before: 4, after: 10 });
    assert.deepEqual(data.standout, { name: p1.name, rating: 10 });
    assert.deepEqual(data.rise, { name: p1.name, from: 2, to: 1 });
  } finally {
    await Match.deleteMany({ _id: { $in: matches.map(match => match._id) } });
  }
});
test('profile linking excludes admin identities and allows many unlinked accounts per player', async () => {
  const createAccount = (suffix, fields = {}) => User.create({
    firebaseUid: 'link-' + suffix, name: suffix, email: suffix + '@example.invalid', ...fields,
  });
  const [first, second, configuredAdmin, roleAdmin] = await Promise.all([
    createAccount('first'),
    createAccount('second'),
    createAccount('configured-admin', { email: process.env.ADMIN_EMAIL, role: 'viewer' }),
    createAccount('role-admin', { role: 'admin' }),
  ]);
  const list = () => request('/profile-requests/admin/users', { token: 'admin' });
  const link = (userId, playerId) => request('/profile-requests/admin/link', {
    token: 'admin', method: 'POST', body: { userId, playerId },
  });
  assert.equal((await request('/profile-requests/admin/users', { token: 'viewer' })).status, 403);
  const eligibleIds = (await list()).data.map(account => account._id);
  assert.ok(eligibleIds.includes(String(first._id)));
  for (const adminAccount of [configuredAdmin, roleAdmin]) {
    assert.ok(!eligibleIds.includes(String(adminAccount._id)));
    const blocked = await link(adminAccount._id, p1._id);
    assert.equal(blocked.status, 403);
    assert.match(blocked.data.message, /Admin accounts/);
    assert.equal((await User.findById(adminAccount._id)).playerProfile, null);
  }
  assert.equal((await link(first._id, p1._id)).status, 200);
  assert.equal((await link(second._id, p1._id)).status, 200);
  const remaining = (await list()).data.map(account => account._id);
  assert.ok(!remaining.includes(String(first._id)) && !remaining.includes(String(second._id)));
  assert.equal((await link(first._id, p2._id)).status, 409);
  const racing = await createAccount('racing');
  const outcomes = await Promise.all([link(racing._id, p1._id), link(racing._id, p2._id)]);
  assert.deepEqual(outcomes.map(outcome => outcome.status).sort(), [200, 409]);
  assert.equal(String((await User.findById(first._id)).playerProfile), String(p1._id));
});

test('V4 removes only the legacy unique profile index and preserves existing links', async () => {
  const v4 = mongoose.connection.useDb('gg_matchday_v4');
  const users = v4.db.collection('users');
  const playerProfile = new mongoose.Types.ObjectId();
  await users.insertOne({ playerProfile });
  const legacy = 'user_playerProfile_unique';
  await users.createIndex({ playerProfile: 1 }, { name: legacy, unique: true });
  await users.createIndex({ firebaseUid: 1 });
  await migrateV4ProfileLinks({ name: 'another_database', db: v4.db });
  assert.ok((await users.indexes()).some(index => index.name === legacy));
  await migrateV4ProfileLinks(v4);
  await migrateV4ProfileLinks(v4);
  assert.ok((await users.indexes()).some(index => index.name === 'firebaseUid_1'));
  await users.insertOne({ playerProfile });
  assert.equal(await users.countDocuments({ playerProfile }), 2);
});
test('configured admin privileges require a verified matching identity and stale admin role is removed',async()=>{
  const unverified=await request('/auth/me',{token:'unverified-admin'});
  assert.equal(unverified.status,200,JSON.stringify(unverified.data));
  let unverifiedUser=await User.findOne({firebaseUid:'test-unverified-admin'});
  assert.ok(unverifiedUser);
  assert.equal(unverifiedUser.email,'admin@example.invalid');
  assert.equal(unverifiedUser.role,'viewer');
  assert.equal((await request('/admin/gg/audit',{token:'unverified-admin'})).status,403);

  await User.findOneAndUpdate({firebaseUid:'test-other'},{$set:{role:'admin'}});
  assert.equal((await request('/admin/gg/audit',{token:'other'})).status,403);
  const staleAdmin=await User.findOne({firebaseUid:'test-other'});
  assert.equal(staleAdmin.role,'viewer');
});
test('new match requires GG performance codes and derives ratings from the Record-tab inputs',async()=>{const bad=payload();delete bad.participants[0].rating;assert.equal((await request('/matches',{token:'admin',method:'POST',body:bad})).status,400);const good=payload();good.teamA.score=1;good.teamB.score=0;good.participants=good.participants.map(p=>({player:p.player,team:p.team,ownGoals:0,performanceCodes:[]}));const result=await request('/matches',{token:'admin',method:'POST',body:good});assert.equal(result.status,201,JSON.stringify(result.data));assert.equal(result.data.match.teamA.score,1);assert.equal(result.data.match.teamB.score,0);assert.equal(result.data.match.participants[0].rating,7.3);assert.equal(result.data.match.participants[0].defensivePerformance,6.5);assert.equal(result.data.match.participants[0].ratingSystem,'gg-v3');matchId=result.data.match._id;});
test('GG-v3 matches calculate match and defensive ratings from performance codes',async()=>{const body=payload();body.teamA.score=99;body.teamB.score=99;body.participants=[{player:String(p1._id),team:'A',ownGoals:0,performanceCodes:['finisher','wall']},{player:String(p2._id),team:'B',ownGoals:0,performanceCodes:['hero']}];body.events=[{player:String(p1._id),type:'goal'}];const result=await request('/matches',{token:'admin',method:'POST',body});assert.equal(result.status,201,JSON.stringify(result.data));const a=result.data.match.participants.find(p=>String(p.player._id||p.player)===String(p1._id));const b=result.data.match.participants.find(p=>String(p.player._id||p.player)===String(p2._id));assert.equal(result.data.match.teamA.score,1);assert.equal(result.data.match.teamB.score,0);assert.equal(a.ratingSystem,'gg-v3');assert.deepEqual(a.performanceCodes,['wall','finisher']);assert.equal(a.rating,7.9);assert.equal(a.defensivePerformance,8.9);assert.equal(b.rating,5.9);assert.equal(b.defensivePerformance,7.6);});
test('legacy missing ratings and defensive data survive an edit without fabrication',async()=>{const old=payload();old.participants=old.participants.map(p=>({...p,rating:null,defensivePerformance:null}));old.teamA.score=1;old.teamB.score=0;const stored=await Match.create(old);const update=await request(`/matches/${stored._id}`,{token:'admin',method:'PUT',body:old});assert.equal(update.status,200,JSON.stringify(update.data));assert.equal(update.data.match.participants[0].rating,null);assert.equal(update.data.match.participants[0].defensivePerformance,null);});
test('legacy eventless matches preserve their stored score during a safe edit',async()=>{const old=payload();old.events=[];old.teamA.score=2;old.teamB.score=1;old.participants=old.participants.map(p=>({...p,rating:null,defensivePerformance:null}));const stored=await Match.collection.insertOne({...old,_id:new mongoose.Types.ObjectId(),date:new Date(old.date)});const update=await request(`/matches/${stored.insertedId}`,{token:'admin',method:'PUT',body:old});assert.equal(update.status,200,JSON.stringify(update.data));assert.equal(update.data.match.teamA.score,2);assert.equal(update.data.match.teamB.score,1);assert.equal(update.data.match.events.length,0);});
test('Gemini debug route is not swallowed by the generic news id route',async()=>{const result=await request('/news/debug/gemini',{token:'admin'});assert.equal(result.status,200);assert.equal(result.data.success,true);});
test('own goals award the opponent score and persist on the participant',async()=>{const body=payload();body.participants=body.participants.map(p=>({...p,performanceCodes:[]}));body.participants[0].ownGoals=1;const result=await request('/matches',{token:'admin',method:'POST',body});assert.equal(result.status,201,JSON.stringify(result.data));assert.equal(result.data.match.teamA.score,1);assert.equal(result.data.match.teamB.score,1);assert.equal(result.data.match.participants.find(p=>String(p.player._id||p.player)===String(p1._id)).ownGoals,1);assert.equal(result.data.match.events.filter(e=>e.type==='goal').length,1);});
test('votes are final, only participants can receive votes, concurrent duplicate votes cannot win',async()=>{assert.equal((await request(`/matches/${matchId}/votes`,{method:'POST',body:{playerId:String(p1._id)}})).status,401);assert.equal((await request(`/matches/${matchId}/votes`,{token:'viewer',method:'POST',body:{playerId:String(new mongoose.Types.ObjectId())}})).status,400);const results=await Promise.all([1,2].map(()=>request(`/matches/${matchId}/votes`,{token:'viewer',method:'POST',body:{playerId:String(p1._id)}})));assert.deepEqual(results.map(r=>r.status).sort(),[201,409]);assert.equal(await Vote.countDocuments({match:matchId,voter:viewer._id}),1);assert.equal((await request(`/matches/${matchId}/votes`,{token:'viewer',method:'POST',body:{playerId:String(p2._id)}})).status,409);});
test('admin finalization stores permanent MOTM and leaves GG Rating unchanged',async()=>{const before=(await request(`/stats/player/${p1._id}`)).data.stats;assert.equal((await request(`/matches/${matchId}/finalize-vote`,{token:'viewer',method:'POST'})).status,403);const final=await request(`/matches/${matchId}/finalize-vote`,{token:'admin',method:'POST'});assert.equal(final.status,200,JSON.stringify(final.data));assert.equal((await request(`/matches/${matchId}/votes`,{token:'other',method:'POST',body:{playerId:String(p2._id)}})).status,409);assert.equal(await Award.countDocuments({key:`motm:${matchId}`,player:p1._id}),1);const after=(await request(`/stats/player/${p1._id}`)).data.stats;assert.equal(after.ggRating,before.ggRating);assert.equal(after.averageRating,before.averageRating);});
test('linked-profile preference request cannot target another player and needs approval',async()=>{assert.equal((await request('/profile-requests',{token:'viewer',method:'POST',body:{playerId:String(p1._id),changes:{preferredPositions:['ST']}}})).status,403);assert.equal((await request('/profile-requests/admin/link',{token:'admin',method:'POST',body:{userId:String(viewer._id),playerId:String(p1._id)}})).status,200);assert.equal((await request('/profile-requests',{token:'viewer',method:'POST',body:{playerId:String(p2._id),changes:{preferredPositions:['ST']}}})).status,403);const rq=await request('/profile-requests',{token:'viewer',method:'POST',body:{playerId:String(p1._id),changes:{preferredPositions:['ST','LW'],clasicoSide:'Messi'}}});assert.equal(rq.status,201,JSON.stringify(rq.data));assert.deepEqual((await Player.findById(p1._id)).preferredPositions,[]);assert.equal((await request(`/profile-requests/admin/${rq.data._id}/approve`,{token:'admin',method:'POST'})).status,200);assert.deepEqual((await Player.findById(p1._id)).preferredPositions,['ST','LW']);assert.equal((await request('/profile-requests',{token:'viewer',method:'POST',body:{playerId:String(p1._id),changes:{clasicoSide:'Ronaldo'}}})).status,400);});
test('chat allows three monthly messages atomically and persists only five-day chat records',async()=>{const results=await Promise.all([1,2,3,4].map(()=>request('/chat',{token:'viewer',method:'POST',body:{message:'Temporary test message'}})));assert.deepEqual(results.map(r=>r.status).sort(),[201,201,201,409]);assert.ok(results.filter(r=>r.status===201).every(r=>r.data.message?.text==='Temporary test message'));const user=await User.findById(viewer._id).lean();assert.ok(user.chatMonth);assert.equal(user.chatMessagesUsed,3);assert.ok(await ChatMessage.exists({text:'Temporary test message'}));assert.equal((await request('/chat',{token:'other'})).data.messages.length,3);assert.equal((await request('/chat',{token:'other',method:'POST',body:{message:'x'.repeat(501)}})).status,400);});
test("concurrent profile approval and rejection settle once and match the saved player", async () => {
  const player = await Player.create({ name: "Profile review fixture", bio: "Original" });
  const pending = await ProfileChangeRequest.create({
    requestedBy: viewer._id, player: player._id, changes: { bio: "Approved change" }, before: { bio: "Original" },
  });
  const review = action => request(`/profile-requests/admin/${pending._id}/${action}`, { token: "admin", method: "POST" });
  const results = await Promise.all([review("approve"), review("reject")]);
  assert.deepEqual(results.map(result => result.status).sort(), [200, 404], JSON.stringify(results));
  const final = await ProfileChangeRequest.findById(pending._id).lean();
  const fresh = await Player.findById(player._id).lean();
  const approved = results[0].status === 200;
  assert.equal(final.status, approved ? "approved" : "rejected");
  assert.equal(fresh.bio, approved ? "Approved change" : "Original");
});

test('GG audit and migration are admin-only',async()=>{
  assert.equal((await request('/admin/gg/audit')).status,401);
  assert.equal((await request('/admin/gg/audit',{token:'viewer'})).status,403);
  assert.equal((await request(`/admin/gg/migration/${matchId}`,{token:'viewer'})).status,403);
});

test('historical GG migration recalculates canonically and changes only rating fields on voted matches',async()=>{
  const before=await Match.findById(matchId).lean();
  assert.ok(await Vote.exists({match:matchId}));
  const participants=before.participants.map(p=>({playerId:String(p.player),performanceCodes:p.player.toString()===p1._id.toString()?['finisher','wall']:['hero']}));
  const result=await request(`/admin/gg/migration/${matchId}`,{token:'admin',method:'POST',body:{participants}});
  assert.equal(result.status,200,JSON.stringify(result.data));
  const after=await Match.findById(matchId).lean();
  assert.equal(after.name,before.name);
  assert.equal(new Date(after.date).getTime(),new Date(before.date).getTime());
  assert.deepEqual(after.teamA,before.teamA);
  assert.deepEqual(after.teamB,before.teamB);
  assert.deepEqual(after.events,before.events);
  assert.equal(after.votingClosed,before.votingClosed);
  assert.equal(String(after.motmWinner),String(before.motmWinner));
  assert.deepEqual(after.participants.map(p=>({player:String(p.player),team:p.team,ownGoals:p.ownGoals})),before.participants.map(p=>({player:String(p.player),team:p.team,ownGoals:p.ownGoals})));
  for(const participant of after.participants){
    assert.equal(participant.ratingSystem,'gg-v3');
    assert.ok(Array.isArray(participant.performanceCodes));
    assert.ok(participant.performanceCodes.length>0);
    assert.equal(typeof participant.rating,'number');
    assert.equal(typeof participant.defensivePerformance,'number');
    if(String(participant.player)===String(p1._id)){assert.equal(participant.rating,7.9);assert.equal(participant.defensivePerformance,8.9);}else{assert.equal(participant.rating,5.9);assert.equal(participant.defensivePerformance,7.6);}
  }
});

test('admin can record manual Pace/Physical and the OVR endpoint exposes the cached current and career ratings',async()=>{
  const update=await request(`/players/${p1._id}/ovr-attributes`,{
    token:'admin',
    method:'PATCH',
    body:{pace:91,physical:87},
  });
  assert.equal(update.status,200,JSON.stringify(update.data));
  assert.equal(update.data.player.pace,91);
  assert.equal(update.data.player.physical,87);
  assert.equal(update.data.currentAttributes.pace,91);
  assert.equal(update.data.currentAttributes.physical,87);
  assert.equal(update.data.ovr,update.data.currentOvr);

  const first=await request(`/players/${p1._id}/attributes`);
  assert.equal(first.status,200,JSON.stringify(first.data));
  assert.equal(first.data.currentOvr,first.data.ovr);

  const second=await request(`/players/${p1._id}/attributes`);
  assert.equal(second.status,200,JSON.stringify(second.data));
  assert.equal(second.data.evidence.cached,true);
  assert.equal(second.data.careerOvr,first.data.careerOvr);
});

test('GG audit distinguishes missing codes and partial records',async()=>{
  const missing=await Match.create({
    date:new Date('2026-09-02'),name:'Audit Missing Codes',
    teamA:{label:'A',score:0},teamB:{label:'B',score:0},
    participants:[{player:p1._id,team:'A'},{player:p2._id,team:'B'}],events:[],
  });
  const partial=await Match.create({
    date:new Date('2026-09-03'),name:'Audit Partial',
    teamA:{label:'A',score:0},teamB:{label:'B',score:0},
    participants:[
      {player:p1._id,team:'A',performanceCodes:['wall'],rating:8.9,ratingSystem:'gg-v3'},
      {player:p2._id,team:'B',performanceCodes:['hero'],rating:7.6,ratingSystem:'gg-v3',defensivePerformance:7.6},
    ],events:[],
  });
  const before=await Match.findById(partial._id).lean();
  const migration=await request(`/admin/gg/migration/${partial._id}`,{token:'admin'});
  assert.equal(migration.status,200);
  const after=await Match.findById(partial._id).lean();
  assert.deepEqual(after,before);
  const audit=await request('/admin/gg/audit',{token:'admin'});
  assert.equal(audit.status,200,JSON.stringify(audit.data));
  assert.equal(audit.data.matches.find(row=>String(row.match._id)===String(missing._id)).classification,'needsPerformanceCodes');
  assert.equal(audit.data.matches.find(row=>String(row.match._id)===String(partial._id)).classification,'partiallyCompleted');
});

test('GG audit detects stored rating inconsistencies without rewriting them',async()=>{
  const match=await Match.create({
    date:new Date('2026-09-01'),name:'Audit Rating Issue',
    teamA:{label:'A',score:1},teamB:{label:'B',score:0},
    participants:[
      {player:p1._id,team:'A',performanceCodes:['wall'],rating:7.2,defensivePerformance:8.9,ratingSystem:'gg-v3'},
      {player:p2._id,team:'B',performanceCodes:['hero'],rating:5.9,defensivePerformance:7.6,ratingSystem:'gg-v3'},
    ],
    events:[{player:p1._id,type:'goal'}],
  });
  const audit=await request('/admin/gg/audit',{token:'admin'});
  assert.equal(audit.status,200,JSON.stringify(audit.data));
  const row=audit.data.matches.find(item=>String(item.match._id)===String(match._id));
  assert.ok(row);
  assert.equal(row.classification,'ratingIssue');
  assert.ok(row.ratingIssues.some(issue=>issue.playerId===String(p1._id)));
  const stored=await Match.findById(match._id).lean();
  assert.equal(stored.participants[0].rating,7.2);
});

test('closed-period awards and career achievements remain immutable across subsequent corrections',async()=>{for(let i=0;i<9;i++)await Match.create({...payload(),date:new Date('2025-06-01'),teamA:{label:'A',score:1},teamB:{label:'B',score:0}});await syncHistory();const original=await Award.findOne({key:'player:2025:0'}).lean();assert.ok(original);await Match.updateMany({date:{$lt:new Date('2026-01-01')}},{$set:{'participants.0.rating':0,'participants.1.rating':10}});await syncHistory();const kept=await Award.findOne({key:'player:2025:0'}).lean();assert.equal(String(kept.player),String(original.player));assert.ok(await Achievement.exists({player:p1._id,key:'goals:10'}));});
test("closed underplayed month has a display-only notice, not an Award record", async () => {
  await Match.create({ ...payload(), date: new Date("2024-12-22T00:00:00Z") });
  await syncHistory();
  assert.equal(await Award.countDocuments({ year: 2024, month: 12, type: { $in: ["player", "offensive", "defensive"] } }), 0);
  const response = await request("/stats/award-history?year=2024");
  assert.equal(response.status, 200, JSON.stringify(response.data));
  assert.ok(response.data.unawardedMonths.includes(12));
  assert.equal(response.data.awards.some(a => a.month === 12), false);
  const monthly = await request("/stats/awards?year=2024&month=12");
  assert.equal(monthly.status, 200);
  assert.equal(monthly.data.insufficientMatches, true);
  assert.equal(monthly.data.winner, null);
});

test('concurrent first sign-ins for one Firebase UID safely reuse the created user',async()=>{
  const results=await Promise.all(Array.from({length:12},()=>request('/auth/me',{token:'racer'})));
  assert.ok(results.every(result=>result.status===200),JSON.stringify(results.map(result=>({status:result.status,data:result.data}))));
  assert.equal(await User.countDocuments({firebaseUid:'test-racer'}),1);
});


test("rating explanation is read-only and uses the canonical server GG-v3 calculator", async () => {
  const before = await Match.findById(matchId).lean();
  const response = await request(`/rating-explanations/matches/${matchId}/players/${p1._id}`);
  assert.equal(response.status, 200, JSON.stringify(response.data));
  const explanation = response.data.explanation;
  assert.equal(explanation.available, true);
  assert.equal(explanation.formulaVersion, "gg-v3");
  assert.equal(explanation.player.id, String(p1._id));
  assert.equal(explanation.stats.goals, 1);
  assert.equal(explanation.calculated.matchRating, before.participants.find(row => String(row.player) === String(p1._id)).rating);
  assert.equal(explanation.calculated.defensiveRating, before.participants.find(row => String(row.player) === String(p1._id)).defensivePerformance);
  assert.ok(explanation.calculated.matchBreakdown.some(row => row.label === "Result"));
  assert.ok(explanation.calculated.defensiveBreakdown.some(row => row.label === "Goals Conceded"));
  assert.ok(explanation.explanation.matchRating.includes("clamped"));
  assert.equal(response.requestId?.length > 0, true);
  const after = await Match.findById(matchId).lean();
  assert.deepEqual(after, before);

  const badId = await request("/rating-explanations/matches/not-an-id/players/" + p1._id);
  assert.equal(badId.status, 400);
  const notParticipant = await request(`/rating-explanations/matches/${matchId}/players/${new mongoose.Types.ObjectId()}`);
  assert.equal(notParticipant.status, 404);
});

test("legacy rating explanation clearly reports unavailable formula facts instead of inventing a breakdown", async () => {
  const legacy = await Match.create({
    date: new Date("2026-10-02"),
    name: "Legacy Explanation No Formula Data",
    teamA: { label: "Legacy A", score: 0 },
    teamB: { label: "Legacy B", score: 0 },
    participants: [
      { player: p1._id, team: "A", rating: 7.2, defensivePerformance: null, ratingSystem: "legacy" },
      { player: p2._id, team: "B", rating: 6.4, defensivePerformance: null, ratingSystem: "legacy" },
    ],
    events: [],
  });
  const response = await request(`/rating-explanations/matches/${legacy._id}/players/${p1._id}`);
  assert.equal(response.status, 200, JSON.stringify(response.data));
  assert.equal(response.data.explanation.available, false);
  assert.equal(response.data.explanation.reason, "legacy-rating");
  assert.equal(response.data.explanation.stored.matchRating, 7.2);
  assert.equal(response.data.explanation.calculated, undefined);
});

test("players can submit rating disputes without changing the match and admins can review the append-only workflow", async () => {
  const user = await User.findById(viewer._id).lean();
  assert.equal(String(user.playerProfile), String(p1._id));

  const before = await Match.findById(matchId).lean();
  const forbidden = await request(`/rating-disputes/matches/${matchId}/players/${p2._id}`, {
    token: "viewer", method: "POST",
    body: { category: "match-rating", message: "I believe my rating is wrong." },
  });
  assert.equal(forbidden.status, 403);

  const tooShort = await request(`/rating-disputes/matches/${matchId}/players/${p1._id}`, {
    token: "viewer", method: "POST",
    body: { category: "match-rating", message: "wrong" },
  });
  assert.equal(tooShort.status, 400);

  const submitted = await request(`/rating-disputes/matches/${matchId}/players/${p1._id}`, {
    token: "viewer", method: "POST",
    body: { category: "match-rating", message: "Please explain why my goal and performance codes led to this rating." },
  });
  assert.equal(submitted.status, 201, JSON.stringify(submitted.data));
  const disputeId = submitted.data.dispute.id;
  assert.equal(submitted.data.dispute.status, "pending");
  assert.match(submitted.data.message, /have not been changed/);

  const afterSubmit = await Match.findById(matchId).lean();
  assert.deepEqual(afterSubmit, before);
  assert.equal(await RatingDispute.countDocuments({ match: matchId, player: p1._id, open: true }), 1);

  const duplicate = await request(`/rating-disputes/matches/${matchId}/players/${p1._id}`, {
    token: "viewer", method: "POST",
    body: { category: "other", message: "I have another concern with the same rating." },
  });
  assert.equal(duplicate.status, 409);

  assert.equal((await request("/rating-disputes/admin", { token: "viewer" })).status, 403);
  const inbox = await request("/rating-disputes/admin?status=pending", { token: "admin" });
  assert.equal(inbox.status, 200, JSON.stringify(inbox.data));
  assert.ok(inbox.data.disputes.some(item => item.id === disputeId));

  const start = await request(`/rating-disputes/admin/${disputeId}/review`, {
    token: "admin", method: "PATCH", body: { status: "reviewing", note: "" },
  });
  assert.equal(start.status, 200, JSON.stringify(start.data));
  assert.equal(start.data.dispute.status, "reviewing");
  const correction = await request(`/rating-disputes/admin/${disputeId}/review`, {
    token: "admin", method: "PATCH", body: { status: "correction_required", note: "Recheck the submitted performance codes." },
  });
  assert.equal(correction.status, 200, JSON.stringify(correction.data));
  assert.equal(correction.data.dispute.open, true);
  const close = await request(`/rating-disputes/admin/${disputeId}/review`, {
    token: "admin", method: "PATCH", body: { status: "resolved_no_change", note: "Canonical calculation matches the stored result." },
  });
  assert.equal(close.status, 200, JSON.stringify(close.data));
  assert.equal(close.data.dispute.open, false);
  assert.equal(close.data.dispute.history.length, 4);
  assert.deepEqual((await Match.findById(matchId).lean()), before);

  const mine = await request(`/rating-disputes/me?matchId=${matchId}`, { token: "viewer" });
  assert.equal(mine.status, 200, JSON.stringify(mine.data));
  assert.equal(mine.data.disputes.find(item => item.id === disputeId).status, "resolved_no_change");
  const repeatedReview = await request(`/rating-disputes/admin/${disputeId}/review`, {
    token: "admin", method: "PATCH", body: { status: "reviewing" },
  });
  assert.equal(repeatedReview.status, 409);
  assert.deepEqual((await Match.findById(matchId).lean()), before);
});


test("admin operational health reports live database pings and process-local provider observations", async () => {
  const denied = await request("/system/operations-health", { token: "viewer" });
  assert.equal(denied.status, 403);

  const response = await request("/system/operations-health", { token: "admin" });
  assert.equal(response.status, 200, JSON.stringify(response.data));
  assert.equal(response.data.success, response.data.status === "ok");
  assert.equal(response.data.databases.core.status, "connected");
  assert.ok(["connected", "unreachable", "disconnected", "not-configured"].includes(response.data.databases.clubs.status));
  assert.equal(response.data.providerScope, "process-local-observations");
  assert.equal(response.data.limits.externalProvidersAreNotProbedByThisEndpoint, true);
  assert.equal(response.data.limits.providerCountersResetOnRestart, true);
  assert.ok(Array.isArray(response.data.providers));
  assert.ok(response.data.providers.some(provider => provider.key === "gemini.editorial"));
  assert.ok(response.data.providers.some(provider => provider.key === "open-meteo-forecast"));
  assert.match(response.data.providerObservationsNote, /reset on restart/i);
  assert.equal(response.data.requestHealth.scope, "process-local-request-observations");
  assert.equal(response.data.requestHealth.windowMinutes, 15);
  assert.ok(Number.isFinite(response.data.requestHealth.window.requests));
  assert.ok(Number.isFinite(response.data.requestHealth.window.serverErrors5xx));
  assert.ok(Array.isArray(response.data.requestHealth.recentIncidents));
  assert.ok(response.data.requestHealth.recentIncidents.length <= 20);
  assert.doesNotMatch(JSON.stringify(response.data.requestHealth), /token=|authorization|not-an-object-id/);

  const invalidPath = "/players/not-an-object-id";
  const invalid = await request(invalidPath);
  assert.equal(invalid.status, 400);
  const afterInvalid = await request("/system/operations-health", { token: "admin" });
  assert.ok(afterInvalid.data.requestHealth.window.clientErrors4xx >= 1);
  assert.doesNotMatch(JSON.stringify(afterInvalid.data.requestHealth), /not-an-object-id/);

  const databaseHealth = await request("/system/database-health", { token: "admin" });
  assert.equal(databaseHealth.status, 200, JSON.stringify(databaseHealth.data));
  assert.ok(Number.isFinite(databaseHealth.data.quotaReferenceBytes));
  assert.ok(["environment-configured", "default-reference"].includes(databaseHealth.data.quotaReferenceSource));
  assert.match(databaseHealth.data.quotaReferenceNote, /not an authoritative Atlas quota/i);
  assert.equal(databaseHealth.data.collectionCountMethod, "estimatedDocumentCount");
  assert.ok(Number.isFinite(databaseHealth.data.collections.ratingDisputes));
});

test('season summary excludes per-match MOTM awards while match-level recognition remains stored', async () => {
  assert.ok(matchId);
  await Award.updateOne(
    { key: `motm:${matchId}` },
    { $set: {
      key: `motm:${matchId}`,
      type: 'motm',
      year: 2026,
      month: null,
      match: matchId,
      player: p1._id,
      playerName: 'Test Forward',
      value: 1,
      metric: 'votes',
    } },
    { upsert: true },
  );

  const result = await request('/stats/seasons');
  assert.equal(result.status, 200, JSON.stringify(result.data));
  const season = result.data.seasons.find(item => item.year === 2026);
  assert.ok(season, '2026 season should be present for the recorded test match');
  assert.equal(season.awards.some(award => award.type === 'motm'), false);
  assert.ok(await Award.exists({ key: `motm:${matchId}`, type: 'motm' }), 'match-level MOTM award remains persisted');
});

test("recording waits for the retry index and fails safely if initialization fails", async t => {
  const index = (await Match.collection.indexes()).find(entry => entry.key.submissionKey === 1);
  assert.equal(index?.unique, true);
  assert.equal(index?.sparse, true);
  const beforeCount = await Match.countDocuments();
  const init = t.mock.method(mongoose.model("Match"), "init", async () => { throw new Error("Fixture index failure"); });
  const response = await request("/matches", {
    token: "admin", method: "POST", body: { ...payload(), submissionId: crypto.randomUUID() },
  });
  init.mock.restore();
  assert.equal(response.status, 503);
  assert.match(response.data.message, /retry shortly/);
  assert.equal(await Match.countDocuments(), beforeCount);
});

test("match creation retries cannot fork records, stale corrections cannot overwrite and readback failure is recoverable", async () => {
  const submit = (body, id, token = 'admin') => request('/matches' + (id ? '/' + id : ''), {
    token, method: id ? 'PUT' : 'POST', body,
  });
  const good = payload();
  good.teamA.score = 1;
  good.teamB.score = 0;
  good.participants = good.participants.map(({ player, team }) => ({ player, team, ownGoals: 0, performanceCodes: [] }));
  const recording = { ...good, submissionId: crypto.randomUUID() };
  const parallel = await Promise.all([submit(recording), submit(recording)]);
  const original = parallel[0].data.match;
  const retried = await submit(recording);
  const stale = { ...good, expectedUpdatedAt: original.updatedAt };
  const edits = await Promise.all(['Edit A', 'Edit B'].map(name => submit({ ...stale, name }, original._id)));
  const later = await submit({ ...stale, name: 'Stale form' }, original._id);
  const originalPopulate = Match.prototype.populate;
  let dropped;
  try {
    Match.prototype.populate = async () => { throw new Error('Fixture post-write read failure'); };
    dropped = await submit({ ...good, name: 'Readback failure', submissionId: crypto.randomUUID() });
  } finally { Match.prototype.populate = originalPopulate; }
  const outcome = {
    concurrentCreates: parallel.map(r => r.status).sort(),
    replays: new Set([...parallel, retried].map(r => r.data.match?._id)).size,
    conflicts: edits.map(r => r.status).sort(),
    stale: later.status, readback: dropped.status,
    stored: await Match.countDocuments({ name: 'Readback failure' }),
  };

  assert.deepEqual(outcome, { concurrentCreates: [200, 201], replays: 1, conflicts: [200, 409], stale: 409, readback: 201, stored: 1 });
  assert.equal(retried.status, 200);
  assert.equal((await submit(recording, null, 'viewer')).status, 403);
  assert.equal((await submit({ ...recording, name: 'Conflicting intent' })).status, 409);
  assert.equal((await submit({ ...recording, submissionId: 'bad' })).status, 400);
  const fresh = await submit({ ...recording, submissionId: crypto.randomUUID() });
  assert.equal(fresh.status, 201);
  assert.notEqual(fresh.data.match._id, original._id);
  assert.equal(dropped.data.refreshPending, true);
  for (const { data } of [...parallel, retried, fresh, dropped]) {
    assert.equal(data.match.submissionKey, undefined);
    assert.equal(data.match.submissionDigest, undefined);
  }
});

test("admin may add exactly one missing assist to a voted regular current-period match without rewriting recognition", async () => {
  const [helper, scorer, opponent] = await Player.create([{ name: "Correction helper" }, { name: "Correction scorer" }, { name: "Correction opponent" }]);
  const date = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const body = {
    date, name: "Assist correction fixture", teamA: { label: "Team A", score: 2 }, teamB: { label: "Team B", score: 0 },
    participants: [helper, scorer, opponent].map((player, index) => ({ player: String(player._id), team: index < 2 ? "A" : "B", performanceCodes: [], ownGoals: 0 })),
    events: [{ player: String(helper._id), type: "goal", minute: 3 }, { player: String(scorer._id), type: "goal", minute: 6 }],
  };
  const created = await request("/matches", { token: "admin", method: "POST", body });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  const id = created.data.match._id;
  const path = `/matches/${id}`;
  const vote = await request(`${path}/votes`, { token: "viewer", method: "POST", body: { playerId: String(scorer._id) } });
  assert.equal(vote.status, 201);
  const snapshot = await Match.findById(id).lean();
  const previousStats = (await request(`/stats/player/${helper._id}`)).data;
  const corrected = { ...body, expectedUpdatedAt: snapshot.updatedAt.toISOString(), events: [...body.events, { player: String(helper._id), type: "assist" }] };
  const save = (value, token = "admin") => request(path, { token, method: "PUT", body: value });
  assert.equal((await save(corrected, "viewer")).status, 403);
  await User.updateOne({ firebaseUid: "test-other" }, { $set: { role: "editor" } });
  try { assert.equal((await save(corrected, "other")).status, 409); }
  finally { await User.updateOne({ firebaseUid: "test-other" }, { $set: { role: "viewer" } }); }
  for (const bad of [
    { ...corrected, expectedUpdatedAt: undefined }, { ...corrected, name: "Changed name" },
    { ...corrected, teamA: { ...body.teamA, score: 3 } },
    { ...corrected, participants: body.participants.map((p, i) => i ? p : { ...p, performanceCodes: ["finisher"] }) },
    { ...corrected, events: [{ ...body.events[0], minute: 10 }, body.events[1], corrected.events[2]] },
    { ...corrected, events: [...body.events, { player: String(opponent._id), type: "assist" }] },
    { ...corrected, events: [...corrected.events, corrected.events[2]] },
  ]) assert.equal((await save(bad)).status, 409, JSON.stringify(bad));
  const saved = await save(corrected);
  assert.equal(saved.status, 200, JSON.stringify(saved.data));
  assert.equal(saved.data.match.corrections, undefined);
  const stored = await Match.findById(id).select("+corrections").lean();
  assert.deepEqual(stored.events.slice(0, 2), snapshot.events);
  assert.equal(stored.events[2].type, "assist");
  assert.equal(String(stored.events[2].player), String(helper._id));
  assert.deepEqual(stored.teamA, snapshot.teamA);
  assert.deepEqual(stored.teamB, snapshot.teamB);
  assert.deepEqual(stored.classification, snapshot.classification);
  assert.deepEqual(stored.participants.slice(1), snapshot.participants.slice(1));
  assert.equal(stored.participants[0].rating, +(snapshot.participants[0].rating + 0.7).toFixed(1));
  assert.equal(stored.participants[0].defensivePerformance, snapshot.participants[0].defensivePerformance);
  assert.equal(stored.corrections.length, 1);
  assert.equal(stored.corrections[0].kind, "missing-assist");
  assert.equal(stored.votingClosed, false);
  assert.equal(stored.voteVersion, snapshot.voteVersion);
  assert.equal(await Vote.countDocuments({ match: id, player: scorer._id }), 1);
  assert.equal((await save(corrected)).status, 409);
  const read = await request(path);
  assert.equal(read.status, 200);
  assert.equal(read.data.voting.total, 1);
  assert.equal(read.data.match.participants[0].rating, stored.participants[0].rating);
  const afterStats = (await request(`/stats/player/${helper._id}`)).data;
  assert.equal(afterStats.stats.assists, previousStats.stats.assists + 1);
  assert.equal(afterStats.seasons[0].assists, previousStats.seasons[0].assists + 1);
  assert.equal(afterStats.stats.goals, previousStats.stats.goals);
  const finalized = await request(`${path}/finalize-vote`, { token: "admin", method: "POST" });
  assert.equal(finalized.status, 200, JSON.stringify(finalized.data));
  const closed = await Match.findById(id).lean();
  const awardBefore = await Award.findOne({ key: `motm:${id}` }).lean();
  const second = { ...corrected, expectedUpdatedAt: closed.updatedAt.toISOString(), events: [...corrected.events, { player: String(scorer._id), type: "assist" }] };
  const secondSaved = await save(second);
  assert.equal(secondSaved.status, 200, JSON.stringify(secondSaved.data));
  const closedAfter = await Match.findById(id).lean();
  assert.equal(String(closedAfter.motmWinner), String(scorer._id));
  assert.equal(closedAfter.votingClosed, true);
  assert.equal(closedAfter.voteVersion, closed.voteVersion);
  assert.deepEqual(await Award.findOne({ key: `motm:${id}` }).lean(), awardBefore);
  assert.equal(await Vote.countDocuments({ match: id }), 1);
  assert.equal((await request(path, { token: "admin", method: "DELETE" })).status, 409);
});
