// Shared, deterministic tabletop simulation. The server is the only authority
// for completed matches; clients use this same solver for shot animation.
export const FLICK_WIDTH = 320, FLICK_HEIGHT = 500, DISC_RADIUS = 19, BALL_RADIUS = 8;
export const FLICK_RANKING_ENABLED = false; // Enable only after explicit playtest approval.
export const FLICK_RULES_VERSION = 3;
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
  return { ...kickoff(formations), formations, scores: [0, 0], turn: 0, activeDisc: null, turns: 0, winner: null, golden: false, lastGoal: null };
}
export function validShot(shot, state) {
  return Number.isInteger(shot?.disc) && state?.pieces?.some(p => p.id === shot.disc && p.team === state.turn) &&
    (state.activeDisc == null || shot.disc === state.activeDisc) &&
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
// A teammate traps the ball on contact. Rotate the receiving disc around the
// ball into the best open shooting stance without moving through another disc
// or outside the pitch. Keep the caught position if a defender blocks the arc.
function receivingStance(receiver, ball, pieces, team) {
  const start = Math.atan2(receiver.y - ball.y, receiver.x - ball.x);
  const radius = DISC_RADIUS + BALL_RADIUS + 2;
  const startRadius = Math.hypot(receiver.x-ball.x, receiver.y-ball.y);
  const preferred = Math.atan2(ball.y - (team ? FLICK_HEIGHT : 0), ball.x-FLICK_WIDTH/2);
  const legal = (x,y) => x >= DISC_RADIUS && x <= FLICK_WIDTH-DISC_RADIUS &&
    y >= DISC_RADIUS && y <= FLICK_HEIGHT-DISC_RADIUS &&
    pieces.every(p => p.id === receiver.id || Math.hypot(p.x-x,p.y-y) >= DISC_RADIUS*2+.05);
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  for (const offset of [0, .25, -.25, .5, -.5, .75, -.75, 1, -1, 1.5, -1.5, 2, -2, Math.PI]) {
    const delta = wrap(preferred + offset - start);
    for (const arc of [delta, delta > 0 ? delta-2*Math.PI : delta+2*Math.PI]) {
      const points = Array.from({length: 40}, (_,i) => {
        const t=(i+1)/40, angle=start+arc*t, r=startRadius+(radius-startRadius)*t;
        return {x:ball.x+Math.cos(angle)*r,y:ball.y+Math.sin(angle)*r};
      });
      if (points.every(p=>legal(p.x,p.y))) return points.filter((_,i)=>(i+1)%4===0);
    }
  }
  return [];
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
      else if (kicked && !intercepted && passTo === null) passTo = disc.id;
    }
    // The first clean receiving touch controls the ball rather than bouncing
    // it away. A same-step opposing touch still invalidates possession.
    if (passTo !== null && !intercepted) {
      if (capture) frames.push(snapshot());
      break;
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
  const received = goal === null && !intercepted ? passTo : null;
  let settleMs = 0;
  if (received !== null) {
    const receiver = bodies.find(b => b.id === received);
    const path = receivingStance(receiver, ball, bodies.slice(0, 6), state.turn);
    for (const point of path) {
      Object.assign(receiver, point);
      if (capture) frames.push(snapshot());
    }
    settleMs = path.length * (4 * STEP * 1000);
  }
  const end = snapshot();
  if (capture) frames.push(end);
  return { ...end, goal, passTo: received, frames, duration: Math.round(Math.min(6000, (steps+1)*STEP*1000)+settleMs) };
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
    formations: state.formations, scores, turns, winner, golden, lastGoal: result.goal, activeDisc: winner === null ? result.passTo : null,
    turn: result.goal === null ? (result.passTo !== null ? state.turn : 1 - state.turn) : 1 - result.goal }, duration: result.duration,
    event: { before: { pieces: state.pieces, ball: state.ball, turn: state.turn, activeDisc: state.activeDisc ?? null }, shot, goal: result.goal, passTo: result.passTo } };
}
export function cpuFlick(state) {
  // Medium CPU: plan a small set of plausible passes, cleared shots and
  // advances. It uses the same possession/physics as a human, does not look
  // ahead or optimize the final aim correction, and makes bounded aim errors.
  const own = state.pieces.filter(p => p.team === state.turn);
  const eligible = own.filter(p=>state.activeDisc == null || p.id===state.activeDisc);
  const goalY = state.turn === 1 ? FLICK_HEIGHT : 0;
  const distance = Math.abs(goalY-state.ball.y);
  let best = null, bestValue = -Infinity;
  for (const p of eligible) {
    const angle = Math.atan2(state.ball.y-p.y,state.ball.x-p.x);
    const angles = [angle-.17, angle, angle+.17];
    // Aim at the appropriate side of the ball, not only straight through it.
    for (const target of [...own.filter(t=>t.id!==p.id),{x:160,y:goalY},{x:130,y:goalY},{x:190,y:goalY}]) {
      const direction = Math.atan2(target.y-state.ball.y,target.x-state.ball.x);
      const x = state.ball.x - Math.cos(direction)*DISC_RADIUS;
      const y = state.ball.y - Math.sin(direction)*DISC_RADIUS;
      angles.push(Math.atan2(y-p.y,x-p.x));
    }
    for (const a of angles) for (const power of [.43,.65,.86]) {
      const shot={disc:p.id,x:Math.cos(a)*power,y:Math.sin(a)*power};
      const out=simulateFlick(state,shot);
      const attack=Math.abs(goalY-state.ball.y)-Math.abs(goalY-out.ball.y);
      // Retaining the ball and advancing into space is preferable to a
      // speculative shot from the back half, but take easy shots in range.
      const receiver=out.pieces.find(d=>d.id===out.passTo);
      const space=receiver?Math.min(...out.pieces.filter(d=>d.team!==state.turn).map(d=>Math.hypot(d.x-out.ball.x,d.y-out.ball.y))):0;
      const passValue=receiver ? 78+Math.min(20,space*.14)+attack*.22 : 0;
      const value=out.goal===state.turn ? (distance<145?155:88) : out.goal===1-state.turn ? -1000 :
        attack*.24 + passValue - .055*Math.abs(out.ball.x-160) - .035*Math.hypot(out.ball.x-out.pieces.find(d=>d.id===p.id).x,out.ball.y-out.pieces.find(d=>d.id===p.id).y);
      if (value>bestValue) {bestValue=value;best={shot,pass:receiver!=null};}
    }
  }
  if (!best) return null;
  // Seeded error, reproducible for retries/clients. No retry/search after
  // perturbation, so the CPU can miss and the human can counterattack.
  const phase=Math.sin((state.turns+1)*12.9898+state.ball.x*.173+state.ball.y*.319)*43758.5453;
  const noise=(phase-Math.floor(phase))*2-1;
  const a=Math.atan2(best.shot.y,best.shot.x)+noise*(best.pass ? .065 : .18);
  const power=Math.max(.20,Math.min(.9,Math.hypot(best.shot.x,best.shot.y)-noise*.07));
  return {disc:best.shot.disc,x:Math.cos(a)*power,y:Math.sin(a)*power};
}
