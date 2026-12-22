import AuctionOffer from "../models/clubs/AuctionOffer.js";
import { returnEligibleAt } from "../../shared/contractTerms.js";
import { getClubsWorkspaceConnection } from "../config/clubsDatabase.js";
import { memberRosterIds } from "./workspaceAccounts.js";
import Player from "../models/Player.js";
import Club from "../models/clubs/Club.js";
import ClubContract from "../models/clubs/ClubContract.js";
import ClubHistory from "../models/clubs/ClubHistory.js";

export async function eligibleMembers(ids) {
  const [members, players] = await Promise.all([memberRosterIds(), Player.distinct("_id", { _id: { $in: ids } })]);
  return players.map(String).filter(id => members.has(id));
}

export async function checkSigning(playerId, clubId, session = null, now = new Date(), requestedAt) {
  if (!(await eligibleMembers([playerId])).length) throw new Error("Select a linked player in this community.");
  const departure = await ClubContract.findOne({ playerId, clubId, departedAt: { $ne: null } })
    .sort({ departedAt: -1 }).session(session).lean();
  if (departure?.returnAt > now) throw new Error("Can return to this club from " + departure.returnAt.toISOString());
  if (departure && requestedAt && requestedAt < departure.returnAt) throw new Error("Start a new request after the return date.");
}

// Free the existing partial unique signing slot while retaining the approved offer and ledger.
export async function finishSigning(clubId, playerId, when, session) {
  await AuctionOffer.updateOne({ clubId, playerId, status: "approved" },
    { $set: { status: "completed", completedAt: when } }, { session });
}

export function departureFields(term, when) {
  return { status: "released", scheduledEndAt: term.endAt, endAt: new Date(Math.min(+term.endAt, +when)),
    departedAt: when, returnAt: returnEligibleAt(when), releaseAt: null };
}

// One transaction per exact scheduled term. Never look up a replacement by player alone.
export async function releaseScheduled(now) {
  const due = ClubContract.find({ status: "active", releaseAt: { $ne: null, $lte: now } }).lean().cursor();
  for await (const row of due) {
    await getClubsWorkspaceConnection().transaction(async session => {
      const term = await ClubContract.findOne({ _id: row._id, status: "active", releaseAt: row.releaseAt, endAt: row.releaseAt }).session(session);
      if (!term) return;
      const change = await Club.updateOne({ _id: term.clubId, memberIds: term.playerId, captainIds: { $ne: term.playerId } },
        { $pull: { memberIds: term.playerId }, $inc: { __v: 1 } }, { session });
      if (!change.modifiedCount) return;
      await finishSigning(term.clubId, term.playerId, term.endAt, session);
      term.set(departureFields(term, term.endAt));
      await term.save({ session });
      await ClubHistory.create([{ clubId: term.clubId, playerId: term.playerId, eventType: "memberReleased",
        occurredAt: term.endAt, description: "Scheduled departure at contract expiry.", metadata: { contractId: term._id, returnAt: term.returnAt } }], { session });
    });
  }
}
