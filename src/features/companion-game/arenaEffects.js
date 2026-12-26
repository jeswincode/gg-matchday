import { ALL_STARS_BALL_SMALL, allStarsBallFilter, isGoldBallTheme } from "../companion/allStarsBall.js";
import { WORLD_WIDTH as W, WORLD_HEIGHT as H, FLOOR, BALL_RADIUS } from "../../../shared/companionGame.js";

const circle = Math.PI * 2;
export const bonusLabels = {
  multiball: ["3× MULTIBALL", "#c5f86a"], shield: ["SHIELD", "#77ddff"],
  slow: ["SLOW MOTION ACTIVE", "#9ebcff"], soft: ["SOFT TOUCH", "#c7a0ff"],
  trap: ["FLAME TRAP", "#ff8356"], hurt: ["−1 HEART", "#ff8356"],
  "shield-hit": ["SHIELD ABSORBED", "#77ddff"], serve: ["BACK IN PLAY", "#d09fff"],
};

function glow(ctx, x, y, radius, rgb, opacity) {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, "rgba(" + rgb + "," + opacity + ")");
  gradient.addColorStop(1, "rgba(" + rgb + ",0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}
function polygon(ctx, points, fill, stroke, width = 1) {
  ctx.beginPath();
  points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); }
}
function rune(ctx, r, time) {
  const type = r.type;
  const color = bonusLabels[type]?.[1] || "#ff8356";
  const rgb = { trap: "255,100,55", multiball: "197,248,106", shield: "119,221,255", slow: "158,188,255", soft: "199,160,255" }[type];
  const { x, y } = r;
  const radius = 21;
  glow(ctx, x, y, 38, rgb, .22);
  ctx.strokeStyle = color; ctx.lineWidth = 1.8;
  for (let i = 0; i < 6; i++) {
    let a = time * .78 + i * circle / 6;
    ctx.beginPath(); ctx.arc(x, y, radius, a, a + .55); ctx.stroke();
  }
  if (type === "shield") {
    polygon(ctx, [[x, y - 14], [x + 12, y - 8], [x + 10, y + 8], [x, y + 15], [x - 10, y + 8], [x - 12, y - 8]], "#16324588", color, 1.8);
  } else if (type === "slow") {
    ctx.strokeRect(x - 8, y - 12, 16, 24);
    polygon(ctx, [[x - 6, y - 9], [x + 6, y - 9], [x, y - 1]], color);
    polygon(ctx, [[x, y + 2], [x - 6, y + 9], [x + 6, y + 9]], color);
  } else if (type === "soft") {
    ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(x, y, 10, 0, Math.PI); ctx.stroke();
  } else {
    polygon(ctx, [[x, y - 14], [x + 14, y], [x, y + 14], [x - 14, y]], null, color, 1.7);
    ctx.fillStyle = color; ctx.font = "bold 14px system-ui"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(type === "trap" ? "!" : "3×", x, y + 1);
  }
}
// The falling hazard is pure flame: a bright, tapered base at the collision
// point and several curling tongues trailing opposite its direction of travel.
function fireball(ctx, f, time, reduced) {
  const { x, y, kind, vx, vy } = f;
  const danger = "#ff8356";
  if (f.warn > 0) {
    ctx.save();
    ctx.strokeStyle = danger;
    ctx.lineWidth = 1;
    ctx.globalAlpha = .3 + .3 * Math.sin(time * 8) ** 2;
    ctx.setLineDash([4, 6]);
    ctx.beginPath(); ctx.moveTo(x, y + 10); ctx.lineTo(f.endX, FLOOR - 5); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = danger; ctx.fillRect(f.endX - 19, FLOOR - 5, 38, 3); ctx.restore();
    rune(ctx, { x, y, type: "trap" }, time);
    return;
  }
  const radius = kind === "twin" ? 12 : kind === "comet" ? 13 : 15;
  const flicker = reduced ? 0 : time * 16 + f.id * 2.1;
  const sway = Math.sin(flicker) * .25, ripple = Math.cos(flicker * .77) * .21;
  glow(ctx, x, y, 40, "255,90,25", .26);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-Math.atan2(vx, vy));
  ctx.scale(radius, radius);
  // Flame silhouette, not a rocky or spherical core. Only the hot base
  // surrounds the game hazard's position; the long wisps are decorative.
  const outer = ctx.createLinearGradient(0, -3.5, 0, 1);
  outer.addColorStop(0, "#ff3b1400"); outer.addColorStop(.24, "#ee431f");
  outer.addColorStop(.68, "#ff7132"); outer.addColorStop(1, "#ffae52");
  ctx.fillStyle = outer;
  ctx.beginPath();
  ctx.moveTo(-.08, .98);
  ctx.bezierCurveTo(-.9, .91, -1.12, .22, -.89, -.55);
  ctx.bezierCurveTo(-.7, -1.14, -1.18 + ripple, -1.65, -.91 + sway, -2.34);
  ctx.bezierCurveTo(-.69, -1.67, -.23, -1.47, -.32, -.93);
  ctx.bezierCurveTo(.02, -1.55, -.55 + sway, -2.67, .26 + sway, -3.46);
  ctx.bezierCurveTo(.04 + sway, -2.36, .93, -1.91, .55, -1.18);
  ctx.bezierCurveTo(.87, -1.38, .95 + ripple, -1.91, .78 + ripple, -2.25);
  ctx.bezierCurveTo(1.48, -1.14, 1.08, -.78, 1.03, -.18);
  ctx.bezierCurveTo(1.16, .55, .54, .95, -.08, .98);
  ctx.fill();

  const inner = ctx.createLinearGradient(0, -2.25, 0, 1);
  inner.addColorStop(0, "#ff8d3700"); inner.addColorStop(.36, "#ffab3c");
  inner.addColorStop(.78, "#ffcf72"); inner.addColorStop(1, "#fff0ad");
  ctx.fillStyle = inner;
  ctx.beginPath();
  ctx.moveTo(-.05, .83);
  ctx.bezierCurveTo(-.74, .78, -.73, .12, -.48, -.29);
  ctx.bezierCurveTo(-.08, -.76, -.68 + ripple, -1.25, -.4 + ripple, -1.78);
  ctx.bezierCurveTo(-.2, -1.12, .24, -.85, .11, -.4);
  ctx.bezierCurveTo(.57, -.82, .08 + sway, -1.55, .4 + sway, -2.13);
  ctx.bezierCurveTo(.29, -1.41, .84, -.94, .62, -.22);
  ctx.bezierCurveTo(.93, .46, .4, .86, -.05, .83);
  ctx.fill();
  ctx.fillStyle = "#fff9dd";
  ctx.beginPath();
  ctx.moveTo(.02, .68);
  ctx.bezierCurveTo(-.39, .6, -.4, .1, -.12, -.24);
  ctx.bezierCurveTo(.08, -.5, .04 + ripple, -.8, .15 + ripple, -1.1);
  ctx.bezierCurveTo(.17, -.62, .54, -.03, .37, .34);
  ctx.bezierCurveTo(.28, .58, .16, .67, .02, .68);
  ctx.fill();
  if (!reduced) {
    for (let i = 0; i < 4; i++) {
      const q = (time * (1.9 + i * .21) + i * .27 + f.id * .13) % 1;
      ctx.globalAlpha = (1 - q) * .8;
      ctx.fillStyle = i % 2 ? "#ffcf72" : "#ff7132";
      const sparkX = Math.sin(i * 4.1 + q * 3) * (.7 + q * .6);
      ctx.fillRect(sparkX, -1.25 - q * 2.8, .09, .13 + (1 - q) * .13);
    }
  }
  ctx.restore();
}
export function createArenaEffects(canvas, gold, reduced) {
  const ctx = canvas.getContext("2d");
  const football = new Image();
  const renderedFootball = document.createElement("canvas");
  renderedFootball.width = renderedFootball.height = 96;
  let footballReady = false;
  let ballGold = isGoldBallTheme();
  function paintFootball() {
    if (!football.complete || !football.naturalWidth) return;
    const imageContext = renderedFootball.getContext("2d");
    imageContext.clearRect(0, 0, 96, 96);
    imageContext.filter = allStarsBallFilter(ballGold);
    imageContext.drawImage(football, 0, 0, 96, 96);
    footballReady = true;
  }
  football.onload = paintFootball;
  football.src = ALL_STARS_BALL_SMALL;
  let particles = [];
  let width = 1, height = 1;
  const accent = gold ? "#e4ba78" : "#d09fff";
  const rgb = gold ? "183,123,62" : "155,76,246";
  function resize(w, h) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    width = Math.max(1, Math.round(w * dpr)); height = Math.max(1, Math.round(h * dpr));
    canvas.width = width; canvas.height = height;
  }
  function events(items) {
    for (const e of items) {
      if (!["kick", "serve", "trap", "multiball", "shield", "slow", "soft", "hurt", "shield-hit"].includes(e.type)) continue;
      const color = bonusLabels[e.type]?.[1] || accent;
      for (let i = 0; i < (reduced ? 4 : 13); i++) {
        const a = Math.random() * circle, v = 28 + Math.random() * 115;
        particles.push({ x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
          r: 1 + Math.random() * 2, life: .2 + Math.random() * .32, color });
      }
    }
    if (particles.length > 160) particles = particles.slice(-160);
  }
  function draw(game, time, elapsed, playing) {
    ctx.setTransform(width / W, 0, 0, height / H, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (!game) return;
    const nextGold = isGoldBallTheme();
    if (nextGold !== ballGold) { ballGold = nextGold; paintFootball(); }
    if (playing) {
      for (const b of game.balls) {
        if (b.vy < 0) continue;
        const p = game.landing(b);
        if (!p || p.eta > 1.1) continue;
        ctx.strokeStyle = accent; ctx.globalAlpha = .26 + .3 * (1 - Math.min(1, p.eta)); ctx.lineWidth = 1.3;
        ctx.beginPath(); ctx.ellipse(p.x, FLOOR - 2, 13, 3, 0, 0, circle); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    for (const r of game.runes) rune(ctx, r, time);
    for (const f of game.fires) fireball(ctx, f, time, reduced);
    for (const b of game.balls) {
      glow(ctx, b.x, b.y, 30, rgb, .26);
      if (!reduced) for (let i = 4; i >= 1; i--) {
        ctx.globalAlpha = .16 / i;
        ctx.fillStyle = accent; ctx.beginPath();
        ctx.arc(b.x - b.vx * .015 * i, b.y - b.vy * .015 * i, BALL_RADIUS * (1 - i * .12), 0, circle); ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.spin);
      // Compensate for portrait aspect ratio so the football stays circular.
      ctx.scale(1, (width / W) / (height / H));
      if (footballReady) {
        ctx.drawImage(renderedFootball, -15, -15, 30, 30);
      } else {
        ctx.fillStyle = ballGold ? "#fff1d4" : "#efe8ff"; ctx.beginPath(); ctx.arc(0, 0, BALL_RADIUS, 0, circle); ctx.fill();
      }
      ctx.restore();
    }
    if (!game.shield && game.soft > 0) {
      ctx.strokeStyle = "#c7a0ffaa"; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.ellipse(game.player.x, FLOOR - 28, 36, 32, 0, 0, circle); ctx.stroke();
    }
    if (playing) particles = particles.filter(p => {
      p.life -= elapsed; p.x += p.vx * elapsed; p.y += p.vy * elapsed; p.vy += 90 * elapsed;
      return p.life > 0;
    });
    for (const p of particles) {
      ctx.globalAlpha = Math.min(1, p.life / .45); ctx.fillStyle = p.color;
      ctx.fillRect(p.x, p.y, p.r, p.r);
    }
    ctx.globalAlpha = 1;
  }
  return { resize, events, draw, reset: () => { particles = []; } };
}
