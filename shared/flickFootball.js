// Shared, deterministic tabletop simulation. The server is the only authority
// for completed matches; clients use this same solver for shot animation.
export const FLICK_WIDTH = 320, FLICK_HEIGHT = 500, DISC_RADIUS = 19, BALL_RADIUS = 8;
export const FLICK_RANKING_ENABLED = false; // Enable only after explicit playtest approval.
export const FLICK_RULES_VERSION = 2;
export const TARGET_GOALS = 3, SHOT_MS = 15_000, MAX_TURNS = 60;
const GOAL_HALF = 53, MAX_SPEED = 430, STEP = 1 / 120, MAX_STEPS = 720;
const round = n => Math.round(n * 1000) / 1000;
const layouts = {
  balanced: [[160, 320], [81, 387], [239, 431]],
  defensive: [[160, 355], [94, 440], [226, 440]],
  attacking: [[160, 301], [82, 346], [238, 346]],
};
export function kickoff(formations = ["balanced", "balanced"]) {
  const pieces = [];
  for (const team of [0, 1]) (layouts[formations[team]] || layouts.balanced).forEach(([x, y], i) => {
    pieces.push({ id: team * 3 + i, team, number: [9, 7, 4][i], x: team ? FLICK_WIDTH - x : x, y: team ? FLICK_HEIGHT - y : y });
  });
  return { pieces, ball: { x: FLICK_WIDTH / 2, y: FLICK_HEIGHT / 2 } };
}
export function newFlickMatch(formations = ["balanced", "balanced"]) {
  return { ...kickoff(formations), formations, scores: [0, 0], turn: 0, turns: 0, winner: null, golden: false, lastGoal: null };
}
export function validShot(shot, state) {
  return Number.isInteger(shot?.disc) && state?.pieces?.some(p => p.id === shot.disc && p.team === state.turn) &&
    Number.isFinite(shot.x) && Number.isFinite(shot.y) && Math.hypot(shot.x, shot.y) >= .035 && Math.hypot(shot.x, shot.y) <= 1.000001;
}
function collide(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), limit = a.r + b.r;
  if (d >= limit) return;
  const nx = d > 1e-8 ? dx / d : 1, ny = d > 1e-8 ? dy / d : 0;
  const ia = 1 / a.mass, ib = 1 / b.mass, sum = ia + ib, penetration = limit - d + .01;
  a.x -= nx * penetration * ia / sum; a.y -= ny * penetration * ia / sum;
  b.x += nx * penetration * ib / sum; b.y += ny * penetration * ib / sum;
  const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (rel >= 0) return;
  const j = -1.83 * rel / sum;
  a.vx -= j * nx * ia; a.vy -= j * ny * ia; b.vx += j * nx * ib; b.vy += j * ny * ib;
  return j > .1;
}
function wall(body) {
  if (body.x < body.r) { body.x = body.r; body.vx = Math.abs(body.vx) * .83; }
  if (body.x > FLICK_WIDTH - body.r) { body.x = FLICK_WIDTH - body.r; body.vx = -Math.abs(body.vx) * .83; }
  if (body.y < body.r) { body.y = body.r; body.vy = Math.abs(body.vy) * .83; }
  if (body.y > FLICK_HEIGHT - body.r) { body.y = FLICK_HEIGHT - body.r; body.vy = -Math.abs(body.vy) * .83; }
}
export function simulateFlick(state, shot, capture = false) {
  if (!validShot(shot, state)) throw new Error("Invalid flick");
  const bodies = state.pieces.map(p => ({ ...p, r: DISC_RADIUS, mass: 3, vx: 0, vy: 0 }));
  const ball = { ...state.ball, r: BALL_RADIUS, mass: 1, vx: 0, vy: 0 };
  bodies.push(ball);
  const p = bodies.find(b => b.id === shot.disc);
  p.vx = shot.x * MAX_SPEED; p.vy = shot.y * MAX_SPEED;
  let goal = null, steps = 0, kicked = false, intercepted = false, passTo = null;
  const frames = [];
  const snapshot = () => ({ pieces: bodies.slice(0, 6).map(b => ({ id: b.id, team: b.team, number: b.number, x: round(b.x), y: round(b.y) })), ball: { x: round(ball.x), y: round(ball.y) } });
  for (; steps < MAX_STEPS; steps++) {
    for (const b of bodies) { b.x += b.vx * STEP; b.y += b.vy * STEP; }
    // A goal only counts when the *whole* ball crosses the mouth. Outside
    // the mouth it meets the rim, including rounded posts at both corners.
    const mouth = Math.abs(ball.x - FLICK_WIDTH / 2) <= GOAL_HALF - BALL_RADIUS;
    if (mouth && ball.y <= -BALL_RADIUS) { goal = 0; break; }
    if (mouth && ball.y >= FLICK_HEIGHT + BALL_RADIUS) { goal = 1; break; }
    for (const b of bodies) {
      if (b === ball && mouth && (b.y < b.r || b.y > FLICK_HEIGHT - b.r)) {
        if (b.x < b.r || b.x > FLICK_WIDTH - b.r) wall(b);
      } else wall(b);
    }
    for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) {
      const a = bodies[i], b = bodies[j], hit = collide(a, b);
      if (!hit || (a !== ball && b !== ball)) continue;
      const disc = a === ball ? b : a;
      if (disc.team !== state.turn) { intercepted = true; passTo = null; }
      else if (disc.id === shot.disc) kicked = true;
      else if (kicked && !intercepted) passTo = disc.id;
    }
    for (const b of bodies) {
      const v = Math.hypot(b.vx, b.vy), next = Math.max(0, v - (b === ball ? 108 : 150) * STEP);
      const factor = v > 0 ? next / v : 0;
      b.vx *= factor; b.vy *= factor;
    }
    if (capture && steps % 4 === 0) frames.push(snapshot());
    if (bodies.every(b => Math.hypot(b.vx, b.vy) < .08)) break;
  }
  if (goal == null) for (const b of bodies) wall(b);
  const end = snapshot();
  if (capture) frames.push(end);
  return { ...end, goal, passTo: goal === null && !intercepted ? passTo : null, frames, duration: Math.min(6000, Math.round((steps + 1) * STEP * 1000)) };
}
export function advanceFlick(state, shot) {
  if (state.winner !== null) throw new Error("Match finished");
  const result = shot ? simulateFlick(state, shot) : { pieces: state.pieces, ball: state.ball, goal: null, passTo: null, duration: 0 };
  const scores = [...state.scores]; if (result.goal !== null) scores[result.goal]++;
  const turns = state.turns + 1;
  const winner = result.goal !== null && (scores[result.goal] >= TARGET_GOALS || state.golden) ? result.goal :
    turns >= MAX_TURNS && scores[0] !== scores[1] ? (scores[0] > scores[1] ? 0 : 1) : null;
  const golden = state.golden || turns >= MAX_TURNS && scores[0] === scores[1];
  return { state: { ...(result.goal !== null && winner === null ? kickoff(state.formations) : { pieces: result.pieces, ball: result.ball }),
    formations: state.formations, scores, turns, winner, golden, lastGoal: result.goal,
    turn: result.goal === null ? (result.passTo !== null ? state.turn : 1 - state.turn) : 1 - result.goal }, duration: result.duration,
    event: { before: { pieces: state.pieces, ball: state.ball, turn: state.turn }, shot, goal: result.goal, passTo: result.passTo } };
}
export function cpuFlick(state) {
  // Evaluate plausible strikes toward the ball and goal, including angled
  // strikes; choose using the same physics and deterministic scoring.
  let best = null, bestValue = -Infinity;
  for (const p of state.pieces.filter(piece => piece.team === state.turn)) {
    const dx = state.ball.x - p.x, dy = state.ball.y - p.y, angle = Math.atan2(dy, dx);
    for (const offset of [-.3, -.12, 0, .12, .3]) {
      for (const power of [.52, .83, 1]) {
        const shot = { disc: p.id, x: Math.cos(angle + offset) * power, y: Math.sin(angle + offset) * power };
        const out = simulateFlick(state, shot);
        const attack = state.turn === 1 ? out.ball.y - state.ball.y : state.ball.y - out.ball.y;
        const value = out.goal === state.turn ? 1e5 : out.goal === 1 - state.turn ? -1e5 : attack + (out.passTo !== null ? 35 : 0) - .12 * Math.abs(out.ball.x - 160) - .025 * Math.hypot(out.ball.x-p.x, out.ball.y-p.y);
        if (value > bestValue) { bestValue = value; best = shot; }
      }
    }
  }
  return best;
}
