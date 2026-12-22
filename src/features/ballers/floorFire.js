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

// Trace the near side of the same projected rings as BallersArena, once per resize.
function ringColumns(arc, radius, width) {
  const columns = new Float32Array(width);
  const points = arc(radius, Math.PI / 2, 1.5 * Math.PI);
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (!a || !b) continue;
    for (let x = Math.max(0, Math.ceil(b.x)); x < Math.min(a.x, width); x++) {
      columns[x] = a.y + (b.y - a.y) * (a.x - x) / (a.x - b.x);
    }
  }
  return columns;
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
    update(width, height, colors, arc) {
      // Limit work to the floor band. Leave the toolbar free of flame.
      const top = Math.floor(height * .63);
      canvas.style.top = top + "px";
      canvas.width = width;
      canvas.height = Math.max(1, height - 56 - top);
      const image = ctx.createImageData(width, canvas.height);
      const pixels = new Uint32Array(image.data.buffer);
      const palette = firePalette(colors);
      const rings = [.17, .29].map(radius => ringColumns(arc, radius, width));
      noise ??= turbulence();
      draw = time => {
        pixels.fill(0);
        rings.forEach((line, index) => {
          const size = Math.min(68, height * (index ? .077 : .06));
          for (let x = 0; x < width; x++) {
            const base = line[x] - top;
            if (base <= 0) continue;
            const u = x * 1.4 + index * 73;
            const fuel = .54 + noise(u * .75, time * 28 + index * 97) * .48;
            const edge = Math.min(1, (canvas.height - base + 9) / 20);
            if (edge <= 0) continue;
            const start = Math.max(0, Math.floor(base - size));
            const end = Math.min(canvas.height, base + size * .35);
            for (let y = start; y < end; y++) {
              const distance = base - y;
              const reflection = distance < 0;
              const rise = reflection ? -distance * 3 : distance;
              const v = rise / size;
              const flow = rise - time * 56;
              const bend = noise(u, flow) * (8 + 28 * v);
              const swirl = noise(u + bend, flow * .82 + 83) + .38 * noise(u * 3 + bend, flow * 2);
              const heat = fuel + swirl * .68 - v * 1.32;
              const light = Math.max(0, heat) * .71 + .23 * (1 - v) + .52 / (1 + rise);
              const intensity = Math.min(1, light) * edge * (reflection ? .57 : 1);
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
