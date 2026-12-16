// Short segments of the same rings drawn by BallersArena. The gaps are part of the floor design.
const seams = [
  [.29, -.96, -.82], [.29, .75, .89],
  [.183, -1.91, -1.66], [.17, 1.51, 1.67],
  [.17, -2.72, -2.49], [.183, 2.15, 2.39],
  [.17, -3.13, -2.96], [.17, 2.81, 3.02],
  [.183, -2.93, -2.79], [.183, 2.61, 2.73],
  [.29, -2.82, -2.74], [.29, -3.10, -2.98], [.29, 2.86, 2.97],
  [.309, 3.04, 3.12], [.309, -3.14, -3.08],
];

export const floorFireClusters = [
  { radius: .17, angle: -2.62, duration: "4.4s", delay: "-.6s" },
  { radius: .183, angle: 2.28, duration: "5.3s", delay: "-2.4s" },
  { radius: .17, angle: 2.91, duration: "4.9s", delay: "-3.7s" },
  { radius: .29, angle: -3.045, duration: "6.1s", delay: "-1.3s" },
];

export function placeFloorFireClusters(clusters, height, arc) {
  clusters.forEach((cluster, index) => {
    const { radius, angle } = floorFireClusters[index];
    const [anchor] = arc(radius, angle, angle + .01);
    cluster.hidden = !anchor || anchor.y >= height - 64;
    if (cluster.hidden) return;
    const depth = Math.max(0, Math.min(1, (anchor.y / height - .65) / .25));
    cluster.style.left = anchor.x + "px";
    cluster.style.top = anchor.y + "px";
    cluster.style.setProperty("--bl-cluster-size", (.74 + depth * .28).toFixed(2));
  });
}

function noise(seed) {
  const value = Math.sin(seed * 18.79 + 2.31) * 43758.545;
  return value - Math.floor(value);
}

function stroke(ctx, from, to, width, alpha, color) {
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, to.y);
  ctx.stroke();
}

function pixelTip(ctx, { x, y }, size, strength, colors, seed) {
  const unit = size * (.57 + noise(seed) * .28);
  const lean = noise(seed + 2) > .5 ? 1 : -1;
  const h = (.85 + noise(seed + 7) * 1.12) * unit;
  ctx.fillStyle = colors.signal;
  ctx.globalAlpha = strength;
  ctx.fillRect(x - unit, y - h, unit * 2.8, h);
  ctx.fillRect(x + lean * unit * .45, y - h * 2.1, unit, h * 1.1);
  ctx.fillRect(x - lean * unit * 1.35, y - h * 1.37, unit * .7, h * .8);
  ctx.globalAlpha = strength * .52;
  ctx.fillStyle = colors.ink;
  ctx.fillRect(x + lean * unit * .45, y - h * 2.5, unit * .66, h * .64);
}

export function paintFloorFire(layers, outline, height, colors, arc) {
  const [embers, ...flicker] = layers.map(layer => layer.getContext("2d"));
  if (!embers || flicker.some(context => !context)) return;

  for (const ctx of [embers, ...flicker]) {
    ctx.resetTransform();
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.save();
    ctx.clip(outline);
    // Keep the front edge clear for the picker controls on short screens.
    ctx.beginPath();
    ctx.rect(0, 0, ctx.canvas.width, height - 64);
    ctx.clip();
  }

  seams.forEach(([radius, start, end], index) => {
    const seed = index * 107;
    const steps = Math.ceil((end - start) * 105);
    for (let step = 0; step < steps; step++) {
      const n = seed + step;
      const progress = step / steps;
      const concentration = Math.sin(Math.PI * progress);
      if (noise(n) > .53 + concentration * .31) continue;

      const angle = start + (end - start) * progress;
      const length = (end - start) / steps * (.45 + noise(n + 1) * 1.3);
      const jitter = (noise(n + 17) - .5) * .003;
      const [from, to] = arc(radius + jitter, angle, angle + length);
      if (!from || !to) continue;
      const depth = Math.min(1, Math.max(0, (from.y / height - .64) / .25));
      const size = .64 + depth * 1.32;
      const strength = (.15 + .32 * depth) * (.46 + concentration * .54);
      stroke(embers, from, to, size * 2.8, strength * .19, colors.signal);
      stroke(embers, from, to, size * .62, strength, colors.signal);

      // A few fragments catch more light and reflect directly below the seam.
      if (noise(n + 34) < .6 || concentration < .34) continue;
      const pulse = flicker[index % flicker.length];
      const highlight = strength * (1.05 + noise(n + 31) * .55);
      stroke(pulse, from, to, size * 1.32, highlight, colors.signal);
      const below = point => ({ x: point.x, y: point.y + size * 1.8 });
      stroke(pulse, below(from), below(to), size * 2.3, highlight * .22, colors.signal);
      if (noise(n + 9) > .47) pixelTip(pulse, from, size, highlight * 1.2, colors, n);
    }
  });

  for (const ctx of [embers, ...flicker]) ctx.restore();
}

