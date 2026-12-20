import { createHash } from "node:crypto";
import { getClubsWorkspaceConnection } from "../config/clubsDatabase.js";
import { CLUB_MIN_MEMBERS, CLUB_MAX_MEMBERS, clubDateKey, clubDateStartUtc, nextRenewalBoundary } from "../config/clubsRules.js";
import Club from "../models/clubs/Club.js";
import ClubContract from "../models/clubs/ClubContract.js";
import ClubHistory from "../models/clubs/ClubHistory.js";
import Decision from "../models/clubs/ClubRenewalDecision.js";
import { activeCaptainApprovalComplete, validateRetention } from "./clubsEconomy.js";

export class RenewalError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const conflict = message => { throw new RenewalError(409, message); };
const version = value => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const pending = "pendingCaptainApproval";
const ids = values => values.map(String);
const currentBoundary = date => clubDateStartUtc(clubDateKey(date));

export async function renewalSnapshot(club, session = null) {
  const contracts = await ClubContract.find({ clubId: club._id, status: "active" })
    .sort({ endAt: 1, _id: 1 }).session(session).lean();
  const boundaryAt = contracts.length ? currentBoundary(contracts[0].endAt) : null;
  // Older decisions used the stored timestamp instead of midnight IST.
  const decisions = boundaryAt ? await Decision.find({
    clubId: club._id, boundaryAt: { $in: [boundaryAt, ...contracts.map(c => c.endAt)] },
  }).session(session).lean() : [];
  const [decision] = decisions;
  const members = ids(club.memberIds);
  const captains = ids(club.captainIds);
  const rosterVersion = version([club._id, members, captains,
    contracts.map(c => [c._id, c.playerId, c.startAt, c.endAt, c.renewalNumber, c.updatedAt])]);
  const proposalVersion = version(decision ? [decision._id, decision.revision, decision.status, decision.updatedAt,
    decision.rosterVersion, decision.retainedPlayerIds, decision.captainApprovalIds] : null);
  const valid = members.length >= CLUB_MIN_MEMBERS && members.length <= CLUB_MAX_MEMBERS &&
    new Set(members).size === members.length && captains.length >= 1 && captains.length <= 2 &&
    new Set(captains).size === captains.length && captains.every(id => members.includes(id)) &&
    contracts.length === members.length && members.every(id => contracts.some(c => String(c.playerId) === id)) &&
    contracts.every(c => +currentBoundary(c.endAt) === +boundaryAt && c.startAt < boundaryAt);
  let blocked = "";
  if (!valid) blocked = "The active contracts and squad need checking. Contact a club admin before renewing.";
  else if (decisions.length > 1 || (decision && ![pending, "cancelled"].includes(decision.status))) {
    blocked = "This boundary has already been processed or has conflicting decisions. Reload contracts.";
  }
  const due = Boolean(boundaryAt && Date.now() >= +boundaryAt);
  const proposal = decision?.status === pending ? decision : null;
  const approvals = ids(proposal?.captainApprovalIds || []);
  const stale = Boolean(proposal && (proposal.rosterVersion !== rosterVersion ||
    approvals.length !== 1 || !captains.includes(approvals[0]) || captains.length !== 2));
  return { contracts, decision, proposal, approvals, stale, boundaryAt, due, blocked, rosterVersion, proposalVersion };
}

async function authorizedClub(clubId, playerId, session, captainOnly) {
  const club = await Club.findOne({ _id: clubId, status: "approved" })
    .select("_id name memberIds captainIds").session(session);
  if (!club) throw new RenewalError(404, "Active club not found.");
  if (!ids(club.memberIds).includes(playerId)) throw new RenewalError(403, "Only club members can view contracts.");
  if (captainOnly && !ids(club.captainIds).includes(playerId)) throw new RenewalError(403, "Only club captains can renew.");
  return club;
}

export async function readContracts(clubId, playerId) {
  const club = await authorizedClub(clubId, playerId, null, false);
  const isCaptain = ids(club.captainIds).includes(playerId);
  const { contracts, proposal, approvals, boundaryAt, due, blocked, stale, rosterVersion, proposalVersion } =
    await renewalSnapshot(club);
  const own = contracts.filter(c => String(c.playerId) === playerId);
  return {
    club, isCaptain, boundaryAt, due, blocked, nextEndAt: boundaryAt && nextRenewalBoundary(boundaryAt),
    contracts: (isCaptain ? contracts : own).map(({ playerId, startAt, endAt, status }) => ({ playerId, startAt, endAt, status })),
    ...(isCaptain ? {
      rosterVersion, proposalVersion,
      proposal: proposal && { stale, retainedPlayerIds: proposal.retainedPlayerIds, captainApprovalIds: approvals },
    } : { pendingApproval: Boolean(proposal && !stale) }),
  };
}

