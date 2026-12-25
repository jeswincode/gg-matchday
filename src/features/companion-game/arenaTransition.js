// Capture the real signed-in dock, not a redrawn navigation or different menu.
export function captureGameEntry(token) {
  const dock = token?.closest(".bl-phone-dock-layer")?.querySelector(".bl-phone-dock[data-signed-in]") ||
    [...document.querySelectorAll(".bl-phone-dock[data-signed-in]")].find(node => {
      const rect = node.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0 && getComputedStyle(node).visibility !== "hidden";
    });
  const buttons = dock ? [...dock.querySelectorAll(":scope > button")] : [];
  if (buttons.length !== 5 || buttons.some(button => !button.getBoundingClientRect().width)) return null;
  const tiles = buttons.map(button => {
    const rect = button.getBoundingClientRect();
    const css = getComputedStyle(button);
    const clone = button.cloneNode(true);
    clone.removeAttribute("id");
    clone.removeAttribute("aria-current");
    clone.removeAttribute("aria-haspopup");
    clone.querySelectorAll("[id]").forEach(node => node.removeAttribute("id"));
    clone.tabIndex = -1;
    clone.setAttribute("aria-hidden", "true");
    return { node: button, clone, x: rect.left, y: rect.top, width: rect.width, height: rect.height,
      background: css.backgroundColor, color: css.color, radius: css.borderRadius,
      font: css.font, shadow: css.boxShadow, padding: css.padding };
  });
  const actor = token?.getBoundingClientRect();
  const sprite = token?.querySelector(".gg-footballer")?.getBoundingClientRect();
  const width = sprite?.width && sprite.height ? Math.min(sprite.width, sprite.height * 54 / 64) : 49;
  const from = actor?.width ? { x: actor.x + actor.width / 2, y: actor.bottom, width,
    docked: token.closest(".gg-companion-stage")?.hasAttribute("data-dock-attached") } : null;
  const contact = dockContact(tiles, from?.x ?? tiles[2].x + tiles[2].width / 2);
  return { dock, tiles, actor: from, contact };
}

// Identify the exact tile under the actor, then retain the same local foot
// position while that tile vibrates/rotates/lifts. Clamp to its solid surface.
export function dockContact(tiles, x) {
  let index = 0, best = Infinity;
  for (const [i, tile] of tiles.entries()) {
    const distance = Math.max(tile.x - x, x - (tile.x + tile.width), 0);
    if (distance < best) { index = i; best = distance; }
  }
  const tile = tiles[index];
  const inset = Math.min(10, tile.width / 4);
  const fraction = Math.max(inset / tile.width, Math.min(1 - inset / tile.width, (x - tile.x) / tile.width));
  return { index, fraction, key: tile.node?.dataset.primaryTab || tile.node?.dataset.companionSurface || tile.node?.id };
}

// The CSS transform origin is fixed to the tile center. Transform its
// top-edge contact point, not its rotated bounding box.
export function transformDockPoint(tile, fraction, matrix = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }) {
  const localX = tile.width * (fraction - .5), localY = -tile.height / 2;
  return { x: tile.x + tile.width / 2 + matrix.a * localX + matrix.c * localY + matrix.e,
    y: tile.y + tile.height / 2 + matrix.b * localX + matrix.d * localY + matrix.f };
}

export function dockPoint(entry, contact) {
  const tile = entry.tiles[contact.index];
  const transform = getComputedStyle(tile.clone).transform;
  return transformDockPoint(tile, contact.fraction, transform === "none" ? undefined : new DOMMatrixReadOnly(transform));
}

export const DOCK_LIFT_DURATION = 1090; // animation duration + last stagger

export function arenaGeometry(entry, viewportHeight = window.innerHeight) {
  const left = entry.tiles[0].x;
  const last = entry.tiles.at(-1);
  const width = last.x + last.width - left;
  const baseTop = Math.min(...entry.tiles.map(tile => tile.y));
  const lift = Math.min(32, Math.max(16, viewportHeight * .035));
  const floor = baseTop - lift;
  const top = Math.max(48, (window.visualViewport?.offsetTop || 0) + 45);
  return { left, width, top, floor, lift, height: Math.max(160, floor - top) };
}

