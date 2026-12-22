import { reviewDeadline } from "../../shared/contractTerms.js";
import Club from "../models/clubs/Club.js";
import Contract from "../models/clubs/ClubContract.js";
import Decision from "../models/clubs/ClubRenewalDecision.js";
import Player from "../models/Player.js";

export async function renewalQueue(now = new Date()) {
  const terms = await Contract.find({ status: "active", releaseAt: null, endAt: { $lte: reviewDeadline(now) } })
    .sort({ endAt: 1, _id: 1 }).lean();
  const clubIds = [...new Set(terms.map(t => String(t.clubId)))];
  if (!clubIds.length) return [];
  const [clubs, players, pending] = await Promise.all([
    Club.find({ _id: { $in: clubIds }, status: "approved" }).select("name memberIds").lean(),
    Player.find({ _id: { $in: terms.map(t => t.playerId) } }).select("name").lean(),
    Decision.find({ clubId: { $in: clubIds }, status: "pendingCaptainApproval" }).select("clubId boundaryAt").lean(),
  ]);
  const names = new Map(players.map(p => [String(p._id), p.name]));
  const groups = new Map();
  const approved = new Map(clubs.map(c => [String(c._id), c]));
  for (const term of terms) {
    const id = String(term.clubId);
    const club = approved.get(id);
    if (!club || !club.memberIds.some(p => String(p) === String(term.playerId))) continue;
    if (!groups.has(id)) groups.set(id, { ...term, clubName: club.name, players: [],
      timing: term.endAt <= now ? "Overdue" : "Due within seven days",
      awaiting: pending.some(p => String(p.clubId) === id && +p.boundaryAt === +term.endAt) });
    groups.get(id).players.push({ playerId: term.playerId, name: names.get(String(term.playerId)) || "Unknown player", endAt: term.endAt });
  }
  return [...groups.values()].map(g => ({ ...g, subtitle: g.timing + (g.awaiting ? " · Co-captain approval" : ""),
    detail: g.players.map(p => p.name + " · " + p.endAt.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) + " IST").join(" / ") }));
}
