import test from "node:test";
import assert from "node:assert/strict";
import { planVotedAssistCorrection } from "../server/services/votedAssistCorrection.js";
import { calculateGGParticipantRatings } from "../server/services/ratings/match.js";

function fixture() {
  const participants = ["kevin", "derick", "tarun", "jeswin", "richu"].map((player, i) => ({
    player, team: i < 3 ? "A" : "B", ratingSystem: "gg-v3", ownGoals: 0,
    performanceCodes: i === 0 ? ["off", "disaster", "clutch", "shooter"] : [],
  }));
  const events = [
    ...["kevin", "kevin", "derick", "derick", "jeswin", "jeswin", "jeswin", "jeswin", "richu"].map(player => ({ player, type: "goal", minute: null })),
    { player: "tarun", type: "assist", minute: null }, { player: "richu", type: "assist", minute: null },
  ];
  const saved = {
    date: new Date("2027-01-01T12:00:00Z"), updatedAt: new Date("2027-01-02T10:00:00Z"), name: "Football Match",
    teamA: { label: "Team A", score: 4 }, teamB: { label: "Team B", score: 5 }, classification: { clubMatch: false, clasico: false },
    participants: calculateGGParticipantRatings(participants, events, 4, 5), events, votingClosed: false,
  };
  const body = { ...structuredClone(saved), date: "2027-01-01", expectedUpdatedAt: saved.updatedAt.toISOString(),
    events: [{ player: "kevin", type: "assist" }, ...structuredClone(events).reverse()] };
  return { saved, body, now: new Date("2027-01-02T15:00:00Z") };
}

test("4–5 voted-match missing assist uses canonical rating and does not alter input", () => {
  const { saved, body, now } = fixture();
  const before = structuredClone(saved);
  assert.equal(saved.participants[0].rating, 7.1);
  const plan = planVotedAssistCorrection(saved, body, now);
  assert.deepEqual(plan, { added: { player: "kevin", type: "assist", minute: null }, playerId: "kevin", rating: 7.8 });
  assert.deepEqual(saved, before);
});

test("voted-match assist correction rejects prior periods, club-linked, legacy and non-additive changes", () => {
  const { saved, body, now } = fixture();
  for (const prior of [
    { ...saved, classification: { clubMatch: true } }, { ...saved, clubFixtureId: "club" },
    { ...saved, classification: { clubMatch: false, clasico: true } }, { ...saved, classification: undefined },
    { ...saved, clubVotePending: true }, { ...saved, clubSyncPending: true },
    { ...saved, participants: saved.participants.map(p => ({ ...p, ratingSystem: "legacy" })) },
  ]) assert.throws(() => planVotedAssistCorrection(prior, body, now));
  assert.throws(() => planVotedAssistCorrection(saved, body, new Date("2027-02-01T00:00:00Z")));
  assert.throws(() => planVotedAssistCorrection(saved, { ...body, expectedUpdatedAt: "2027-01-01" }, now));
  assert.throws(() => planVotedAssistCorrection(saved, { ...body, events: body.events.slice(1) }, now));
  assert.throws(() => planVotedAssistCorrection(saved, { ...body, events: [{ player: "kevin", type: "goal" }, ...body.events.slice(1)] }, now));
  assert.throws(() => planVotedAssistCorrection(saved, { ...body, participants: body.participants.map((p, i) => i === 0 ? { ...p, team: "B" } : p) }, now));
});
