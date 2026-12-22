// Build one tile of smooth noise. Sample it at different scales and speeds so
// the tongues curl as they rise without generating random pixels each frame.
function turbulence() {
  const field = new Float32Array(256 * 256);
  const smooth = t => t * t * (3 - 2 * t);
  for (const size of [32, 16, 8, 4, 2]) {
    const count = 256 / size;
    const grid = Float32Array.from({ length: count * count }, (_, i) =>
      Math.sin(i * 174.17 + size * 23.51 + Math.sin(i * 71.31) * 28));
    const at = (x, y) => grid[(y % count) * count + x % count];
    for (let y = 0; y < 256; y++) {
      const j = Math.floor(y / size);
      const v = smooth(y / size - j);
      for (let x = 0; x < 256; x++) {
        const i = Math.floor(x / size);
        const u = smooth(x / size - i);
        const top = at(i, j) * (1 - u) + at(i + 1, j) * u;
        const bottom = at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u;
        field[y * 256 + x] += (top * (1 - v) + bottom * v) * size / 48;
      }
    }
  }
  return (x, y) => field[((y & 255) << 8) | (x & 255)];
}

// Stagger the patches across the usable floor between the cards and toolbar.
// Each tuple gives the horizontal center, depth toward the viewer and relative size.
const patches = [
  [.13, .09, .74], [.71, .14, .95], [.92, .26, .63],
  [.38, .31, 1.08], [.57, .44, .58], [.06, .52, .88],
  [.82, .64, 1], [.26, .75, .67], [.49, .85, 1.07], [.96, .92, .62],
];

function floorPatches(width, depth, noise) {
  const scale = Math.min(36, width * .09, depth * .24);
  return patches.map(([center, near, weight], index) => {
    const size = scale * weight * (.76 + near * .38);
    const radius = size * (1.05 + .22 * (index % 3));
    const left = Math.max(0, Math.floor(center * width - radius));
    const right = Math.min(width, Math.ceil(center * width + radius));
    const columns = [];
    for (let x = left; x < right; x++) {
      const offset = (x - center * width) / radius;
      const u = x * 2.2 + index * 73;
      // An uneven footprint and tapered ends keep the bases from forming lines.
      const base = depth * near + size * (.086 * noise(u, index * 51) + .06 * offset);
      const edge = Math.max(0, 1 - offset * offset);
      columns.push({ x, u, base, edge });
    }
    return { size, columns };
  });
}

function firePalette(colors) {
  const ramp = document.createElement("canvas");
  ramp.width = 256;
  ramp.height = 1;
  const ctx = ramp.getContext("2d");
  const gradient = ctx.createLinearGradient(0, 0, 256, 0);
  gradient.addColorStop(0, colors.glow);
  gradient.addColorStop(.4, colors.glow);
  gradient.addColorStop(.72, colors.signal);
  gradient.addColorStop(1, colors.ink);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 256, 1);
  const pixels = ctx.getImageData(0, 0, 256, 1);
  for (let i = 0; i < 256; i++) pixels.data[4 * i + 3] = Math.min(255, i * i / 140);
  return new Uint32Array(pixels.data.buffer);
}

export function createFloorFire(canvas) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let visible = false;
  let frame = 0;
  let last = 0;
  let draw;
  let noise;

  function animate(now) {
    if (now - last >= 1000 / 30 - 1) {
      draw(now / 1000);
      last = now;
    }
    frame = requestAnimationFrame(animate);
  }
  function sync() {
    cancelAnimationFrame(frame);
    if (!draw) return;
    if (reduced.matches) draw(0);
    else if (visible && !document.hidden) frame = requestAnimationFrame(animate);
  }
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  });
  observer.observe(canvas);
  reduced.addEventListener("change", sync);
  document.addEventListener("visibilitychange", sync);

  return {
    update(width, height, colors) {
      // Limit work to the floor band. Leave the toolbar free of flame.
      const top = Math.floor(height * .71);
      canvas.style.top = top + "px";
      canvas.width = width;
      canvas.height = Math.max(1, height - 56 - top);
      const image = ctx.createImageData(width, canvas.height);
      const pixels = new Uint32Array(image.data.buffer);
      const palette = firePalette(colors);
      noise ??= turbulence();
      const flames = floorPatches(width, canvas.height, noise);
      draw = time => {
        pixels.fill(0);
        flames.forEach(({ size, columns }, index) => {
          for (const { x, u, base, edge } of columns) {
            const fuel = .73 + noise(u * .75, time * 28 + index * 97) * .44;
            const start = Math.max(0, Math.floor(base - size));
            const end = Math.min(canvas.height, base + size * .35);
            for (let y = start; y < end; y++) {
              const distance = base - y;
              const reflection = distance < 0;
              const rise = reflection ? -distance * 3 : distance;
              const v = rise / size;
              const flow = rise * 1.35 - time * 48;
              const bend = noise(u, flow) * (7 + 22 * v);
              const swirl = noise(u + bend, flow * .82 + 83) + .38 * noise(u * 3 + bend, flow * 2);
              const heat = fuel + swirl * .68 - v * 1.32;
              const light = Math.max(0, heat) * .78 + .19 * (1 - v) + .34 / (1 + rise * .45);
              const intensity = Math.min(1, light) * edge * (reflection ? .66 : 1);
              pixels[y * width + x] = palette[Math.floor(intensity * 255)];
            }
          }
        });
        ctx.putImageData(image, 0, 0);
      };
      if (!reduced.matches) draw(0);
      sync();
    },
    dispose() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      reduced.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
    },
  };
}
