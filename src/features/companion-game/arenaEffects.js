import { ALL_STARS_BALL_SMALL, ALL_STARS_BALL_FILTER } from "../companion/allStarsBall.js";
import { WORLD_WIDTH as W, WORLD_HEIGHT as H, FLOOR, BALL_RADIUS } from "../../../shared/companionGame.js";

const circle = Math.PI * 2;
export const bonusLabels = {
  multiball: ["3× MULTIBALL", "#c5f86a"], shield: ["SHIELD", "#77ddff"],
  slow: ["SLOW TIME", "#9ebcff"], soft: ["SOFT TOUCH", "#c7a0ff"],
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
function fireball(ctx, f, time) {
  const { x, y, kind, vx } = f;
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
  glow(ctx, x, y, 42, "255,90,25", .33);
  for (let i = 5; i > 0; i--) {
    const tailY = y - i * 7;
    const tailX = x - vx * i * .017 + Math.sin(time * 13 + i) * i;
    ctx.fillStyle = ["#fff0b2", "#ffb050", "#ff7337", "#c74625", "#732d20", "#381721"][i];
    ctx.globalAlpha = 1 - i * .1;
    ctx.beginPath(); ctx.arc(tailX, tailY, radius - i * 1.6, 0, circle); ctx.fill();
  }
  ctx.globalAlpha = 1;
  const g = ctx.createRadialGradient(x - 4, y - 4, 1, x, y, radius);
  if (kind === "comet") {
    g.addColorStop(0, "#fff8d1"); g.addColorStop(.45, "#ffc46e"); g.addColorStop(1, "#ea582c");
  } else {
    g.addColorStop(0, "#af5c34"); g.addColorStop(.52, "#652b20"); g.addColorStop(1, "#2a1618");
  }
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, radius, 0, circle); ctx.fill();
  ctx.strokeStyle = "#ff9b55"; ctx.lineWidth = 2; ctx.stroke();
  if (kind !== "comet") {
    ctx.strokeStyle = "#ffb268"; ctx.lineWidth = 1.7;
    ctx.beginPath(); ctx.moveTo(x - radius * .8, y - 3); ctx.lineTo(x - 4, y - 5);
    ctx.lineTo(x - 2, y + 1); ctx.lineTo(x + 4, y - 1); ctx.lineTo(x + radius * .75, y + 5);
    ctx.moveTo(x - 2, y + 1); ctx.lineTo(x - 6, y + radius * .7);
    ctx.moveTo(x + 4, y - 1); ctx.lineTo(x + 6, y - radius * .7); ctx.stroke();
  }
}
export function createArenaEffects(canvas, gold, reduced) {
  const ctx = canvas.getContext("2d");
  const football = new Image();
  const renderedFootball = document.createElement("canvas");
  renderedFootball.width = renderedFootball.height = 96;
  let footballReady = false;
  football.onload = () => {
    const imageContext = renderedFootball.getContext("2d");
    imageContext.filter = ALL_STARS_BALL_FILTER;
    imageContext.drawImage(football, 0, 0, 96, 96);
    footballReady = true;
  };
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
    for (const f of game.fires) fireball(ctx, f, time);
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
        ctx.fillStyle = "#efe8ff"; ctx.beginPath(); ctx.arc(0, 0, BALL_RADIUS, 0, circle); ctx.fill();
      }
      ctx.restore();
    }
    if (game.shield || game.soft > 0) {
      ctx.strokeStyle = game.shield ? "#77ddffaa" : "#c7a0ffaa"; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.ellipse(game.player.x, FLOOR - 28, game.soft > 0 ? 36 : 28, 32, 0, 0, circle); ctx.stroke();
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
