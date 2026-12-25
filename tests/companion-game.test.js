import test from "node:test";
import assert from "node:assert/strict";
import { preparedGame, WORLD_WIDTH, FLOOR, KICK_Y, InputTape, replayInferno,
  STEP, MAX_TICKS, INFERNO_VERSION, formatGameTime, difficulty } from "../shared/companionGame.js";
import { saveGameHighScore, isPracticeGameAccount } from "../server/services/gameScores.js";
import GameHighScore from "../server/models/GameHighScore.js";
import { dockContact, transformDockPoint } from "../src/features/companion-game/arenaTransition.js";
import { TapControl } from "../src/features/companion-game/tapControl.js";
import { rankedSeed, INFERNO_GAME_ID, publicGameName, rankRows, validateRun } from "../server/services/companionCompetition.js";

test("the ranked opening kick freezes the game clock at the same reachable ball position", () => {
  const game = preparedGame(123);
  assert.equal(game.ticks, 0);
  assert.equal(game.hearts, 3);
  assert.equal(game.balls.length, 1);
  assert.ok(game.balls[0].vy > 0 && game.balls[0].y > 155 && game.balls[0].y < KICK_Y);
  assert.equal(formatGameTime(3333, true), "00:27.77");
  assert.deepEqual([0, 14, 15, 35, 60, 1500].map(difficulty), [1, 1, 2, 3, 4, 6]);
});

test("three-ball maximum, spare misses, shield, soft touch and slow-time duration", () => {
  const g = preparedGame(34);
  g.trigger({ type: "multiball", x: 180, y: 120 }, g.balls[0]);
  assert.equal(g.balls.length, 3);
  g.trigger({ type: "multiball", x: 180, y: 120 }, g.balls[0]);
  assert.equal(g.balls.length, 3);
  g.balls[1].y = 600;
  g.step();
  assert.equal(g.hearts, 3);
  assert.equal(g.balls.length, 2);
  g.trigger({ type: "shield", x: 180, y: 120 }, g.balls[0]);
  g.damage("fire", 180, FLOOR);
  assert.equal(g.hearts, 3);
  assert.equal(g.shield, false);
  g.damage("fire", 180, FLOOR);
  assert.equal(g.hearts, 3, "invulnerability after a hit");
  g.invincible = 0;
  g.balls = [];
  g.trigger({ type: "slow", x: 180, y: 120 }, null);
  g.trigger({ type: "soft", x: 180, y: 120 }, null);
  assert.equal(g.slow, 4);
  assert.equal(g.soft, 5);
  for (let i = 0; i <= 4 * 120; i++) g.step();
  assert.equal(g.slow, 0);
  assert.ok(g.soft > .98 && g.soft < 1);
});

test("last ball costs one heart and safely respawns near the Companion", () => {
  const g = preparedGame(12);
  g.balls[0].y = 600;
  g.step();
  assert.equal(g.hearts, 2);
  assert.equal(g.balls.length, 0);
  for (let i = 0; i < 80; i++) g.step(1);
  assert.equal(g.balls.length, 1);
  assert.equal(g.hearts, 2);
  assert.ok(g.balls[0].x >= 12 && g.balls[0].x <= WORLD_WIDTH - 12);
});

test("late hazards are bounded, warned, and twin lanes always leave a gap", () => {
  const g = preparedGame(12);
  g.ticks = 60 * 120;
  g.trapIndex = 2;
  g.trigger({ type: "trap", x: 180, y: 220 }, g.balls[0]);
  assert.equal(g.fires.length, 2);
  assert.ok(g.fires.every(f => f.kind === "twin" && f.warn >= 1.05));
  assert.ok(Math.abs(g.fires[0].endX - g.fires[1].endX) > 100);
  g.trigger({ type: "trap", x: 180, y: 220 }, g.balls[0]);
  assert.equal(g.fires.length, 2);
  g.fires = [];
  g.trapIndex = 1;
  g.trigger({ type: "trap", x: 120, y: 220 }, g.balls[0]);
  assert.equal(g.fires[0].kind, "comet");
  assert.notEqual(g.fires[0].x, g.fires[0].endX);
});

