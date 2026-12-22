import { createHash } from "node:crypto";
import mongoose from "mongoose";
import { classifySides } from "../../shared/matchClassification.js";
import { clubDateStartUtc } from "../config/clubsRules.js";
import { getClubsWorkspaceConnection } from "../config/clubsDatabase.js";
import { memberRosterIds } from "./workspaceAccounts.js";
import Player from "../models/Player.js";
import Contract from "../models/clubs/ClubContract.js";
import Club from "../models/clubs/Club.js";

export async function detectMatch({ date, participants }) {
  const start = clubDateStartUtc(date);
  const end = new Date(+start + 86400000);
  if (!Array.isArray(participants) || participants.length > 100 ||
    participants.some(p => !mongoose.isObjectIdOrHexString(p?.player) || !["A","B"].includes(p.team))) {
    throw new Error("Choose valid players and sides.");
  }
  const ids = participants.map(p => String(p.player));
  const configured = Boolean(process.env.CLUBS_MONGODB_URI?.trim());
  if (configured && getClubsWorkspaceConnection().readyState !== 1) throw new Error("Clubs unavailable. Retry detection.");
  const [members, players, terms] = await Promise.all([
    memberRosterIds(), Player.find({ _id: { $in: ids } }).select("clasicoSide").lean(),
    configured ? Contract.find({ playerId: { $in: ids }, startAt: { $lt: end }, endAt: { $gt: start } }).sort("_id").lean() : [],
  ]);
  const clubs = terms.length ? await Club.find({ _id: { $in: terms.map(t => t.clubId) }, status: "approved" }).select("name").lean() : [];
  const evidence = participants.map(({ player, team }) => {
    const id = String(player);
    const profile = players.find(p => String(p._id) === id);
    const contracts = terms.filter(t => String(t.playerId) === id);
    const whole = contracts.filter(t => t.startAt <= start && t.endAt >= end);
    const ambiguous = contracts.length > 0 && (whole.length !== 1 || contracts.length > 1);
    const club = !ambiguous && clubs.find(c => String(c._id) === String(whole[0]?.clubId));
    return { player: id, team, linked: Boolean(profile && members.has(id)), ambiguous,
      affiliation: profile?.clasicoSide || "", clubId: club ? String(club._id) : null, clubName: club?.name || "" };
  }).sort((a,b) => a.player.localeCompare(b.player));
  const version = createHash("sha256").update(JSON.stringify([date, evidence,
    terms.map(t => [t._id, t.startAt, t.endAt, t.updatedAt])])).digest("hex");
  return { evidence, version, ...classifySides(evidence) };
}

export async function resolveRecord(body, res) {
  let result;
  try { result = await detectMatch(body); }
  catch (error) { res.status(503).json({ message: error.message }); return null; }
  if (body.detectionVersion && result.version !== body.detectionVersion) {
    res.status(409).json({ message: "Membership or sides changed. Check detection and review the teams again." });
    return null;
  }
  const { labels, clubMatch, clasico, clubs, affiliations, version, ambiguous } = result;
  if (labels.length) [body.teamA.label, body.teamB.label] = labels;
  return { version, clubMatch, clasico, clubs, affiliations, ambiguous };
}

// Bulk historical lookup for legacy records, never assume booking order equals recorded order.
export async function reviewerClubs(records, reviewerId) {
  const legacy = records.some(m => !m.classification);
  const terms = legacy ? await Contract.find({ playerId: reviewerId }).select("startAt endAt clubId").lean() : [];
  return new Map(records.map(match => {
    const side = match.participants.find(p => String(p.player) === String(reviewerId))?.team;
    const active = terms.filter(t => t.startAt <= match.date && match.date < t.endAt);
    return [String(match._id), match.classification ? match.classification.clubs?.[side] :
      active.length === 1 ? String(active[0].clubId) : null];
  }));
}
