import express from "express";
import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import FlickMatch from "../models/FlickMatch.js";
import User from "../models/User.js";
import { memberRosterIds } from "../services/workspaceAccounts.js";
import { isPracticeGameAccount } from "../services/gameScores.js";
import { gameNames, recordFlick, flickLeaderboard, flickRankingEnabled } from "../services/flickStandings.js";
import { newFlickMatch, validShot, advanceFlick, cpuFlick, SHOT_MS, FLICK_RULES_VERSION } from "../../shared/flickFootball.js";

const router = express.Router(), TTL = 45 * 60_000, INVITE_MS = 90_000;
const actor = req => String(req.user._id);
const formation = value => ["balanced","defensive","attacking"].includes(value) ? value : "balanced";
const active = () => ({ rulesVersion: FLICK_RULES_VERSION, expiresAt: { $gt: new Date() } });
const filterFor = (req, id) => ({ _id: id, participants: actor(req), ...active() });
const fail = (res, status, message) => res.status(status).json({ message });
const publicMatch = (m, id) => ({ id:m._id, mode:m.mode, status:m.status, practice:!flickRankingEnabled() || m.practice,
  names:m.names, side:m.participants.indexOf(id), opponentId:m.mode === "duel" ? m.participants.find(p => p !== id) : null,
  state:m.state, events:m.events, seq:m.seq, readyAt:m.readyAt, deadline:m.deadline, pausedAt:m.pausedAt, serverNow:Date.now(), saved:m.saved });