test("the next sole-ball return can be redirected away from a simultaneous hazard", () => {
  const game = preparedGame(44);
  const ball = { ...game.balls[0], x: 180, y: KICK_Y - .2, vx: 0, vy: -780 };
  const landing = game.landing(ball);
  game.fires = [{ x: landing.x, y: FLOOR - 27 - 250 * (landing.eta - .25), vx: 0, vy: 250, warn: .25 }];
  const angled = game.safeReturn(ball, 0);
  assert.notEqual(angled, 0);
  assert.ok(Math.abs(game.landing({ ...ball, vx: angled }).x - landing.x) >= 52);
});

function completedRun(seed) {
  const g = preparedGame(seed);
  const tape = new InputTape();
  let direction = 0;
  const eventTypes = new Set();
  for (let i = 0; i < 120 * 150 && !g.over; i++) {
    if (i % 20 === 0) {
      const target = g.balls.map(b => g.landing(b)).filter(Boolean).sort((a, b) => a.eta - b.eta)[0]?.x ?? 180;
      direction = Math.abs(target - g.player.x) > 7 ? Math.sign(target - g.player.x) : 0;
    }
    tape.push(direction);
    g.step(direction);
    for (const event of g.drain()) eventTypes.add(event.type);
    assert.ok(g.balls.length <= 3 && g.fires.length <= 2);
    assert.ok(g.player.x >= 22 && g.player.x <= WORLD_WIDTH - 22);
    assert.ok(g.balls.every(b => Number.isFinite(b.x) && Number.isFinite(b.y)));
  }
  // If the guided input survived unusually long, release away from the ball.
  while (!g.over && g.ticks < MAX_TICKS) {
    tape.push(-1);
    g.step(-1);
    g.drain();
  }
  return { g, tape, eventTypes };
}

test("competitive tape replays the identical run and rejects altered or incomplete claims", () => {
  const { g, tape } = completedRun(20261225);
  const bytes = tape.packed();
  const result = replayInferno(g.seed, tape.length, bytes);
  assert.deepEqual(result, { ticks: g.ticks, kicks: g.kicks, bestCombo: g.bestCombo });
  const corrupted = bytes.slice(); corrupted[0] |= 3;
  assert.equal(replayInferno(g.seed, tape.length, corrupted), null);
  const short = tape.length - 1;
  assert.equal(replayInferno(g.seed, short, bytes.slice(0, Math.ceil(short / 4))), null);
  assert.equal(replayInferno(g.seed, MAX_TICKS + 1, bytes), null);
  assert.equal(replayInferno(g.seed, tape.length, new Uint8Array(0)), null);
});

test("server enforces canonical tape, expiry, version, and elapsed time; ranked seed is scoped", () => {
  const { g, tape } = completedRun(22);
  const now = Date.now();
  const run = { gameId: INFERNO_GAME_ID, version: INFERNO_VERSION, seed: g.seed, issuedAt: new Date(now - g.time * 1000 - 100), expiresAt: new Date(now + 60_000) };
  const body = { ticks: g.ticks, tape: Buffer.from(tape.packed()).toString("base64") };
  assert.equal(validateRun(run, body, now)?.ticks, g.ticks);
  assert.equal(validateRun({ ...run, version: 99 }, body, now), null);
  assert.equal(validateRun({ ...run, expiresAt: new Date(now) }, body, now), null);
  assert.equal(validateRun({ ...run, issuedAt: new Date(now) }, body, now), null);
  assert.equal(validateRun(run, { ...body, tape: body.tape + "=" }, now), null);
  assert.equal(rankedSeed("one"), rankedSeed("one"));
  assert.notEqual(rankedSeed("one"), rankedSeed("two"));
  assert.equal(publicGameName("", "private@example.invalid"), "Baller");
  assert.deepEqual(rankRows([{ userId: "a", ticks: 12, name: "A" }, { userId: "b", ticks: 12, name: "B" },
    { userId: "c", ticks: 8, name: "C" }], "b").map(row => [row.rank, row.isYou]), [[1, false], [1, true], [3, false]]);
});

