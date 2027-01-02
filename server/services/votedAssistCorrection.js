import { isClosedPeriod, seasonMonth, seasonYear, SEASON_TIME_ZONE } from "../../shared/seasonCalendar.js";
import { calculateGGParticipantRatings, normalizePerformanceCodes } from "./ratings/match.js";
import { getMatchScores } from "./statistics.js";

const id = value => String(value?._id ?? value);
const fail = message => { throw new Error(message); };
const locked = "Matches with votes are locked except for an admin adding one missing assist to an open-period regular GG match.";
const eventKey = event => JSON.stringify([id(event.player), event.type, event.minute == null || event.minute === "" ? null : Number(event.minute)]);
const sameCodes = (a, b) => JSON.stringify(normalizePerformanceCodes(a)) === JSON.stringify(normalizePerformanceCodes(b));

// Do not apply the edited document: build an additive correction from the original
// snapshot. In particular retain event order/minutes, classifications, and votes.
export function planVotedAssistCorrection(previous, body, now = new Date()) {
  if (!previous || !body || !previous.updatedAt ||
      +new Date(body.expectedUpdatedAt) !== +new Date(previous.updatedAt)) {
    fail("This match changed. Reopen it to review the latest result.");
  }
  const date = new Date(previous.date);
  if (!Number.isFinite(+date) || date.toISOString().slice(0, 10) > now.toLocaleDateString("en-CA", { timeZone: SEASON_TIME_ZONE }) || isClosedPeriod(seasonYear(date), seasonMonth(date), now) ||
      previous.classification?.clubMatch !== false || previous.classification.clasico || previous.clubFixtureId ||
      previous.clubSyncPending || previous.clubVotePending ||
      !previous.participants?.length || previous.participants.some(p => p.ratingSystem !== "gg-v3" || !Array.isArray(p.performanceCodes))) {
    fail(locked);
  }
  if (body.date !== date.toISOString().slice(0, 10) || body.name !== previous.name ||
      ["teamA", "teamB"].some(side => body[side]?.label !== previous[side]?.label || body[side]?.score !== previous[side]?.score) ||
      !Array.isArray(body.participants) || body.participants.length !== previous.participants.length ||
      !Array.isArray(body.events) || body.events.length !== previous.events.length + 1 || body.events.length > 1000) fail(locked);
  const roster = new Map(previous.participants.map(p => [id(p.player), p]));
  const seen = new Set();
  for (const p of body.participants) {
    const pid = id(p?.player), before = roster.get(pid);
    if (!before || seen.has(pid) || p.team !== before.team || Number(p.ownGoals ?? 0) !== Number(before.ownGoals ?? 0) ||
        !Array.isArray(p.performanceCodes) || !sameCodes(p.performanceCodes, before.performanceCodes)) fail(locked);
    seen.add(pid);
  }
  const remaining = new Map();
  for (const event of previous.events) {
    const key = eventKey(event);
    remaining.set(key, (remaining.get(key) || 0) + 1);
  }
  let added;
  for (const event of body.events) {
    if (!event || !roster.has(id(event.player)) || !["goal", "assist"].includes(event.type)) fail(locked);
    const key = eventKey(event);
    if (remaining.get(key)) { remaining.set(key, remaining.get(key) - 1); continue; }
    if (added || event.type !== "assist" || (event.minute != null && event.minute !== "" &&
        (!Number.isInteger(Number(event.minute)) || Number(event.minute) < 0 || Number(event.minute) > 150))) fail(locked);
    added = { player: roster.get(id(event.player)).player, type: "assist", minute: event.minute == null || event.minute === "" ? null : Number(event.minute) };
  }
  if (!added || [...remaining.values()].some(Boolean)) fail(locked);
  const originalScores = getMatchScores(previous);
  if (originalScores.teamA !== previous.teamA.score || originalScores.teamB !== previous.teamB.score) fail(locked);
  const events = [...previous.events, added];
  const side = roster.get(id(added.player)).team;
  const sideEvents = events.filter(e => roster.get(id(e.player))?.team === side);
  if (sideEvents.filter(e => e.type === "assist").length > sideEvents.filter(e => e.type === "goal").length) {
    fail("Assists cannot exceed the number of goals scored by that side's players.");
  }
  const ratings = calculateGGParticipantRatings(previous.participants, events, originalScores.teamA, originalScores.teamB, { scoresIncludeOwnGoals: true });
  const player = ratings.find(p => id(p.player) === id(added.player));
  return { added, playerId: added.player, rating: player.rating };
}