export function installDockTiles(entry, layer) {
  const oldVisibility = entry.dock.style.visibility;
  const oldInert = entry.dock.inert;
  entry.dock.style.visibility = "hidden";
  entry.dock.inert = true;
  for (const [index, tile] of entry.tiles.entries()) {
    const node = tile.clone;
    node.getAnimations().forEach(animation => animation.cancel());
    node.style.transform = "";
    node.classList.add("gg-inferno-tile");
    Object.assign(node.style, {
      position: "absolute", left: tile.x + "px", top: tile.y + "px",
      width: tile.width + "px", height: tile.height + "px", minWidth: "0", minHeight: "0",
      maxWidth: "none", maxHeight: "none", margin: "0", padding: tile.padding,
      backgroundColor: tile.background, color: tile.color, borderRadius: tile.radius, transformOrigin: "center center",
      font: tile.font, boxShadow: tile.shadow, pointerEvents: "none",
    });
    node.style.setProperty("--inferno-tile-index", index);
    layer.append(node);
  }
  return () => {
    entry.dock.style.visibility = oldVisibility;
    entry.dock.inert = oldInert;
    for (const tile of entry.tiles) {
      tile.clone.getAnimations().forEach(animation => animation.cancel());
      tile.clone.remove();
    }
  };
}

export function animateDock(entry, geometry, entering, reduced = false) {
  for (const [index, tile] of entry.tiles.entries()) {
    const start = getComputedStyle(tile.clone).transform;
    for (const animation of tile.clone.getAnimations()) animation.cancel();
    const end = -geometry.lift;
    if (reduced || !tile.clone.animate) {
      tile.clone.style.transform = entering ? `translateY(${end}px)` : "";
      continue;
    }
    const open = [
      { transform: "translate(0px,0px) rotate(0deg)", offset: 0 },
      { transform: "translate(-2px,1px) rotate(-1.4deg)", offset: .12 },
      { transform: "translate(2px,-2px) rotate(1.3deg)", offset: .23 },
      { transform: "translate(-2px,0px) rotate(-.9deg)", offset: .34 },
      { transform: `translate(1px,${end - 11}px) rotate(.6deg)`, offset: .65 },
      { transform: `translate(0px,${end}px) rotate(0deg)`, offset: 1 },
    ];
    const close = [{ transform: start === "none" ? "translateY(0px)" : start }, { transform: "translateY(0px)" }];
    const animation = tile.clone.animate(entering ? open : close, {
      duration: entering ? 950 : 650, delay: entering ? index * 35 : (4 - index) * 18,
      easing: "cubic-bezier(.16,.8,.28,1)", fill: "both",
    });
    animation.onfinish = () => {
      tile.clone.style.transform = entering ? `translateY(${end}px)` : "";
      animation.cancel();
    };
  }
}

export function isGoldArena() {
  const root = document.documentElement;
  return root.dataset.accent === "gold" || root.dataset.theme === "golden";
}

export function createWall(canvas, gold) {
  const ctx = canvas.getContext("2d");
  const bitmap = new Image();
  bitmap.src = gold ? "/companion-game/arena-gold.webp" : "/companion-game/arena-night.webp";
  const off = document.createElement("canvas");
  let width = 0, height = 0, painted = false, unavailable = false;
  bitmap.onerror = () => { unavailable = true; };
  function size(w, h) {
    width = Math.max(1, Math.round(w)); height = Math.max(1, Math.round(h));
    canvas.width = off.width = width;
    canvas.height = off.height = height;
    painted = false;
  }
  function draw(progress) {
    const p = Math.max(0, Math.min(1, progress));
    ctx.clearRect(0, 0, width, height);
    if (!bitmap.complete || !bitmap.naturalWidth) {
      ctx.fillStyle = gold ? "rgba(15,10,5," + p + ")" : "rgba(12,10,18," + p + ")";
      ctx.fillRect(0, 0, width, height);
      return;
    }
    if (!painted) {
      off.getContext("2d").drawImage(bitmap, 0, 0, width, height);
      painted = true;
    }
    if (p >= 1) { ctx.drawImage(off, 0, 0); return; }
    // Each masonry brick rises a few pixels and settles into its final place.
    // The same finished image is used at p=1, including behind the HUD.
    const columns = 5, rows = 21;
    const tileWidth = width / columns, tileHeight = height / rows;
    for (let row = rows - 1; row >= 0; row--) {
      for (let col = 0; col < columns; col++) {
        const start = (rows - 1 - row) / rows * .63 + (col % 2) * .055 + col * .012;
        let q = Math.max(0, Math.min(1, (p - start) / .25));
        q = q * q * (3 - 2 * q);
        if (!q) continue;
        const x = col * tileWidth, y = row * tileHeight;
        ctx.globalAlpha = q;
        ctx.drawImage(off, x, y, Math.min(tileWidth + .5, width - x), Math.min(tileHeight + .5, height - y),
          x, y + (1 - q) * 11, Math.min(tileWidth + .5, width - x), Math.min(tileHeight + .5, height - y));
      }
    }
    ctx.globalAlpha = 1;
  }
  return { size, draw, ready: () => unavailable || bitmap.complete && Boolean(bitmap.naturalWidth) };
}
