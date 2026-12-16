import { useEffect, useRef } from "react";
import { domeTexture, stadiumWords } from "./stadiumWords";
import { ballersThemes } from "./entryAppearance";
import { floorRingCenter, floorLevel } from "./communityRoomProjection";
import { floorFireClusters, paintFloorFire, placeFloorFireClusters } from "./floorFire";

const desktopMotion = "(any-hover: hover) and (any-pointer: fine) and (prefers-reduced-motion: no-preference)";
const floorElevation = -.20;
const ceilingElevation = 1.53;
const roomRadius = Math.cos(floorElevation);
const wisps = [
  [-.56, .47, -2.2], [-.29, .50, -6.5], [-.25, .25, -.8],
  [.24, .26, -4.1], [.39, .58, -1.4], [.57, .45, -5.4],
];
const unitX = Math.PI * 2 / domeTexture.width;
const unitY = (ceilingElevation - floorElevation) / domeTexture.height;
const dome = stadiumWords.map(word => {
  const heading = word.x * unitX - Math.PI;
  const elevation = ceilingElevation - word.y * unitY;
  const cos = Math.cos(elevation);
  const sin = Math.sin(elevation);
  return { ...word, heading, cos, sin };
});

function edgeOffset(ratio) {
  return Math.sign(ratio) * Math.min(1, Math.max(0, (Math.abs(ratio) - .28) / .72));
}

function floorArc(project, radius, center = 0, start = -Math.PI, end = Math.PI) {
  const segments = Math.ceil((end - start) * 10);
  return Array.from({ length: segments + 1 }, (_, index) => {
    const angle = start + (end - start) * index / segments;
    return project(Math.sin(angle) * radius, floorLevel, center + Math.cos(angle) * radius);
  });
}

function drawRing(floor, points) {
  floor.beginPath();
  let drawing = false;
  for (const point of points) {
    if (!point) {
      drawing = false;
    } else {
      if (drawing) floor.lineTo(point.x, point.y);
      else floor.moveTo(point.x, point.y);
      drawing = true;
    }
  }
  floor.stroke();
}

function drawWord(context, center, right, down, stamp, width, height, alpha, offset = 0, quality = 1) {
  if (!center || !right || !down) return;
  const dx = right.x - center.x;
  const dy = right.y - center.y;
  const downX = down.x - center.x;
  const downY = down.y - center.y;
  if (Math.abs(dx * downY - dy * downX) < .02) return;
  context.globalAlpha = alpha;
  context.setTransform(dx * quality, dy * quality, downX * quality, downY * quality, (center.x + offset) * quality, center.y * quality);
  context.drawImage(stamp, -width / 2, -height / 2, width, height);
}

