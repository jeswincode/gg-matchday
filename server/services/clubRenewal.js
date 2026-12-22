import { rollingExpiry, reviewDeadline } from "../../shared/contractTerms.js";
import { departureFields, finishSigning } from "./clubMembership.js";
import { createHash } from "node:crypto";
import { getClubsWorkspaceConnection } from "../config/clubsDatabase.js";
import { CLUB_MIN_MEMBERS, CLUB_MAX_MEMBERS, clubDateKey, clubDateStartUtc } from "../config/clubsRules.js";
import Club from "../models/clubs/Club.js";
import ClubContract from "../models/clubs/ClubContract.js";
import ClubHistory from "../models/clubs/ClubHistory.js";
import Decision from "../models/clubs/ClubRenewalDecision.js";
import { activeCaptainApprovalComplete } from "./clubsEconomy.js";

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

export async function renewalSnapshot(club, session = null, now = new Date()) {
  const contracts = await ClubContract.find({ clubId: club._id, status: "active" })
    .sort({ endAt: 1, _id: 1 }).session(session).lean();
  const open = contracts.filter(c => !c.releaseAt);
  const eligible = open.filter(c => c.endAt <= reviewDeadline(now));
  const eligiblePlayerIds = eligible.map(c => String(c.playerId));
  const boundaryAt = open[0]?.endAt ?? null;
  // Older decisions used the stored timestamp instead of midnight IST.
  const decisions = boundaryAt ? await Decision.find({
    clubId: club._id, boundaryAt: { $in: [boundaryAt, currentBoundary(boundaryAt)] },
  }).session(session).lean() : [];
  const decision = decisions.find(d => +d.boundaryAt === +boundaryAt) ||
    decisions.find(d => d.status !== "applied");
  const members = ids(club.memberIds);
  const captains = ids(club.captainIds);
  const rosterVersion = version([club._id, members, captains, eligiblePlayerIds,
    contracts.map(c => [c._id, c.playerId, c.startAt, c.endAt, c.renewalNumber, c.updatedAt])]);
  const proposalVersion = version(decision ? [decision._id, decision.revision, decision.status, decision.updatedAt,
    decision.rosterVersion, decision.retainedPlayerIds, decision.captainApprovalIds] : null);
  const valid = members.length > 0 && members.length <= CLUB_MAX_MEMBERS &&
    new Set(members).size === members.length && captains.length >= 1 && captains.length <= 2 &&
    new Set(captains).size === captains.length && captains.every(id => members.includes(id)) &&
    contracts.length === members.length && members.every(id => contracts.some(c => String(c.playerId) === id)) &&
    contracts.every(c => c.startAt < c.endAt && (!c.releaseAt || +c.releaseAt === +c.endAt));
  let blocked = "";
  if (!valid) blocked = "The active contracts and squad need checking. Contact a club admin before renewing.";
  else if (decisions.filter(d => d.status === pending).length > 1 || (decision && ![pending, "cancelled"].includes(decision.status))) {
    blocked = "This boundary has already been processed or has conflicting decisions. Reload contracts.";
  }
  const due = eligible.length > 0;
  const proposal = decision?.status === pending ? decision : null;
  const approvals = ids(proposal?.captainApprovalIds || []);
  const stale = Boolean(proposal && (proposal.rosterVersion !== rosterVersion ||
    approvals.length !== 1 || !captains.includes(approvals[0]) || captains.length !== 2));
  return { eligible, eligiblePlayerIds, contracts, decision, proposal, approvals, stale, boundaryAt, due, blocked, rosterVersion, proposalVersion };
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
  const now = new Date();
  const { eligiblePlayerIds, contracts, proposal, approvals, boundaryAt, due, blocked, stale, rosterVersion, proposalVersion } =
    await renewalSnapshot(club, null, now);
  const own = contracts.filter(c => String(c.playerId) === playerId);
  return {
    // This is a calendar-date preview, not the final persisted approval timestamp.
    // Stable within the same IST day; the applied term still uses the exact approval time.
    club, isCaptain, boundaryAt, due, blocked, nextEndAt: rollingExpiry(currentBoundary(now)),
    contracts: (isCaptain ? contracts : own).map(({ playerId, startAt, endAt, releaseAt, status }) => ({ playerId, startAt, endAt, releaseAt, status })),
    ...(isCaptain ? {
      eligiblePlayerIds, rosterVersion, proposalVersion,
      proposal: proposal && { stale, retainedPlayerIds: proposal.retainedPlayerIds, captainApprovalIds: approvals },
    } : { pendingApproval: Boolean(proposal && !stale) }),
  };
}

