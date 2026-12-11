import { useEffect, useRef } from "react";
import { domeTexture, stadiumWords } from "./stadiumWords";
import { ballersThemes } from "./entryAppearance";

const desktopMotion = "(any-hover: hover) and (any-pointer: fine) and (prefers-reduced-motion: no-preference)";
const beams = [[9, 0], [23, -3], [38, -7], [62, -2], [77, -6], [91, -1]];
const unitX = Math.PI * 2 / domeTexture.width;
const unitY = 1.73 / domeTexture.height;
const dome = stadiumWords.map(word => {
  const heading = word.x * unitX - Math.PI;
  const elevation = 1.53 - word.y * unitY;
  const cos = Math.cos(elevation);
  const sin = Math.sin(elevation);
  return { ...word, heading, cos, sin };
});

function edgeOffset(ratio) {
  return Math.sign(ratio) * Math.min(1, Math.max(0, (Math.abs(ratio) - .28) / .72));
}

export default function BallersArena({ interactive = false }) {
  const arena = useRef(null);
  const world = useRef(null);
  const wall = useRef(null);
  const glass = useRef(null);

  useEffect(() => {
    const space = arena.current;
    const camera = world.current;
    const stage = space.parentElement;
    const canvas = wall.current;
    const mirror = glass.current;
    const face = canvas.getContext("2d");
    const floor = mirror.getContext("2d");
    if (!face || !floor) return;
    const motion = matchMedia(desktopMotion);
    let frame = 0;
    let pointer = null;
    let yaw = 0;
    let tilt = 0;
    let targetYaw = 0;
    let targetTilt = 0;
    const glyphs = new Map();
    let horizon = 0;
    let glassFade;
    let disposed = false;

    function rasterize(palette) {
      glyphs.clear();
      const measure = document.createElement("canvas").getContext("2d");
      const font = '800 32px "Ballers Display", "Arial Narrow", sans-serif';
      measure.font = font;
      for (const word of dome) {
        const key = word.text + "|" + word.shade;
        if (glyphs.has(key)) continue;
        const stamp = document.createElement("canvas");
        stamp.width = Math.ceil(measure.measureText(word.text).width) + 4;
        stamp.height = 40;
        const context = stamp.getContext("2d");
        context.font = font;
        context.textAlign = "center";
        context.textBaseline = "middle";
        context.fillStyle = palette[word.shade];
        context.fillText(word.text, stamp.width / 2, stamp.height / 2);
        glyphs.set(key, stamp);
      }
    }

    function paint() {
      frame = 0;
      const { width, height } = canvas;
      const glassHeight = mirror.height;
      if (!width || !height || !glassHeight) return;
      const style = getComputedStyle(camera);
      const pitch = Number(style.getPropertyValue("--bl-camera-pitch")) + tilt;
      const roll = Number(style.getPropertyValue("--bl-camera-roll"));
      const turning = camera.getAnimations().some(animation => animation.animationName === "bl-camera-land" && animation.playState === "running");
      const focal = Math.max(height * .74, width * .39);
      const centerY = height * .49;
      const sinPitch = Math.sin(pitch);
      const cosPitch = Math.cos(pitch);
      const sinRoll = Math.sin(roll);
      const cosRoll = Math.cos(roll);
      const updateYaw = targetYaw - yaw;
      const updateTilt = targetTilt - tilt;
      yaw += Math.abs(updateYaw) < .0003 ? updateYaw : updateYaw * .14;
      tilt += Math.abs(updateTilt) < .0003 ? updateTilt : updateTilt * .14;

      function project(x, y, z) {
        const depth = .22 + z * cosPitch + y * sinPitch;
        if (depth < .25) return null;
        const up = y * cosPitch - z * sinPitch;
        return {
          x: width / 2 + (x * cosRoll - up * sinRoll) * focal / depth,
          y: centerY - (up * cosRoll + x * sinRoll) * focal / depth,
        };
      }

      face.resetTransform();
      face.clearRect(0, 0, width, height);
      for (const word of dome) {
        const angle = word.heading - yaw;
        const east = Math.sin(angle);
        const north = Math.cos(angle);
        const x = word.cos * east;
        const z = word.cos * north;
        const center = project(x, word.sin, z);
        if (!center || center.x < -width * .22 || center.x > width * 1.22 || center.y < -height * .12 || center.y > height * 1.12) continue;

        // Map the text's baseline and vertical axis onto the same curved surface.
        const right = project(x + north * word.cos * unitX, word.sin, z - east * word.cos * unitX);
        const down = project(x + east * word.sin * unitY, word.sin - word.cos * unitY, z + north * word.sin * unitY);
        if (!right || !down) continue;
        const dx = right.x - center.x;
        const dy = right.y - center.y;
        const downX = down.x - center.x;
        const downY = down.y - center.y;
        if (dx * downY - dy * downX < .02) continue;

        const distance = pointer ? Math.hypot((center.x - pointer.x) * .72, center.y - pointer.y) / (width * .052 + 22) : 1;
        const push = (Math.sign(center.x - pointer?.x) || 1) * Math.max(0, 1 - distance) ** 2 * 20;
        const floorFade = Math.min(1, Math.max(0, (word.y / domeTexture.height - .999) / -.08));
        const roofFade = .62 + .38 * Math.min(1, word.y / 560);
        face.globalAlpha = floorFade * roofFade * Math.min(1, .59 + .39 * north);
        const stamp = glyphs.get(word.text + "|" + word.shade);
        const ratio = word.size / 32 * .82;
        const stampWidth = Math.min(word.width * .86, stamp.width * ratio);
        const stampHeight = stamp.height * ratio;
        face.setTransform(dx, dy, downX, downY, center.x + push, center.y);
        face.drawImage(stamp, -stampWidth / 2, -stampHeight / 2, stampWidth, stampHeight);
      }
      face.resetTransform();
      face.globalAlpha = 1;

      floor.clearRect(0, 0, mirror.width, glassHeight);
      floor.save();
      floor.translate(0, glassHeight);
      floor.scale(1, -1);
      const start = Math.max(0, horizon - height * .42);
      const sample = Math.max(1, horizon - start);
      for (let row = 0; row < glassHeight; row += 3) {
        const offset = Math.sin(row * .31 + yaw * 9) * (glassHeight - row) * .115;
        const rows = Math.min(3, glassHeight - row);
        floor.drawImage(canvas, 0, start + row / glassHeight * sample, width, rows / glassHeight * sample,
          offset, row, mirror.width, rows);
      }
      floor.restore();
      floor.save();
      floor.globalCompositeOperation = "destination-in";
      floor.fillStyle = glassFade;
      floor.fillRect(0, 0, mirror.width, glassHeight);
      floor.restore();
      if (turning || yaw !== targetYaw || tilt !== targetTilt) schedule();
    }

    function schedule() {
      if (!frame) frame = requestAnimationFrame(paint);
    }

    function resize() {
      const { clientWidth, clientHeight } = space;
      // Cap the canvas backing store on large screens without reducing the camera field of view.
      const resolution = Math.min(1, 1680 / Math.max(1, clientWidth));
      canvas.width = Math.max(1, Math.round(clientWidth * resolution));
      canvas.height = Math.max(1, Math.round(clientHeight * resolution));
      mirror.width = Math.max(1, Math.round(canvas.width * .72));
      mirror.height = 128;
      horizon = mirror.parentElement.offsetTop * canvas.height / Math.max(1, clientHeight);
      glassFade = floor.createLinearGradient(0, 0, 0, mirror.height);
      glassFade.addColorStop(0, "#fffd");
      glassFade.addColorStop(.54, "#fff5");
      glassFade.addColorStop(1, "#fff0");
      schedule();
    }

    function refresh() {
      rasterize((ballersThemes[document.documentElement.dataset.ballersEntryTheme] || ballersThemes.dark).words);
      schedule();
    }

    function reset() {
      pointer = null;
      targetYaw = targetTilt = 0;
      if (!motion.matches) yaw = tilt = 0;
      stage.style.removeProperty("--bl-look-x");
      stage.style.removeProperty("--bl-look-y");
      schedule();
    }

    function look(event) {
      if (event.pointerType !== "mouse" || !motion.matches) return;
      const bounds = space.getBoundingClientRect();
      const x = (event.clientX - bounds.left) / bounds.width;
      const y = (event.clientY - bounds.top) / bounds.height;
      const lookX = edgeOffset(x * 2 - 1);
      const lookY = edgeOffset(y * 2 - 1);
      pointer = { x: x * canvas.width, y: y * canvas.height };
      targetYaw = lookX * .29;
      targetTilt = -lookY * .075;
      stage.style.setProperty("--bl-look-x", lookX.toFixed(3));
      stage.style.setProperty("--bl-look-y", lookY.toFixed(3));
      schedule();
    }

    refresh();
    resize();
    void document.fonts.load('800 24px "Ballers Display"').then(() => {
      if (!disposed) refresh();
    }, () => {});
    const theme = new MutationObserver(refresh);
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-ballers-entry-theme"] });
    const observer = new ResizeObserver(resize);
    observer.observe(space);
    camera.addEventListener("animationstart", schedule);
    camera.addEventListener("animationend", schedule);
    if (interactive) {
      stage.addEventListener("pointermove", look, { passive: true });
      stage.addEventListener("pointerleave", reset);
      motion.addEventListener("change", reset);
    }
    return () => {
      disposed = true;
      theme.disconnect();
      observer.disconnect();
      cancelAnimationFrame(frame);
      camera.removeEventListener("animationstart", schedule);
      camera.removeEventListener("animationend", schedule);
      stage.removeEventListener("pointermove", look);
      stage.removeEventListener("pointerleave", reset);
      motion.removeEventListener("change", reset);
      stage.style.removeProperty("--bl-look-x");
      stage.style.removeProperty("--bl-look-y");
    };
  }, [interactive]);

  return <div className="bl-arena" ref={arena} data-interactive={interactive || undefined} aria-hidden="true">
    <div ref={world} className="bl-arena-world">
      <canvas ref={wall} className="bl-wall-type" />
      <div className="bl-arena-floor">
        <canvas ref={glass} className="bl-glass-reflection" />
        <div className="bl-floor-lights">
          {beams.map(([x, delay]) => <span key={x} style={{ "--bl-beam-x": x + "%", "--bl-beam-delay": delay + "s" }} />)}
        </div>
      </div>
    </div>
  </div>;
}
