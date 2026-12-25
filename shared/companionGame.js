// Pure, versioned fixed-step arcade simulation. The same implementation runs
// on phones and in the server's replay verifier. Render frames never drive time.
export const INFERNO_VERSION = 1;
export const TICK_RATE = 120;
export const STEP = 1 / TICK_RATE;
export const MAX_TICKS = 20 * 60 * TICK_RATE;
export const WORLD_WIDTH = 360;
export const WORLD_HEIGHT = 520;
export const FLOOR = WORLD_HEIGHT - 4;
export const KICK_Y = WORLD_HEIGHT - 33;
export const BALL_RADIUS = 12;
const PLAYER_RADIUS = 22;
const H = WORLD_HEIGHT, W = WORLD_WIDTH, BR = BALL_RADIUS, PR = PLAYER_RADIUS;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function randomSource(seed) {
  return () => {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t ^= t + Math.imul(t ^ t >>> 7, 61 | t);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

export function mirrorX(x) {
  const span = W - 2 * BR;
  const mod = ((x - BR) % (2 * span) + 2 * span) % (2 * span);
  return BR + (mod > span ? 2 * span - mod : mod);
}
export function difficulty(time) {
  if (time < 15) return 1;
  if (time < 35) return 2;
  if (time < 60) return 3;
  return Math.min(6, 4 + Math.floor((time - 60) / 30));
}
function gravity(time) { return 470 + 52 * (difficulty(time) - 1); }
function launch(time) {
  return Math.sqrt(2 * gravity(time) * (KICK_Y - BR)) + 100 + 30 * (difficulty(time) - 1);
}
export function formatGameTime(ticks, precision = false) {
  const centiseconds = Math.floor(Math.max(0, ticks) * 100 / TICK_RATE);
  const seconds = Math.floor(centiseconds / 100);
  const time = String(Math.floor(seconds / 60)).padStart(2, "0") + ":" + String(seconds % 60).padStart(2, "0");
  return precision ? time + "." + String(centiseconds % 100).padStart(2, "0") : time;
}

export class InfernoGame {
  constructor(seed) {
    if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new Error("Invalid run seed");
    this.seed = seed;
    this.random = randomSource(seed);
    this.ticks = 0;
    this.player = { x: W / 2, v: 0, dir: 1 };
    this.hearts = 3;
    this.events = [];
    this.balls = [];
    this.runes = [];
    this.fires = [];
    this.invincible = 0;
    this.kickFx = 0;
    this.wait = 0;
    this.shield = false;
    this.slow = 0;
    this.soft = 0;
    this.over = false;
    this.serial = 0;
    this.kicks = 0;
    this.combo = 0;
    this.bestCombo = 0;
    this.nextTrap = 15;
    this.nextBonus = 11;
    this.bonusIndex = 0;
    this.trapIndex = 0;
    this.createBall(W / 2, KICK_Y, 0, -launch(0));
    this.kickFx = .26;
    this.emit("kick", W / 2, KICK_Y);
  }
  get time() { return this.ticks / TICK_RATE; }
  get level() { return difficulty(this.time); }

  emit(type, x, y, value = null) {
    // A long replay is allowed to discard visual events without changing state.
    if (this.events.length >= 64) this.events.shift();
    this.events.push({ type, x, y, value });
  }
  drain() { return this.events.splice(0); }
  createBall(x, y, vx, vy) {
    if (this.balls.length >= 3) return null;
    const ball = { id: ++this.serial, x: clamp(x, BR, W - BR), y, vx, vy, spin: 0 };
    this.balls.push(ball);
    return ball;
  }
  damage(kind, x, y) {
    if (this.over || this.invincible > 0) return;
    this.invincible = 1.1;
    if (this.shield) {
      this.shield = false;
      this.emit("shield-hit", x, y);
      return;
    }
    this.hearts--;
    this.combo = 0;
    this.emit("hurt", x, y, kind);
    if (this.hearts <= 0) {
      this.over = true;
      this.emit("over", x, y);
    }
  }
  serve() {
    this.createBall(this.player.x, KICK_Y, 0, -launch(this.time));
    this.kickFx = .26;
    this.emit("serve", this.player.x, KICK_Y);
  }
  fly(ball, dt) {
    ball.vy += gravity(this.time) * dt;
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    if (ball.x < BR) { ball.x = 2 * BR - ball.x; ball.vx = Math.abs(ball.vx); }
    else if (ball.x > W - BR) { ball.x = 2 * (W - BR) - ball.x; ball.vx = -Math.abs(ball.vx); }
    if (ball.y < BR && ball.vy < 0) {
      ball.y = BR + (BR - ball.y);
      ball.vy = Math.max(155, Math.abs(ball.vy) * .95);
    }
    ball.spin += ball.vx * dt * .014;
  }
  landing(ball) {
    const copy = { ...ball };
    // Slow time can end before the next landing, so simulate the remaining
    // effect as well as the ordinary trajectory.
    for (let i = 1; i <= 650; i++) {
      const dt = this.slow > (i - 1) * STEP ? STEP * .64 : STEP;
      this.fly(copy, dt);
      if (copy.y >= KICK_Y && copy.vy > 0) return { x: copy.x, eta: i * STEP };
    }
    return null;
  }
  scheduleRune(ball) {
    if (this.runes.length >= 2) return;
    let type;
    if (this.time >= this.nextBonus) {
      const order = ["multiball", "shield", "slow", "soft"];
      type = order[this.bonusIndex++ % order.length];
      this.nextBonus = this.time + 17 + this.random() * 5;
      if (type === "multiball" && this.balls.length === 3) type = "shield";
      if (type === "shield" && this.shield) type = "soft";
    } else if (this.time >= this.nextTrap) {
      type = "trap";
      this.nextTrap = this.time + Math.max(6.2, 12 - this.level) + this.random() * 2;
    } else return;
    // Place a rune in a reachable ascent region; at higher tiers some drift
    // makes deliberately guiding a return into (or away from) the rune useful.
    const t = .34 + this.random() * .2;
    const x = mirrorX(ball.x + ball.vx * t);
    const y = ball.y + ball.vy * t + .5 * gravity(this.time) * t * t;
    this.runes.push({
      id: ++this.serial, type, x: clamp(x + (this.level > 2 ? (this.random() - .5) * 36 : 0), 28, W - 28),
      y: clamp(y, 90, 350), life: 8,
    });
  }
  // A late-stage hazard may already be in flight when a new return is launched.
  // Prefer the player's intended angle, but reserve a reachable intercept
  // away from a simultaneous mandatory fireball collision.
  safeReturn(ball, intended) {
    const candidates = [intended, intended + 35, intended - 35, intended + 75, intended - 75, -intended, 0];
    for (const candidate of candidates) {
      const vx = clamp(candidate, -200, 200);
      const predicted = this.landing({ ...ball, vx });
      if (!predicted || Math.abs(predicted.x - this.player.x) > predicted.eta * 300 + PR) continue;
      const conflict = this.fires.some(f => {
        const slowed = this.slow > 0 ? .64 : 1;
        const travel = Math.max(0, (FLOOR - 27 - f.y) / f.vy);
        const eta = (f.warn + travel) / slowed;
        const x = clamp(f.x + f.vx * travel, BR, W - BR);
        return Math.abs(predicted.x - x) < 52 && Math.abs(predicted.eta - eta) < .68;
      });
      if (!conflict) return vx;
    }
    return clamp(intended, -200, 200);
  }
  kick(ball) {
    this.kicks++;
    this.combo++;
    this.bestCombo = Math.max(this.combo, this.bestCombo);
    const off = clamp((ball.x - this.player.x) / 29, -1, 1);
    let vx = off * 125 + this.player.v * .22;
    if (Math.abs(vx) < 55) {
      const dir = ball.x < W * .27 ? 1 : ball.x > W * .73 ? -1 : this.random() < .5 ? -1 : 1;
      vx = dir * (72 + 9 * this.level + this.random() * 32);
    }
    ball.vy = -launch(this.time);
    ball.y = KICK_Y - .2;
    ball.vx = this.balls.length === 1 && this.fires.length ? this.safeReturn(ball, vx) : clamp(vx, -200, 200);
    this.kickFx = .29;
    this.player.dir = ball.vx >= 0 ? 1 : -1;
    this.emit("kick", ball.x, KICK_Y);
    this.scheduleRune(ball);
  }
  hazard(rune, kind, x, vx = 0) {
    const vy = 250 + this.level * 17 + (kind === "comet" ? 45 : 0);
    // Warn for at least 1.05 s even at the maximum tier. Project the landing
    // lane and delay a drop that intersects the only valid ball return.
    let warn = 1.05 + (kind === "twin" ? .15 : 0);
    const travel = (FLOOR - 27 - rune.y) / vy;
    const endX = clamp(x + vx * travel, BR, W - BR);
    if (this.balls.length === 1) {
      const p = this.landing(this.balls[0]);
      if (p && Math.abs(p.x - endX) < 57 && Math.abs(p.eta - (warn + travel)) < .8) {
        warn = Math.max(warn, p.eta + .85 - travel);
      }
    }
    // Prevent two warnings from creating an impossible return by overlapping
    // contiguous danger lanes exactly at the same height/time.
    for (const other of this.fires) {
      const otherTravel = Math.max(0, (FLOOR - 27 - other.y) / other.vy);
      const otherEnd = clamp(other.x + other.vx * otherTravel, BR, W - BR);
      if (Math.abs(otherEnd - endX) < 74 && Math.abs(other.warn + otherTravel - (warn + travel)) < .65) {
        warn = Math.max(warn, other.warn + otherTravel + .75 - travel);
      }
    }
    this.fires.push({ id: ++this.serial, x, y: rune.y, vx, vy, warn, kind, endX });
  }
  trigger(rune, ball) {
    if (rune.type === "multiball") {
      for (const side of [-1, 1]) this.createBall(ball.x + side * 8, ball.y + side * 4,
        clamp(ball.vx + side * 97, -200, 200), -Math.max(150, Math.abs(ball.vy)));
    } else if (rune.type === "shield") {
      this.shield = true;
    } else if (rune.type === "slow") {
      this.slow = 4;
    } else if (rune.type === "soft") {
      this.soft = 5;
    } else {
      const cap = this.level >= 4 ? 2 : 1;
      if (this.fires.length >= cap) return;
      this.trapIndex++;
      if (this.time >= 60 && this.trapIndex % 3 === 0 && this.fires.length === 0) {
        // Twins reserve a wide center gap. Avoid the exact only-ball landing
        // lane (hazard() also staggers a conflicting drop).
        const x = clamp(rune.x, 74, W - 74);
        this.hazard(rune, "twin", x - 59);
        this.hazard(rune, "twin", x + 59);
      } else if (this.time >= 35 && this.trapIndex % 2 === 0) {
        const vx = rune.x < W / 2 ? 82 : -82;
        this.hazard(rune, "comet", rune.x, vx);
      } else {
        this.hazard(rune, "magma", rune.x);
      }
    }
    this.emit(rune.type, rune.x, rune.y);
  }
  // Intro uses the same ball arc but does not count toward ranked time.
  introStep() {
    this.kickFx = Math.max(0, this.kickFx - STEP);
    this.fly(this.balls[0], STEP);
    return this.balls[0].vy > 0 && this.balls[0].y > 155;
  }
  step(input = 0) {
    if (this.over) return;
    this.ticks++;
    this.invincible = Math.max(0, this.invincible - STEP);
    this.kickFx = Math.max(0, this.kickFx - STEP);
    const dt = this.slow > 0 ? STEP * .64 : STEP;
    this.slow = Math.max(0, this.slow - STEP);
    this.soft = Math.max(0, this.soft - STEP);
    const target = clamp(input, -1, 1) * 300;
    this.player.v += (target - this.player.v) * Math.min(1, STEP * (input ? 17 : 25));
    if (Math.abs(this.player.v) < .7) this.player.v = 0;
    this.player.x = clamp(this.player.x + this.player.v * STEP, PR, W - PR);
    if (input) this.player.dir = input;
    if (this.wait > 0) {
      this.wait -= STEP;
      if (this.wait <= 0 && !this.balls.length) this.serve();
    }
    for (const ball of [...this.balls]) {
      const oldY = ball.y, wasUp = ball.vy < 0;
      this.fly(ball, dt);
      if (oldY < KICK_Y && ball.y >= KICK_Y && ball.vy > 0 &&
          Math.abs(ball.x - this.player.x) <= PR + BR + (this.soft > 0 ? 17 : 5)) this.kick(ball);
      if (wasUp) {
        for (let i = this.runes.length - 1; i >= 0; i--) {
          const rune = this.runes[i];
          if (Math.hypot(ball.x - rune.x, ball.y - rune.y) <= BR + 21) {
            this.runes.splice(i, 1);
            this.trigger(rune, ball);
          }
        }
      }
    }
    const previous = this.balls.length;
    this.balls = this.balls.filter(ball => ball.y < H + BR);
    if (previous > this.balls.length) this.emit("miss", this.player.x, FLOOR, previous - this.balls.length);
    if (previous && !this.balls.length) {
      this.damage("miss", this.player.x, FLOOR);
      if (!this.over) {
        this.wait = .55;
        this.runes = [];
        this.fires = [];
      }
    }
    this.runes = this.runes.filter(rune => (rune.life -= dt) > 0);
    for (let i = this.fires.length - 1; i >= 0; i--) {
      const f = this.fires[i];
      if (f.warn > 0) {
        f.warn = Math.max(0, f.warn - dt);
        if (f.warn === 0 && this.balls.length === 1) {
          const p = this.landing(this.balls[0]);
          const travel = Math.max(0, (FLOOR - 27 - f.y) / f.vy) / (this.slow > 0 ? .64 : 1);
          if (p && Math.abs(p.x - f.endX) < 52 && Math.abs(p.eta - travel) < .62) f.warn = .75;
        }
        continue;
      }
      f.x = clamp(f.x + f.vx * dt, BR, W - BR);
      f.y += f.vy * dt;
      // The orange glow and tail are decorative; only the solid core is live.
      if (f.y > FLOOR - 47 && f.y < FLOOR + 10 && Math.abs(f.x - this.player.x) < PR + 8) {
        this.damage("fire", f.x, f.y);
        this.fires.splice(i, 1);
      } else if (f.y > H + 25) {
        this.fires.splice(i, 1);
      }
    }
    if (this.ticks >= MAX_TICKS && !this.over) {
      this.over = true;
      this.emit("over", this.player.x, FLOOR, "limit");
    }
  }
}

export function preparedGame(seed) {
  const game = new InfernoGame(seed);
  for (let i = 0; i < TICK_RATE * 5; i++) {
    if (game.introStep()) { game.drain(); return game; }
  }
  throw new Error("Opening ball did not reach the tutorial position");
}

// Each fixed step contributes exactly two bits: 0 = idle, 1 = left, 2 =
// right; 3 is invalid. Even the maximum duration stays under 64 KiB JSON.
export class InputTape {
  constructor() { this.bytes = new Uint8Array(Math.ceil(MAX_TICKS / 4)); this.length = 0; }
  push(direction) {
    if (this.length >= MAX_TICKS || ![-1, 0, 1].includes(direction)) throw new Error("Invalid input tape");
    const code = direction < 0 ? 1 : direction > 0 ? 2 : 0;
    this.bytes[this.length >> 2] |= code << ((this.length & 3) * 2);
    this.length++;
  }
  packed() { return this.bytes.slice(0, Math.ceil(this.length / 4)); }
}
export function replayInferno(seed, ticks, bytes) {
  if (!Number.isInteger(ticks) || ticks < 1 || ticks > MAX_TICKS ||
      !(bytes instanceof Uint8Array) || bytes.length !== Math.ceil(ticks / 4)) return null;
  const used = ticks % 4;
  if (used && bytes.at(-1) >> (used * 2)) return null;
  const game = preparedGame(seed);
  for (let t = 0; t < ticks; t++) {
    const code = (bytes[t >> 2] >> ((t & 3) * 2)) & 3;
    if (code === 3 || game.over) return null;
    game.step(code === 1 ? -1 : code === 2 ? 1 : 0);
    game.drain();
  }
  return game.over ? { ticks: game.ticks, kicks: game.kicks, bestCombo: game.bestCombo } : null;
}