test("short taps produce a finite nudge; holds, side changes and cancel are deterministic", () => {
  const control = new TapControl();
  control.press(300, 400, 0, 1);
  control.release(.03, 1);
  assert.equal(control.input(.1), 1);
  assert.equal(control.input(.17), 0);
  control.press(10, 400, .2, 2);
  assert.equal(control.input(1), -1);
  control.move(300, 400, 2);
  assert.equal(control.input(1), 1);
  control.cancel();
  assert.equal(control.input(1 + STEP), 0);
});

test("twenty-minute upper bound leaves the tape within application's 64k request budget", () => {
  const tape = new InputTape();
  for (let i = 0; i < MAX_TICKS; i++) tape.push(i % 2 ? 1 : 0);
  const body = JSON.stringify({ runId: "4f36f5b2-2aca-4444-aaaa-1234567890ab", ticks: tape.length, tape: Buffer.from(tape.packed()).toString("base64") });
  assert.ok(Buffer.byteLength(body) < 64 * 1024);
  assert.throws(() => tape.push(0));
});

test("reusable games collection has one user/game record and atomic monotonic replacement", async () => {
  assert.deepEqual(Object.keys(GameHighScore.schema.paths).sort(), ["_id", "gameId", "score", "userId"]);
  assert.ok(GameHighScore.schema.indexes().some(([fields, options]) =>
    fields.userId === 1 && fields.gameId === 1 && options.unique === true));
  const scores = new Map();
  const model = { async updateOne(filter, update, options) {
    const key = JSON.stringify(filter);
    assert.deepEqual(Object.keys(update), ["$max"]);
    if (!scores.has(key) && !options?.upsert) throw new Error("unexpected missing row");
    scores.set(key, Math.max(scores.get(key) ?? 0, update.$max.score));
  } };
  const users = { findById(userId) { return { select() { return { async lean() {
    return userId === "admin" ? { email: " JESWINCODE@GMAIL.COM " } : { email: userId + "@test.invalid", role: "admin" };
  } }; } }; } };
  const put = (userId, gameId, score) => saveGameHighScore({ userId, gameId, score }, model, users);
  await put("user-a", "inferno-keep-up", 100);
  await put("user-a", "inferno-keep-up", 80);
  await put("user-a", "inferno-keep-up", 100);
  await Promise.all([put("user-a", "inferno-keep-up", 120), put("user-a", "inferno-keep-up", 110)]);
  assert.equal(scores.size, 1);
  assert.equal([...scores.values()][0], 120);
  await put("user-a", "future-game", 50);
  await put("user-b", "inferno-keep-up", 75);
  assert.equal(scores.size, 3);
  assert.equal(await put("admin", "inferno-keep-up", 999999), false);
  assert.equal(await put("admin", "future-game", 999999), false);
  assert.equal(scores.size, 3, "the shared writer cannot save admin scores for any game");
  assert.equal(isPracticeGameAccount({ email: " JESWINCODE@GMAIL.COM " }), true);
  assert.equal(isPracticeGameAccount({ email: "other-owner@test.invalid", role: "admin" }), false);
  await assert.rejects(put("user-a", "inferno-keep-up", -1));
});


test("dock anchoring follows a tile's translated and rotated top edge without changing tile size", () => {
  const tiles = [ { x: 10, y: 700, width: 64, height: 52 },
    { x: 80, y: 700, width: 64, height: 52 } ];
  const contact = dockContact(tiles, 110);
  assert.equal(contact.index, 1);
  assert.equal(contact.fraction, 30 / 64);
  assert.deepEqual(transformDockPoint(tiles[1], contact.fraction), { x: 110, y: 700 });
  assert.deepEqual(transformDockPoint(tiles[1], contact.fraction, { a: 1, b: 0, c: 0, d: 1, e: -2, f: -30 }),
    { x: 108, y: 670 });
  const theta = Math.PI / 180;
  const tilt = transformDockPoint(tiles[1], contact.fraction,
    { a: Math.cos(theta), b: Math.sin(theta), c: -Math.sin(theta), d: Math.cos(theta), e: 2, f: -8 });
  assert.ok(Math.abs(tilt.x - 112.454) < .01);
  assert.ok(Math.abs(tilt.y - 691.969) < .01);
  assert.equal(dockContact(tiles, 78).index, 1);
  assert.equal(dockContact(tiles, 78).fraction, 10 / 64);
});
