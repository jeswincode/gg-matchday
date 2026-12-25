import { createHash } from "node:crypto";
import { INFERNO_VERSION, MAX_TICKS, TICK_RATE, replayInferno } from "../../shared/companionGame.js";

export const INFERNO_GAME_ID = "inferno-keep-up";
export const RUN_TTL = 45 * 60_000;

// Equal ranked conditions for all-time records: each community has one
// deterministic seed for this rules version, not a separate daily-score table.
export function rankedSeed(scope) {
  return createHash("sha256").update(INFERNO_GAME_ID + ":" + INFERNO_VERSION + ":" + scope).digest().readUInt32LE(0);
}
export function publicGameName(playerName, accountName) {
  const name = String(playerName || accountName || "").trim();
  return name && !name.includes("@") ? name.slice(0, 80) : "Baller";
}
export function validateRun(run, body, now) {
  if (!run || run.gameId !== INFERNO_GAME_ID || run.version !== INFERNO_VERSION ||
      new Date(run.expiresAt).getTime() <= now) return null;
  const ticks = body?.ticks;
  const tape = body?.tape;
  if (!Number.isInteger(ticks) || ticks <= 0 || ticks > MAX_TICKS || typeof tape !== "string" ||
      tape.length > Math.ceil(Math.ceil(MAX_TICKS / 4) / 3) * 4 || !/^[A-Za-z0-9+/]*={0,2}$/.test(tape)) return null;
  const bytes = Buffer.from(tape, "base64");
  if (bytes.toString("base64") !== tape || bytes.length !== Math.ceil(ticks / 4)) return null;
  // The session was issued before the introductory kick. Neither pauses nor
  // loading screens can contribute ticks. A replay cannot outpace real time.
  if (ticks / TICK_RATE * 1000 > now - new Date(run.issuedAt).getTime() + 1000) return null;
  return replayInferno(run.seed, ticks, bytes);
}
export function rankRows(rows, userId) {
  let last = null, rank = 0;
  return rows.map((row, index) => {
    if (last !== row.ticks) { rank = index + 1; last = row.ticks; }
    return { rank, name: row.name, ticks: row.ticks, isYou: String(row.userId) === String(userId) };
  });
}
