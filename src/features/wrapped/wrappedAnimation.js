export const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value));
export const lerp = (start, end, progress) => start + (end - start) * progress;
export const smooth = value => { const t = clamp(value); return t * t * (3 - 2 * t); };

export const WRAPPED_DUST = Object.freeze({ shatterAt: 80, fallAt: 460, collectAt: 1850, kickAt: 3050, flightMs: 1100, impactMs: 240 });
export const WRAPPED_SKILL_BALL_RADIUS = 8.5; // companion.css skill football: 17px diameter

// A forward-moving ball's screen radius increases with inverse depth. At
// contact the real-sized ball barely moves in screen space; the final
// approach, rather than an arbitrary scale jump, delivers the fast shot.
export function wrappedShot(start, viewport, progress) {
  const t = clamp(progress);
  const depthProgress = 1 - (1 - t) ** 2;
  const radius = start.radius / (1 - (1 - start.radius / Math.max(viewport.width * 1.38, viewport.height * .72)) * depthProgress);
  const travel = smooth(t * 1.12);
  return {
    x: lerp(start.x, viewport.width / 2, travel),
    y: lerp(start.y, viewport.height / 2, travel) - Math.sin(Math.PI * t) * viewport.height * .035,
    radius,
    angle: -Math.PI * 3.3 * depthProgress,
  };
}

// Use Pip's standing support plane, not the raised boot at the strike.
// The source asset has a thin transparent margin; its visible lower edge
// is about 92% of the 8.5px radius. Rest that edge on the support surface.
export function groundedWrappedBall(geometry, dock, viewport) {
  const radius = WRAPPED_SKILL_BALL_RADIUS;
  const floor = geometry?.y ?? dock.floor;
  return {
    x: clamp(geometry?.contactX ?? dock.x, radius, viewport.width - radius),
    y: clamp(floor - radius * .92, radius, viewport.height - radius),
    radius,
    floor,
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
export function makeWrappedDust(origin, count = Math.round(clamp(origin.width * origin.height / 15, 1040, 2100)), gold = false) {
  const random = seededRandom();
  // Stratify across the entire card, rather than sparse random confetti.
  // Slightly larger luminous chips fracture into fine dust while falling.
  const columns = Math.ceil(Math.sqrt(count * origin.width / Math.max(origin.height, 1)));
  const rows = Math.ceil(count / columns);
  const palette = gold ? ["#fff5ce", "#e9bc73", "#c5f86a", "#8d6338"] : ["#f7edff", "#d5aeff", "#9f66ed", "#69469f"];
  return Array.from({ length: count }, (_, index) => {
    const col = index % columns, row = Math.floor(index / columns);
    const x = (col + random()) / columns;
    const y = (row + random()) / rows;
    return {
      x: origin.left + x * origin.width,
      y: origin.top + y * origin.height,
      tile: index % 5,
      floorX: random(),
      cloudHeight: 3 + random() * 31,
      arrival: random(),
      gatherRadius: Math.sqrt(random()),
      delay: x * 250 + random() * 130,
      drift: (random() - .5) * 60,
      burstX: (x - .5) * 38 + (random() - .5) * 34,
      burstY: -7 - random() * 23,
      size: 1.05 + random() * 1.05,
      chip: 2.1 + random() * 2.4,
      phase: random() * 2 * Math.PI,
      color: palette[index % 13 === 0 ? 0 : index % 5 === 0 ? 1 : index % 3 === 0 ? 3 : 2],
    };
  });
}

export function wrappedDustPosition(particle, time, tiles, target) {
  const tile = tiles[particle.tile % tiles.length];
  const floorX = lerp(tile.left + 2, tile.right - 2, particle.floorX);
  // A shallow volumetric dust cloud above the dock, never a single row
  // of pixels. Stagger arrivals so early particles have already started
  // converging while later ones are still gently descending.
  const floorY = tile.top - particle.size / 2 - particle.cloudHeight;
  const arrive = WRAPPED_DUST.collectAt - 350 + particle.arrival * 740;
  const start = WRAPPED_DUST.shatterAt + particle.delay;
  const burstEnd = WRAPPED_DUST.fallAt + particle.delay;
  if (time < burstEnd) {
    const factor = smooth((time - start) / (burstEnd - start));
    return { x: particle.x + particle.burstX * factor, y: particle.y + particle.burstY * factor,
      opacity: smooth((time - start) / 85), size: lerp(particle.chip, particle.size, factor) };
  }
  if (time < arrive) {
    const fall = clamp((time - burstEnd) / (arrive - burstEnd));
    return {
      x: lerp(particle.x + particle.burstX, floorX, smooth(fall)) + Math.sin(fall * Math.PI) * particle.drift,
      y: lerp(particle.y + particle.burstY, floorY, fall ** 1.6),
      opacity: .96, size: particle.size,
    };
  }
  const collect = clamp((time - arrive) / (WRAPPED_DUST.kickAt - arrive));
  // The strands sweep towards Pip at their own speed/height and contract
  // into a three-dimensional-looking cluster around the native football.
  // No common floor y, no bounce and no flattened moving line.
  const glide = smooth(collect);
  const fuse = smooth((collect - .30) / .70);
  const swirl = particle.phase + Math.PI * .75 * fuse;
  const radius = target.radius * particle.gatherRadius * (.75 + .5 * (1 - fuse));
  return {
    x: lerp(lerp(floorX, target.x, glide), target.x + Math.cos(swirl) * radius, fuse),
    y: lerp(floorY, target.y + Math.sin(swirl) * radius, glide) - Math.sin(Math.PI * collect) * particle.cloudHeight * .12,
    opacity: .96 * (1 - smooth((collect - .78) / .22)),
    size: lerp(particle.size, particle.size * .68, fuse),
  };
}