async function availableUsers() {
  const roster = await memberRosterIds();
  return (await User.find({ playerProfile: { $ne: null } }).select("_id playerProfile").lean()).filter(u => roster.has(String(u.playerProfile)));
}
async function finish(m) {
  if (!flickRankingEnabled() || m.status !== "complete" || m.saved || m.practice || m.state.winner == null) return m;
  if (await recordFlick(m)) {
    await FlickMatch.updateOne({ _id:m._id, status:"complete" }, { $set:{saved:true} });
    return { ...m, saved:true };
  }
  return m;
}
async function progress(m, shot = null) {
  const now = Date.now();
  const result = advanceFlick(m.state, shot);
  // No permanently tied game: after 30 extra golden-goal turns, an
  // unresolved draw is completed but excluded from W-L records.
  const complete = result.state.winner !== null || result.state.turns >= 90;
  const readyAt = now + result.duration + (result.state.lastGoal !== null ? 650 : 100);
  const event = { ...result.event, seq:m.seq+1, duration:result.duration };
  const next = await FlickMatch.findOneAndUpdate({ _id:m._id, seq:m.seq, status:"active", ...active() },
    { $set:{ state:result.state, status:complete?"complete":"active", readyAt, deadline:readyAt+SHOT_MS,
      events:[...(m.events || []).slice(-3),event] }, $inc:{seq:1} }, { returnDocument:"after" }).lean();
  return next ? finish(next) : FlickMatch.findById(m._id).lean();
}
async function tick(m) {
  if (m.status === "invited" && Date.now() > m.deadline) {
    return await FlickMatch.findOneAndUpdate({ _id:m._id, status:"invited" }, { $set:{ status:"cancelled" } }, { returnDocument:"after" }).lean() || await FlickMatch.findById(m._id).lean();
  }
  if (m.status === "complete") return finish(m);
  if (m.status !== "active" || m.pausedAt || Date.now() < m.readyAt) return m;
  if (m.mode === "solo" && m.state.turn === 1) {
    if (Date.now() < m.readyAt + 750) return m;
    return progress(m, cpuFlick(m.state));
  }
  if (Date.now() > m.deadline) return progress(m);
  return m;
}
router.get("/leaderboard", async (req,res) => {
  const mode = req.query.mode === "duel" ? "duel" : "solo";
  const opponent = typeof req.query.opponent === "string" && mongoose.isValidObjectId(req.query.opponent) ? req.query.opponent : null;
  res.json(await flickLeaderboard(mode, actor(req), opponent));
});
router.get("/lobby", async (req,res) => {
  const id = actor(req), users = await availableUsers(), names = await gameNames(users.map(u => u._id));
  const matches = await FlickMatch.find({ participants:id, ...active(), $or:[{ status:"active" },{status:"invited",deadline:{$gt:Date.now()}}] }).sort({createdAt:-1}).limit(20).lean();
  res.json({ players:users.filter(u=>String(u._id)!==id).map(u=>({id:String(u._id),name:names.get(String(u._id))?.name || "Baller"})),
    matches:matches.map(m=>publicMatch(m,id)) });
});
async function limit(req,res) {
  if (await FlickMatch.countDocuments({ participants:actor(req), createdAt:{$gte:new Date(Date.now()-60_000)} }) >= 8) {
    fail(res,429,"Wait a moment before starting another match."); return false;
  } return true;
}
router.post("/solo", async(req,res)=>{
  if (!await limit(req,res)) return;
  const id=actor(req), existing=await FlickMatch.findOne({participants:id,mode:"solo",status:"active",...active()}).lean();
  if (existing) return res.json(publicMatch(existing,id));
  const now=Date.now(), names=await gameNames([id]);
  const match=await FlickMatch.create({_id:randomUUID(),participants:[id],names:[names.get(id)?.name||"You","CPU"],
    mode:"solo",rulesVersion:FLICK_RULES_VERSION,practice:!flickRankingEnabled()||isPracticeGameAccount(req.user),status:"active",state:newFlickMatch([formation(req.body?.formation),"balanced"]),
    events:[],readyAt:now,deadline:now+SHOT_MS,createdAt:new Date(now),expiresAt:new Date(now+TTL)});
  res.status(201).json(publicMatch(match,id));
});
router.post("/invite",async(req,res)=>{
  const id=actor(req), other=String(req.body?.opponent||"");
  if (!mongoose.isValidObjectId(other)||id===other) return fail(res,400,"Choose another community player.");
  if (!await limit(req,res)) return;
  const valid=(await availableUsers()).some(u=>String(u._id)===other);
  if(!valid) return fail(res,404,"Player unavailable.");
  const names=await gameNames([id,other]);
  if(!names.has(other)) return fail(res,404,"Player unavailable.");
  const open=await FlickMatch.findOne({mode:"duel",participants:{$all:[id,other]},...active(),$or:[{status:"active"},{status:"invited",deadline:{$gt:Date.now()}}]}).lean();
  if(open) return res.json(publicMatch(open,id));
  const now=Date.now(),match=await FlickMatch.create({_id:randomUUID(),participants:[id,other],names:[names.get(id)?.name||"You",names.get(other).name],
    mode:"duel",rulesVersion:FLICK_RULES_VERSION,practice:!flickRankingEnabled()||isPracticeGameAccount(req.user)||names.get(other).practice,status:"invited",
    state:newFlickMatch([formation(req.body?.formation),"balanced"]),events:[],readyAt:now,deadline:now+INVITE_MS,createdAt:new Date(now),expiresAt:new Date(now+TTL)});
  res.status(201).json(publicMatch(match,id));
});
router.get("/match/:id",async(req,res)=>{
  const m=await FlickMatch.findOne(filterFor(req,req.params.id)).lean();
  if(!m) return fail(res,404,"Match unavailable.");
  res.json(publicMatch(await tick(m),actor(req)));
});
router.post("/match/:id/accept",async(req,res)=>{
  const id=actor(req),m=await FlickMatch.findOne(filterFor(req,req.params.id)).lean();
  if(!m || m.mode!=="duel" || m.participants[1]!==id || m.status!=="invited" || m.deadline<Date.now()) return fail(res,409,"Invitation is no longer available.");
  const now=Date.now();
  const started=await FlickMatch.findOneAndUpdate({_id:m._id,status:"invited",seq:m.seq},{$set:{status:"active",state:newFlickMatch([m.state.formations[0],formation(req.body?.formation)]),readyAt:now,deadline:now+SHOT_MS},$inc:{seq:1}},{returnDocument:"after"}).lean();
  res.json(publicMatch(started||await FlickMatch.findById(m._id).lean(),id));
});
router.post("/match/:id/shot",async(req,res)=>{
  const id=actor(req),m=await FlickMatch.findOne(filterFor(req,req.params.id)).lean();
  if(!m) return fail(res,404,"Match unavailable.");
  if(m.status!=="active"||m.pausedAt||m.seq!==req.body?.seq||m.participants[m.state.turn]!==id||Date.now()<m.readyAt||Date.now()>m.deadline) return fail(res,409,"Wait for your next turn.");
  const shot=req.body?.shot;
  if(!validShot(shot,m.state)) return fail(res,400,"Invalid shot.");
  res.json(publicMatch(await progress(m,shot),id));
});
router.post("/match/:id/pause",async(req,res)=>{
  const m=await FlickMatch.findOne(filterFor(req,req.params.id)).lean();
  const now=Date.now();
  if(!m||m.mode!=="solo"||m.status!=="active"||m.state.turn!==0||m.pausedAt||now<m.readyAt||now>=m.deadline)
    return fail(res,409,"Pause is only available during your Solo turn.");
  const updated=await FlickMatch.findOneAndUpdate({_id:m._id,seq:m.seq,status:"active",pausedAt:null},{$set:{pausedAt:now},$inc:{seq:1}},{returnDocument:"after"}).lean();
  res.json(publicMatch(updated||await FlickMatch.findById(m._id).lean(),actor(req)));
});
router.post("/match/:id/resume",async(req,res)=>{
  const m=await FlickMatch.findOne(filterFor(req,req.params.id)).lean();
  if(!m||m.mode!=="solo"||m.status!=="active"||!m.pausedAt)return fail(res,409,"No paused Solo match.");
  const updated=await FlickMatch.findOneAndUpdate({_id:m._id,seq:m.seq,status:"active",pausedAt:m.pausedAt},{$set:{pausedAt:null,deadline:Date.now()+Math.max(1000,m.deadline-m.pausedAt)},$inc:{seq:1}},{returnDocument:"after"}).lean();
  res.json(publicMatch(updated||await FlickMatch.findById(m._id).lean(),actor(req)));
});
router.post("/match/:id/leave",async(req,res)=>{
  const m=await FlickMatch.findOne(filterFor(req,req.params.id)).lean();
  if(!m) return fail(res,404,"Match unavailable.");
  if(["active","invited"].includes(m.status)) await FlickMatch.updateOne({_id:m._id,seq:m.seq,status:m.status},{$set:{status:"cancelled"},$inc:{seq:1}});
  res.json(publicMatch(await FlickMatch.findById(m._id).lean(),actor(req)));
});
export default router;
