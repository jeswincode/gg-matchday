import { createHash } from "node:crypto";
import { getClubsWorkspaceConnection } from "../config/clubsDatabase.js";
import { recallThreshold, returnEligibleAt } from "../../shared/contractTerms.js";
import { departureFields, finishSigning } from "./clubMembership.js";
import { RenewalError } from "./clubRenewal.js";
import Club from "../models/clubs/Club.js";
import ClubContract from "../models/clubs/ClubContract.js";
import ClubHistory from "../models/clubs/ClubHistory.js";

const reject = (message, status = 409) => { throw new RenewalError(status, message); };
const fingerprint = data => createHash("sha256").update(JSON.stringify(data)).digest("hex");
const deadline = now => new Date(+now + 48 * 3600000);

function election(state, now, excluded = [], round = 1, finalists) {
  return { kind: "election", excluded, round, votes: [], deadline: deadline(now),
    candidates: finalists || state.available.filter(id => !excluded.includes(id)) };
}

async function snapshot(clubId, actor, session, now) {
  const club = await Club.findOne({ _id: clubId, status: "approved" }).select("+leadership").session(session).lean();
  if (!club) reject("Club unavailable.", 404);
  const roster = club.memberIds.map(String);
  if (actor && !roster.includes(actor)) reject("Only current club members can participate.", 403);
  const captains = club.captainIds.map(String);
  const terms = await ClubContract.find({ clubId, status: "active" }).sort("_id").session(session).lean();
  const available = roster.filter(id => !captains.includes(id) && terms.some(t => String(t.playerId) === id && !t.releaseAt));
  const signature = fingerprint([roster, captains, terms.map(t => [t._id, t.releaseAt])]);
  const saved = club.leadership;
  const state = { roster, captains, terms, available, signature, ballot: saved?.ballot, clubId,
    version: fingerprint([signature, saved?.revision || 0, returnEligibleAt(now)]) };
  if (state.ballot && saved.signature !== signature) {
    state.ballot = state.ballot.kind === "election" ? election(state, now, state.ballot.excluded) : null;
    state.event = "Roster changed. Earlier leadership approvals cleared.";
  }
  return state;
}

function settle(state, now) {
  const b = state.ballot;
  if (!b) return;
  if (b.kind === "recall" && b.votes.length >= recallThreshold(state.roster.length)) {
    state.captains = state.captains.filter(id => id !== b.target);
    state.event = "Recall passed. Replacement election opened.";
    state.removed = b.target;
    state.ballot = election(state, now, [b.target]);
  } else if (b.kind === "election" && (b.deadline <= now || b.votes.length === state.roster.length)) {
    const results = b.candidates.map(id => ({ id, count: b.votes.filter(v => v.candidate === id).length }));
    const best = Math.max(0, ...results.map(r => r.count));
    const winners = results.filter(r => r.count === best).map(r => r.id);
    if (best && winners.length === 1) {
      state.assigned = winners[0];
      state.captains.push(state.assigned);
      state.event = "Captain elected with " + best + " votes.";
      state.ballot = null;
    } else {
      state.event = best ? "Tied election. Runoff opened." : "Voting reopened without a result.";
      state.ballot = election(state, now, b.excluded, b.round + 1, winners);
    }
    state.results = results;
  } else if (b.deadline <= now) {
    state.event = "Leadership request expired.";
    state.ballot = null;
  }
}

async function persist(state, session, actor) {
  const { clubId, roster, captains, ballot, event, assigned, removed, results } = state;
  const signature = fingerprint([roster, captains, state.terms.map(t => [t._id, t.releaseAt])]);
  await Club.updateOne({ _id: clubId }, { $set: { memberIds: roster, captainIds: captains,
    leadership: { signature, ballot, revision: state.version } }, $inc: { __v: 1 } }, { session });
  if (event) await ClubHistory.create([{ clubId, playerId: assigned || removed || actor,
    eventType: assigned ? "captainAssigned" : removed ? "captainLeft" : "formationChanged",
    description: event, metadata: { leadership: true, assigned, removed, results, captains } }], { session });
}