export default function BallersArena({ interactive = false, floorFire = false }) {
  const arena = useRef(null);
  const world = useRef(null);
  const wall = useRef(null);
  const glass = useRef(null);
  const lights = useRef(null);
  const fire = useRef(null);

  useEffect(() => {
    const space = arena.current;
    const camera = world.current;
    const stage = space.parentElement;
    const canvas = wall.current;
    const mirror = glass.current;
    const wispElements = Array.from(lights.current.children);
    const fireLayers = Array.from(fire.current?.querySelectorAll("canvas") ?? []);
    const clusters = Array.from(fire.current?.querySelectorAll(".bl-floor-flame") ?? []);
    const finishCanvas = document.createElement("canvas");
    const finishFace = finishCanvas.getContext("2d");
    const face = canvas.getContext("2d");
    const floor = mirror.getContext("2d");
    if (!face || !floor || !finishFace) return;
    const motion = matchMedia(desktopMotion);
    let frame = 0;
    let pointer = null;
    let yaw = 0;
    let tilt = 0;
    let targetYaw = 0;
    let targetTilt = 0;
    const glyphs = new Map();
    let quality = 1;
    let colors;
    let floorSurface;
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

    function lightFloor(project, width, height, pitch, roll) {
      // Turning left or right changes the mirrored text. The circular floor stays in place.
      if (floorSurface?.pitch === pitch && floorSurface.roll === roll) return floorSurface;
      const rim = floorArc(project, roomRadius, 0, -Math.PI / 2, Math.PI / 2).filter(Boolean);
      const outline = new Path2D();
      const visible = rim.length > 2 && rim.some(point => point.y < height);
      floorSurface = { pitch, roll, outline, visible };
      if (!visible) return floorSurface;
      outline.moveTo(rim[0].x, height * 6);
      for (const point of rim) outline.lineTo(point.x, point.y);
      outline.lineTo(rim.at(-1).x, height * 6);
      outline.closePath();
      finishFace.resetTransform();
      finishFace.clearRect(0, 0, finishCanvas.width, finishCanvas.height);
      finishFace.save();
      finishFace.scale(quality, quality);
      finishFace.clip(outline);
      const back = project(0, floorLevel, roomRadius)?.y ?? height * .61;
      const midpoint = project(0, floorLevel, .42)?.y ?? height * .73;
      const ramp = finishFace.createLinearGradient(0, back, 0, Math.max(back + 1, height));
      ramp.addColorStop(0, colors.bg);
      ramp.addColorStop(.16, colors.surface);
      ramp.addColorStop(.58, colors.soft);
      ramp.addColorStop(1, colors.bg);
      finishFace.fillStyle = ramp;
      finishFace.fillRect(0, 0, width, height);
      finishFace.save();
      finishFace.translate(width * .5, midpoint);
      finishFace.scale(1, .44);
      const glow = finishFace.createRadialGradient(0, 0, 0, 0, 0, width * .57);
      glow.addColorStop(0, colors.glow);
      glow.addColorStop(.53, colors.soft);
      glow.addColorStop(1, "transparent");
      finishFace.fillStyle = glow;
      finishFace.globalAlpha = .43;
      finishFace.fillRect(-width, -height * 3, width * 2, height * 6);
      finishFace.restore();
      finishFace.lineWidth = Math.max(.8, width / 1200);
      finishFace.strokeStyle = colors.signal;
      for (const [radius, strength] of [[.17, .20], [.183, .08], [.29, .22], [.309, .08], [.44, .10], [.51, .07], [.67, .10], [.77, .06]]) {
        finishFace.globalAlpha = strength;
        drawRing(finishFace, floorArc(project, radius, floorRingCenter));
      }
      finishFace.restore();
      if (fireLayers.length) {
        const ringArc = (radius, start, end) => floorArc(project, radius, floorRingCenter, start, end);
        paintFloorFire(fireLayers, outline, height, colors, ringArc);
        placeFloorFireClusters(clusters, height, ringArc);
      }
      return floorSurface;
    }

    function paint() {
      frame = 0;
      if (disposed || !space.isConnected) return;
      const { width, height } = canvas;
      if (!width || !height || !mirror.height) return;
      const style = getComputedStyle(camera);
      const pitch = Number(style.getPropertyValue("--bl-camera-pitch")) + tilt;
      const roll = Number(style.getPropertyValue("--bl-camera-roll"));
      const turning = camera.getAnimations().some(animation => animation.animationName === "bl-camera-land" && animation.playState === "running");
      const focal = Math.max(height * .74, width * .37);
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
      floor.resetTransform();
      floor.clearRect(0, 0, mirror.width, mirror.height);
      const { outline, visible: hasFloor } = lightFloor(project, width, height, pitch, roll);
      if (hasFloor) {
        floor.drawImage(finishCanvas, 0, 0);
        floor.save();
        floor.scale(quality, quality);
        floor.clip(outline);
      }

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
        if ((right.x - center.x) * (down.y - center.y) - (right.y - center.y) * (down.x - center.x) < .02) continue;

        const distance = pointer ? Math.hypot((center.x - pointer.x) * .72, center.y - pointer.y) / (width * .052 + 22) : 1;
        const push = (Math.sign(center.x - pointer?.x) || 1) * Math.max(0, 1 - distance) ** 2 * 20;
        const floorFade = Math.min(1, Math.max(0, (word.y / domeTexture.height - .999) / -.08));
        const roofFade = .62 + .38 * Math.min(1, word.y / 560);
        const alpha = floorFade * roofFade * Math.min(1, .59 + .39 * north);
        const stamp = glyphs.get(word.text + "|" + word.shade);
        const ratio = word.size / 32 * .82;
        const stampWidth = Math.min(word.width * .86, stamp.width * ratio);
        const stampHeight = stamp.height * ratio;
        drawWord(face, center, right, down, stamp, stampWidth, stampHeight, alpha, push);
        if (hasFloor) {
          const reflectedY = floorLevel * 2 - word.sin;
          const reflected = project(x, reflectedY, z);
          if (!reflected || reflected.y > height * 1.08) continue;
          const reflectedRight = project(x + north * word.cos * unitX, reflectedY, z - east * word.cos * unitX);
          const reflectedDown = project(x + east * word.sin * unitY, reflectedY + word.cos * unitY, z + north * word.sin * unitY);
          const ripple = Math.sin(reflected.y * .069 + x * 11 + yaw * 6) * (2 + width * .004);
          drawWord(floor, reflected, reflectedRight, reflectedDown, stamp, stampWidth, stampHeight * .79,
            alpha * .37 * Math.max(0, 1 - (reflected.y / height) ** 3), ripple + push * .5, quality);
        }
      }
      face.resetTransform();
      face.globalAlpha = 1;

      if (hasFloor) {
        floor.restore();
        face.globalCompositeOperation = "destination-out";
        face.fill(outline);
        face.globalCompositeOperation = "source-over";
      }
      for (const [index, [x, z]] of wisps.entries()) {
        const point = hasFloor && project(x, floorLevel, z);
        const light = wispElements[index];
        light.hidden = !point || point.y >= height || point.x <= 5 || point.x >= width - 5;
        if (light.hidden) continue;
        light.style.left = point.x / width * 100 + "%";
        light.style.top = point.y / height * 100 + "%";
      }
      if (turning || yaw !== targetYaw || tilt !== targetTilt) schedule();
    }

    function schedule() {
      if (!frame && !disposed) frame = requestAnimationFrame(paint);
    }

    function resize() {
      const { clientWidth, clientHeight } = space;
      // Cap the canvas backing store on large screens without reducing the camera field of view.
      const resolution = Math.min(1, 1500 / Math.max(1, clientWidth));
      canvas.width = Math.max(1, Math.round(clientWidth * resolution));
      canvas.height = Math.max(1, Math.round(clientHeight * resolution));
      quality = Math.min(.76, 820 / canvas.width);
      finishCanvas.width = mirror.width = Math.ceil(canvas.width * quality);
      finishCanvas.height = mirror.height = Math.ceil(canvas.height * quality);
      for (const layer of fireLayers) {
        layer.width = canvas.width;
        layer.height = canvas.height;
      }
      floorSurface = null;
      schedule();
    }

    function refresh() {
      const style = getComputedStyle(space);
      colors = Object.fromEntries(["bg", "surface", "soft", "glow", "signal", "ink"].map(key => [key, style.getPropertyValue("--bl-" + key).trim()]));
      floorSurface = null;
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
  }, [interactive, floorFire]);

  return <div className="bl-arena" ref={arena} data-interactive={interactive || undefined} aria-hidden="true">
    <div ref={world} className="bl-arena-world">
      <canvas ref={wall} className="bl-wall-type" />
      <div className="bl-arena-floor">
        <canvas ref={glass} className="bl-glass-reflection" />
        {floorFire && <div ref={fire} className="bl-picker-floor-fire">
          <canvas /><canvas /><canvas />
          {floorFireClusters.map(({ angle, duration, delay }) =>
            <span key={angle} className="bl-floor-flame" hidden
              style={{ "--bl-cluster-duration": duration, "--bl-cluster-delay": delay }} />)}
        </div>}
        <div className="bl-floor-lights" ref={lights}>
          {wisps.map(([x, , delay]) => <span key={x} hidden style={{ "--bl-beam-delay": delay + "s" }} />)}
        </div>
      </div>
    </div>
  </div>;
}
