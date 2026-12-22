import { createHash } from "node:crypto";
import Match from "../models/Match.js";
import Player from "../models/Player.js";
import Club from "../models/clubs/Club.js";
import Fixture from "../models/clubs/ClubMatch.js";
import Pool from "../models/clubs/ClubMatchBet.js";
import { ClubCreditBet as Prediction } from "../models/clubs/ClubCreditBet.js";
import Wallet from "../models/clubs/PlayerWallet.js";
import PlayerLedger from "../models/clubs/PlayerWalletTransaction.js";
import ClubLedger from "../models/clubs/ClubWalletTransaction.js";
import { getClubsWorkspaceConnection } from "../config/clubsDatabase.js";
import { CLUB_REWARDS } from "../config/clubsRules.js";
import { getMatchScores } from "./statistics.js";
import { calculateGGParticipantRatings } from "./ratings/match.js";
import { playerClubMatchReward } from "./clubsMatchSettlement.js";
import { creditClubWallet, debitClubWallet, creditPlayerWallet, debitPlayerWallet } from "./clubsEconomy.js";
import { playerEvents } from "./clubCreditMarkets.js";
import { rebuildClubPlayerStats } from "./clubsMatchSync.js";
import { rebuildPlayerStatistics } from "./persistedStatistics.js";
import { refreshPlayerAttributes } from "./playerAttributes.js";
import { scheduleHistory } from "./history.js";

const digest = x => createHash("sha256").update(JSON.stringify(x)).digest("hex");
const sum = rows => rows.reduce((n,r) => n + r.amount, 0);
const stop = message => { throw new Error(message); };
const review = "Review the original match and ledger in Clubs Admin.";

function facts(m) {
  return { score: [m.teamA.score, m.teamB.score], participants: m.participants, events: m.events };
}

function proposedFacts(m, counts) {
  const events = [];
  for (const p of m.participants) {
    const id = String(p.player);
    for (const type of ["goal", "assist"]) {
      const originals = m.events.filter(e => String(e.player) === id && e.type === type);
      const n = counts ? counts[id]?.[type + "s"] : originals.length;
      if (!Number.isInteger(n) || n < 0 || n > 100) stop("Provide whole goal and assist counts for each player.");
      for (let i = 0; i < n; i++) events.push(originals[i] || { player: p.player, type });
    }
  }
  const scores = getMatchScores({ participants: m.participants, events, teamA: { score: 0 }, teamB: { score: 0 } });
  if (events.length > 1000 || events.filter(e => e.type === "assist").length > scores.teamA + scores.teamB) stop("Check goal and assist totals.");
  return { score: [scores.teamA, scores.teamB], events,
    participants: calculateGGParticipantRatings(m.participants.map(p => ({ ...p, player: String(p.player) })), events, scores.teamA, scores.teamB) };
}

function performance(row, playerId) {
  const p = row.participants.find(item => String(item.player) === playerId);
  const events = playerEvents(row, playerId);
  return { ...events, rating: p.rating, reward: playerClubMatchReward({ ...events, rating: p.rating,
    cleanSheet: row.score[p.team === "A" ? 1 : 0] === 0, motm: false }) };
}

const clubReward = ([own, other]) => own === other ? CLUB_REWARDS.matchDraw : own > other ? CLUB_REWARDS.matchWin : 0;

async function plan(m, fixture, counts, session = null) {
  if (!fixture || !m?.classification?.clubs || fixture.settlementStatus !== "settled" || m.clubSyncPending || m.clubVotePending ||
    m.voteVersion || m.votingClosed || m.participants.some(p => p.ratingSystem !== "gg-v3")) {
    stop("Requires a settled, classified GG match with no votes or pending updates. " + review);
  }
  const filter = { clubMatchId: fixture._id };
  const before = facts(m), after = proposedFacts(m, counts);
  const roster = m.participants.map(p => String(p.player));
  const clubs = [m.classification.clubs.A, m.classification.clubs.B];
  const reversed = String(fixture.clubAId) !== clubs[0];
  if (clubs[Number(reversed)] !== String(fixture.clubAId) || clubs[1 - Number(reversed)] !== String(fixture.clubBId) ||
    fixture.clubAScore !== before.score[Number(reversed)] || fixture.clubBScore !== before.score[1 - Number(reversed)]) stop("Club mapping or score mismatch. " + review);
  const blocked = [];
  if (Math.sign(before.score[0] - before.score[1]) !== Math.sign(after.score[0] - after.score[1])) {
    blocked.push("Outcome changes can affect first-win and streak rewards. Review achievement policy before adjusting.");
  }
  if (await Pool.exists(filter).session(session) || await Prediction.exists(filter).session(session)) {
    blocked.push("Predictions exist. A settlement policy decision is required before correction.");
  }
  const entries = await PlayerLedger.find(filter).sort("_id").session(session).lean();
  const awards = await ClubLedger.find(filter).sort("_id").session(session).lean();
  const wallets = await Wallet.find({ playerId: { $in: roster } }).session(session).lean();
  const squads = await Club.find({ _id: { $in: clubs } }).session(session).lean();
  const names = await Player.find({ _id: { $in: roster } }).select("name").lean();
  const changes = m.participants.map(p => {
    const id = String(p.player);
    const from = performance(before,id), to = performance(after,id);
    const ledger = entries.filter(e => String(e.playerId) === id);
    const paid = sum(ledger);
    const difference = to.reward - paid;
    const label = names.find(n => String(n._id) === id)?.name || id;
    const balance = wallets.find(w => String(w.playerId) === id)?.balance;
    if (paid !== from.reward || ledger.some(e => String(e.clubId) !== m.classification.clubs[p.team])) blocked.push(label + " · review recorded credits.");
    if (balance == null || balance + difference < 0) blocked.push(label + " · insufficient available credits.");
    return { label, id, clubId: m.classification.clubs[p.team], from, to, paid, difference, ledger: ledger.map(e => e.amount) };
  });
  for (const [index, id] of clubs.entries()) {
    const club = squads.find(c => String(c._id) === id);
    const ledger = awards.filter(e => String(e.clubId) === id);
    const paid = sum(ledger.filter(row => row.type !== "club_achievement"));
    const reward = score => clubReward(index === 0 ? score : [...score].reverse());
    const difference = reward(after.score) - paid;
    if (!club || paid !== reward(before.score) || club.balance - club.committedBalance + difference < 0) blocked.push("Review club balance and available credits.");
    changes.push({ id, label: club?.name, paid, difference, ledger: ledger.map(e => e.amount) });
  }
  if (entries.some(e => !roster.includes(String(e.playerId))) || awards.some(e => !clubs.includes(String(e.clubId)))) blocked.push("Unexpected ledger. " + review);
  const version = digest([m._id, m.updatedAt, m.classification, before, after, entries, awards, blocked]);
  return { before, after, version, blocked, changes, reversed, classification: m.classification };
}