async function applyContracts(club, retained, snapshot, session, now) {
  const clubId = club._id;
  const leaving = [];
  const scheduled = [];
  const renewals = [];
  for (const term of snapshot.eligible) {
    const id = String(term.playerId);
    let patch;
    if (retained.includes(id)) {
      patch = { status: "expired", scheduledEndAt: term.endAt, endAt: new Date(Math.min(+now, +term.endAt)) };
      renewals.push({ clubId, playerId: id, startAt: now, endAt: rollingExpiry(now),
        source: "renewal", renewalNumber: (term.renewalNumber || 0) + 1 });
    } else if (term.endAt > now) {
      patch = { releaseAt: term.endAt };
      scheduled.push({ playerId: id, releaseAt: term.endAt });
    } else {
      patch = departureFields(term, now);
      await finishSigning(clubId, id, now, session);
      leaving.push(id);
    }
    const result = await ClubContract.updateOne({ _id: term._id, clubId, status: "active", releaseAt: null },
      { $set: patch }, { session });
    if (result.modifiedCount !== 1) conflict("A contract changed. Reload contracts.");
  }
  if (renewals.length) await ClubContract.create(renewals, { session, ordered: true });
  if (leaving.length) await Club.updateOne({ _id: clubId }, { $pull: { memberIds: { $in: leaving } } }, { session });
  const metadata = { boundaryAt: snapshot.boundaryAt, retainedPlayerIds: retained, releasedPlayerIds: leaving, scheduled };
  await ClubHistory.create([
    ...leaving.map(playerId => ({ clubId, playerId, eventType: "memberReleased",
      description: "Player released at contract renewal.", metadata })),
    { clubId, eventType: "formationChanged", description: "Individual contracts reviewed.", metadata },
  ], { session, ordered: true });
}

function validateRetention(club, body, snapshot) {
  const retained = body.retainedPlayerIds;
  const eligible = snapshot.eligiblePlayerIds;
  if (!Array.isArray(retained) || new Set(retained).size !== retained.length || retained.some(id => !eligible.includes(id))) {
    throw new RenewalError(400, "Select only players in the seven-day review.");
  }
  const leaving = eligible.filter(id => !retained.includes(id));
  if (ids(club.captainIds).some(id => leaving.includes(id))) {
    throw new RenewalError(400, "Use Captaincy to change roles before releasing a captain.");
  }
  if (snapshot.contracts.filter(c => !c.releaseAt).length - leaving.length < CLUB_MIN_MEMBERS && body.confirmUnderstaffed !== true) {
    throw new RenewalError(400, "Confirm recruitment will be required before booking fixtures.");
  }
  return retained;
}

async function submit(clubId, playerId, body, session) {
  const club = await authorizedClub(clubId, playerId, session, true);
  const snapshot = await renewalSnapshot(club, session);
  const { decision, proposal, approvals, boundaryAt, due, blocked, rosterVersion, proposalVersion, stale } = snapshot;
  if (blocked) conflict(blocked);
  if (!due) conflict("Renewal is not due yet. Reload contracts.");
  if (body?.boundaryAt !== boundaryAt.toISOString() || body?.rosterVersion !== rosterVersion ||
      body?.proposalVersion !== proposalVersion) conflict("The squad or proposal changed. Reload contracts and review again.");

  const retained = validateRetention(club, body, snapshot);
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
  if (complete) await applyContracts(club, retained, snapshot, session, values.appliedAt);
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
