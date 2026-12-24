export const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value));
export const lerp = (start, end, progress) => start + (end - start) * progress;
export const smooth = value => { const t = clamp(value); return t * t * (3 - 2 * t); };

export const WRAPPED_DUST = Object.freeze({ fallAt: 420, collectAt: 1750, kickAt: 2700, flightMs: 760, impactMs: 150 });

// A forward-moving ball's screen radius increases with inverse depth. At
// contact the real-sized ball barely moves in screen space; the final
// approach, rather than an arbitrary scale jump, delivers the fast shot.
export function wrappedShot(start, viewport, progress) {
  const t = clamp(progress);
  const depthProgress = .82 * t + .18 * t * t;
  const radius = start.radius / (1 - (1 - start.radius / Math.max(viewport.width * 1.38, viewport.height * .72)) * depthProgress);
  const travel = depthProgress ** .61;
  return {
    x: lerp(start.x, viewport.width / 2, travel),
    y: lerp(start.y, viewport.height / 2, travel),
    radius,
    angle: -Math.PI * 3.3 * depthProgress,
  };
}

export function wrappedDockGeometry() {
  const nav = document.querySelector('.bl-phone-dock-layer [aria-label="Ballers mobile navigation"]');
  if (!nav) return null;
  const tiles = [...nav.querySelectorAll("button")].map(node => node.getBoundingClientRect()).filter(rect => rect.width > 0 && rect.height > 0);
  if (!tiles.length) return null;
  // Paint dust on the actual five navigation tiles, not the browser window.
  const rect = nav.getBoundingClientRect();
  return { tiles, floor: Math.min(...tiles.map(tile => tile.top)), x: rect.left + rect.width / 2 };
}

function seededRandom() {
  let value = 194021;
  return () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return value / 0x100000000;
  };
}
export function makeWrappedDust(origin, count = 220) {
  const random = seededRandom();
  return Array.from({ length: count }, (_, index) => ({
    x: origin.left + random() * origin.width,
    y: origin.top + random() * origin.height,
    tile: index % 5,
    floorX: random(),
    delay: random() * 240,
    drift: (random() - .5) * 24,
    size: .55 + random() * 1.1,
    phase: random() * 2 * Math.PI,
    color: index % 9 === 0 ? "#f6e8ff" : index % 3 === 0 ? "#bd83ff" : "#a16bff",
  }));
}

export function wrappedDustPosition(particle, time, tiles, target) {
  const tile = tiles[particle.tile % tiles.length];
  const floorX = lerp(tile.left + 2, tile.right - 2, particle.floorX);
  const floorY = tile.top - particle.size / 2;
  if (time < WRAPPED_DUST.fallAt + particle.delay) {
    const factor = clamp(time / (WRAPPED_DUST.fallAt + particle.delay));
    return { x: particle.x + Math.cos(particle.phase) * factor * 7, y: particle.y - factor * 5, opacity: smooth(factor), size: particle.size };
  }
  if (time < WRAPPED_DUST.collectAt) {
    const fall = clamp((time - WRAPPED_DUST.fallAt - particle.delay) / (WRAPPED_DUST.collectAt - WRAPPED_DUST.fallAt - particle.delay));
    return {
      x: lerp(particle.x, floorX, smooth(fall)) + Math.sin(fall * Math.PI) * particle.drift,
      y: lerp(particle.y, floorY, fall ** 1.65),
      opacity: .9, size: particle.size,
    };
  }
  const collect = clamp((time - WRAPPED_DUST.collectAt) / (WRAPPED_DUST.kickAt - WRAPPED_DUST.collectAt));
  // Dust slides along the dock. Only at the point of fusion does it lift
  // around the tiny football's circumference; no particle bounce/random orbit.
  const fuse = smooth((collect - .75) / .25);
  return {
    x: lerp(lerp(floorX, target.x, smooth(collect)), target.x + Math.cos(particle.phase) * target.radius * .75, fuse),
    y: lerp(floorY, target.y + Math.sin(particle.phase) * target.radius * .75, fuse),
    opacity: .92 * (1 - smooth((collect - .72) / .28)),
    size: particle.size,
  };
}