export async function reviewCorrection(id, body, actor) {
  const match = await Match.findById(id).select("+correction +corrections").lean();
  if (!match) stop("Match unavailable.");
  if (body?.version && match.corrections?.some(r => r.version === body.version)) return { status: "Recorded" };
  if (match.correction) stop("Correction queued. Check synchronization in Clubs Admin.");
  const fixture = await Fixture.findOne({ mainMatchId: id }).lean();
  const result = await plan(match, fixture, body?.counts);
  if (!body?.confirm) return result;
  if (body.confirm !== true || !body.counts || body.version !== result.version) stop("The review changed. Refresh the calculation.");
  const reason = String(body.reason || "").trim();
  if (!reason || reason.length > 500) stop("Enter a reason up to 500 characters.");
  if (result.blocked.length) stop(result.blocked.join(" "));
  if (!result.changes.some(c => c.from && (c.from.goals !== c.to.goals || c.from.assists !== c.to.assists))) stop("No change to record.");
  const updated = await Match.updateOne({ _id: id, updatedAt: match.updatedAt, voteVersion: match.voteVersion, correction: null },
    { $set: { correction: { version: result.version, counts: body.counts, actor, reason, previous: match.updatedAt } } }, { timestamps: false });
  if (!updated.modifiedCount) stop("Concurrent update. Review again.");
  return { status: "Queued" };
}

// The core intent survives a crash. The one Clubs transaction records its applied version with all deltas.
// After that checkpoint retries only need to publish the approved facts and refresh derived stats.
export async function finishCorrection(id) {
  const m = await Match.findById(id).select("+correction").lean();
  const intent = m?.correction;
  if (!intent) return;
  const version = intent.version;
  const connection = getClubsWorkspaceConnection();
  const result = await connection.transaction(async session => {
    const fixture = await Fixture.findOne({ mainMatchId: id }).select("+correctionReceipt").session(session).lean();
    if (fixture?.correctionReceipt?.version === version) return fixture.correctionReceipt;
    const current = await plan(m, fixture, intent.counts, session);
    if (current.version !== version || current.blocked.length) stop("Correction requires ledger review.");
    for (const row of current.changes) {
      if (!row.difference) continue;
      const pay = row.difference > 0;
      const change = row.from ? (pay ? creditPlayerWallet : debitPlayerWallet) : (pay ? creditClubWallet : debitClubWallet);
      await change({ session, playerId: row.id, clubId: row.id, amount: Math.abs(row.difference), type: "adjustment",
        description: "Match correction · " + intent.reason.slice(0,200),
        refs: { mainMatchId: m._id, clubMatchId: fixture._id, ...(row.from && { clubId: row.clubId }) },
        idempotencyKey: "correction:" + version + ":" + row.id });
    }
    const [a,b] = current.reversed ? [...current.after.score].reverse() : current.after.score;
    await Fixture.updateOne({ _id: fixture._id }, { $set: { clubAScore: a, clubBScore: b,
      winnerClubId: a === b ? null : a > b ? fixture.clubAId : fixture.clubBId, correctionReceipt: current } }, { session });
    return current;
  });
  const { after } = result;
  await Match.updateOne({ _id: id, "correction.version": version, updatedAt: intent.previous }, {
    $set: { participants: after.participants, events: after.events, "teamA.score": after.score[0], "teamB.score": after.score[1],
      "correction.published": true },
    $push: { corrections: { ...intent, ...result, at: new Date() } },
  });
  const published = await Match.exists({ _id: id, "correction.version": version, "correction.published": true });
  if (!published) return;
  const ids = m.participants.map(p => String(p.player));
  for (const clubId of Object.values(m.classification.clubs)) await rebuildClubPlayerStats(clubId);
  await rebuildPlayerStatistics(ids);
  for (const player of ids) await refreshPlayerAttributes(player);
  scheduleHistory();
  await Match.updateOne({ _id: id, "correction.version": version }, { $unset: { correction: 1 } });
}