async function applyContracts(club, retained, snapshot, session) {
  const { contracts, boundaryAt } = snapshot;
  const clubId = club._id;
  const leaving = ids(club.memberIds).filter(id => !retained.includes(id));
  const captainIds = ids(club.captainIds).filter(id => retained.includes(id));
  const metadata = { boundaryAt, retainedPlayerIds: retained, releasedPlayerIds: leaving };
  // Close the old rows before inserting replacements under the partial unique index.
  for (const contract of contracts) {
    const result = await ClubContract.updateOne({ _id: contract._id, clubId, status: "active" },
      { $set: { status: retained.includes(String(contract.playerId)) ? "expired" : "released" } }, { session });
    if (result.modifiedCount !== 1) conflict("A contract changed. Reload contracts.");
  }
  await ClubContract.create(contracts.filter(c => retained.includes(String(c.playerId))).map(c => ({
    clubId, playerId: c.playerId, startAt: boundaryAt, endAt: nextRenewalBoundary(boundaryAt),
    source: "renewal", renewalNumber: (c.renewalNumber || 0) + 1,
  })), { session, ordered: true });
  await Club.updateOne({ _id: clubId }, { $set: { memberIds: retained, captainIds } }, { session, runValidators: true });
  await ClubHistory.create([
    ...leaving.map(playerId => ({ clubId, playerId, eventType: "memberReleased",
      description: "Player released at contract renewal.", metadata })),
    { clubId, eventType: "formationChanged", description: "Club roster renewed with retained players.", metadata },
  ], { session, ordered: true });
}

async function submit(clubId, playerId, body, session) {
  const club = await authorizedClub(clubId, playerId, session, true);
  const snapshot = await renewalSnapshot(club, session);
  const { decision, proposal, approvals, boundaryAt, due, blocked, rosterVersion, proposalVersion, stale } = snapshot;
  if (blocked) conflict(blocked);
  if (!due) conflict("Renewal is not due yet. Reload contracts.");
  if (body?.boundaryAt !== boundaryAt.toISOString() || body?.rosterVersion !== rosterVersion ||
      body?.proposalVersion !== proposalVersion) conflict("The squad or proposal changed. Reload contracts and review again.");

  let retained;
  try {
    retained = validateRetention(club.memberIds, body.retainedPlayerIds, club.captainIds);
  } catch (error) {
    throw new RenewalError(400, error.message);
  }
  const replacing = body.replaceProposal === true;
  const matches = proposal && JSON.stringify(ids(proposal.retainedPlayerIds).sort()) === JSON.stringify([...retained].sort());
  if (replacing && (!proposal || (matches && !stale))) conflict("No changed proposal to replace. Reload contracts.");
  if (proposal && !replacing) {
    if (stale || !matches) conflict("The proposal differs. Review it or explicitly replace it to reset approvals.");
    if (approvals.includes(playerId)) conflict("You already approved this proposal. Reload contracts.");
  }
  const captainApprovalIds = replacing ? [playerId] : [...approvals, playerId];
  const complete = activeCaptainApprovalComplete(club.captainIds, captainApprovalIds);
  const status = complete ? "applied" : pending;
  const values = { retainedPlayerIds: retained, captainApprovalIds, status, rosterVersion,
    revision: (decision?.revision || 0) + 1, appliedAt: complete ? new Date() : null };

  // Serialize pending votes against concurrent membership changes too. Transaction
  // retries must re-read the roster and compare the original review tokens.
  const lock = await Club.updateOne({ _id: clubId, status: "approved" }, { $inc: { __v: 1 } }, { session });
  if (lock.modifiedCount !== 1) conflict("Club changed. Reload contracts.");
  if (complete) await applyContracts(club, retained, snapshot, session);
  if (decision) {
    const update = { $set: values };
    if (replacing || decision.status === "cancelled") {
      const previous = { ...decision };
      delete previous.previousAttempts;
      update.$push = { previousAttempts: { ...previous, supersededAt: new Date(), supersededBy: playerId } };
    }
    const result = await Decision.updateOne({ _id: decision._id, status: decision.status }, update, { session, runValidators: true });
    if (result.modifiedCount !== 1) conflict("Proposal changed. Reload contracts.");
  } else {
    await Decision.create([{ clubId, boundaryAt, ...values }], { session });
  }
  return { status, captainApprovalIds, retainedPlayerIds: retained };
}

export async function submitRenewal(clubId, playerId, body) {
  const session = await getClubsWorkspaceConnection().startSession();
  try {
    return await session.withTransaction(() => submit(clubId, playerId, body, session));
  } catch (error) {
    if (error.code === 11000) conflict("An active contract or decision changed. Reload contracts.");
    throw error;
  } finally {
    await session.endSession();
  }
}