export async function readLeadership(clubId, actor) {
  const now = new Date();
  const s = await snapshot(clubId, actor, null, now);
  const b = s.ballot;
  const history = await ClubHistory.find({ clubId, "metadata.leadership": true }).sort({ occurredAt: -1 }).limit(20).lean();
  return { version: s.version, captains: s.captains, available: s.available, history, returnAt: returnEligibleAt(now),
    required: recallThreshold(s.roster.length), ballot: b && { kind: b.kind, target: b.target, from: b.from, deadline: b.deadline,
      round: b.round, candidates: b.candidates, count: b.votes.length, voted: b.votes.some(v => v.actor === actor) } };
}

export async function changeLeadership(clubId, actor, body = {}) {
  return getClubsWorkspaceConnection().transaction(async session => {
    const now = new Date();
    const s = await snapshot(clubId, actor, session, now);
    const { action, target } = body;
    if (body.version !== s.version) reject("Leadership changed. Review the current squad.");
    const b = s.ballot;
    if (action === "leave") {
      if (body.confirm !== true || body.returnAt !== returnEligibleAt(now).toISOString()) reject("Review the return date first.");
      const term = s.terms.find(t => String(t.playerId) === actor);
      if (!term) reject("No active membership term. Contact a club administrator.");
      await ClubContract.updateOne({ _id: term._id }, { $set: departureFields(term, now) }, { session });
      await finishSigning(clubId, actor, now, session);
      s.terms = s.terms.filter(t => t !== term);
      s.roster = s.roster.filter(id => id !== actor);
      s.available = s.available.filter(id => id !== actor);
      if (s.captains.includes(actor)) s.removed = actor;
      s.captains = s.captains.filter(id => id !== actor);
      s.ballot = (s.removed || b?.kind === "election") && s.roster.length ? election(s, now, b?.excluded) : null;
      s.event = s.removed ? "Captain left the club." : "Member left the club.";
      await ClubHistory.create([{ clubId, playerId: actor, eventType: "memberReleased", description: "Voluntary departure.",
        metadata: { returnAt: body.returnAt, contractId: term._id } }], { session });
    } else if (b && b.deadline <= now) {
      settle(s, now);
    } else if (!b && action === "handover" && s.captains.includes(actor) && s.available.includes(target)) {
      s.ballot = { kind: action, from: actor, target, deadline: deadline(now), votes: [] };
    } else if (b?.kind === "handover" && action === "accept" && actor === b.target && s.available.includes(actor) && s.captains.includes(b.from)) {
      s.captains = s.captains.map(id => id === b.from ? actor : id);
      s.removed = b.from;
      s.assigned = actor;
      s.event = "Captaincy handover accepted.";
      s.ballot = null;
    } else if (b?.kind === "handover" && action === "cancel" && [b.target, b.from].includes(actor)) {
      s.ballot = null;
      s.event = "Handover cancelled.";
    } else if (!b && action === "recall" && s.captains.includes(target) && actor !== target) {
      s.ballot = { kind: action, target, votes: [{ actor }], deadline: deadline(now) };
      settle(s, now);
    } else if (action === "vote" && b && !b.votes.some(v => v.actor === actor) &&
      ((b.kind === "recall" && b.target !== actor) || (b.kind === "election" && b.candidates.includes(target)))) {
      b.votes.push({ actor, candidate: b.kind === "election" ? target : undefined });
      settle(s, now);
    } else reject("Action unavailable for this member or already recorded.", 403);
    await persist(s, session, actor);
    return { status: s.event || "Recorded" };
  });
}

export async function maintainLeadership(now) {
  const cursor = Club.find({ status: "approved", "leadership.ballot.kind": { $exists: true } }).select("_id").lean().cursor();
  for await (const club of cursor) {
    await getClubsWorkspaceConnection().transaction(async session => {
      const state = await snapshot(club._id, null, session, now);
      if (state.ballot?.deadline <= now) settle(state, now);
      if (state.event) await persist(state, session);
    });
  }
}
