import { useEffect, useRef } from "react";
import { stadiumWords, wallSize } from "./stadiumWords";

const desktopMotion = "(any-hover: hover) and (any-pointer: fine) and (prefers-reduced-motion: no-preference)";
const beams = [[9, 0], [23, -3], [38, -7], [62, -2], [77, -6], [91, -1]];
const paintWidth = wallSize.width;
const paintHeight = wallSize.height;
const vaultHeight = 900;
const floorHeight = 156;

function paintVault(context, palette) {
  context.clearRect(0, 0, paintWidth, vaultHeight);
  context.textAlign = "center";
  context.textBaseline = "middle";
  for (let band = 0; band < 11; band++) {
    const depth = (band + 1) / 11;
    const radius = 40 + 870 * depth ** 1.68;
    const count = 12 + band * 5;
    context.globalAlpha = .27 + .53 * depth;
    for (let slot = 0; slot < count; slot++) {
      const word = stadiumWords[(band * 38 + slot * 17) % stadiumWords.length];
      const offset = (word.x % 59) / 59 * .44;
      const angle = (slot + offset + band * .31) / count * Math.PI * 2;
      const x = paintWidth / 2 + Math.cos(angle) * radius;
      const y = vaultHeight * .42 + Math.sin(angle) * radius * .58;
      const size = (6 + 18 * depth) * (.7 + word.size / 65);
      context.font = '800 ' + size + 'px "Ballers Display", "Arial Narrow", sans-serif';
      context.fillStyle = palette[word.shade];
      context.setTransform(1, Math.cos(angle) * .22, 0, 1, x, y);
      context.fillText(word.text, 0, 0, radius * 4.7 / count);
    }
  }
  context.resetTransform();
  context.globalAlpha = 1;
}

function edgeOffset(ratio) {
  const edge = Math.sign(ratio) * Math.max(0, (Math.abs(ratio) - .31) / .69);
  return Math.min(1, Math.max(-1, edge));
}

export default function BallersArena({ interactive = false }) {
  const arena = useRef(null);
  const wall = useRef(null);
  const vault = useRef(null);
  const glass = useRef(null);

  useEffect(() => {
    const stage = arena.current.parentElement;
    const canvas = wall.current;
    const mirror = glass.current;
    const face = canvas.getContext("2d");
    const upper = vault.current.getContext("2d");
    const floor = mirror.getContext("2d");
    if (!face || !upper || !floor) return;
    const motion = matchMedia(desktopMotion);
    let frame = 0;
    let pointer = null;
    let pendingPoint = null;
    let faded = false;
    let disposed = false;
    let palette;
    const shifts = new Float32Array(stadiumWords.length);
    const glassFade = floor.createLinearGradient(0, 0, 0, floorHeight);
    glassFade.addColorStop(0, "#fffd");
    glassFade.addColorStop(.53, "#fff6");
    glassFade.addColorStop(1, "#fff0");

    function paint() {
      face.clearRect(0, 0, paintWidth, paintHeight);
      face.textAlign = "center";
      for (let i = 0; i < stadiumWords.length; i++) {
        const word = stadiumWords[i];
        const edge = Math.abs(word.x / paintWidth * 2 - 1);
        face.font = '800 ' + word.size + 'px "Ballers Display", "Arial Narrow", sans-serif';
        face.fillStyle = palette[word.shade];
        // Fade complete phrases toward the floor instead of cutting through their letterforms.
        face.globalAlpha = Math.max(0, Math.min(1, (1 - word.y / paintHeight + edge ** 2 * .055) / .22));
        face.setTransform(1 - edge ** 2 * .13, word.slope, 0, 1 + edge ** 2 * .15, word.x + shifts[i], word.y);
        face.fillText(word.text, 0, word.size * .29, word.width);
      }
      face.resetTransform();
      face.globalAlpha = 1;
      floor.clearRect(0, 0, paintWidth, floorHeight);
      floor.save();
      floor.translate(0, floorHeight);
      floor.scale(1, -1);
      const bandHeight = 8;
      for (let line = 0; line < floorHeight; line += bandHeight) {
        const offset = Math.sin(line * .24) * (floorHeight - line) * .074;
        const height = Math.min(bandHeight, floorHeight - line);
        floor.drawImage(canvas, 0, line / floorHeight * paintHeight, paintWidth, height / floorHeight * paintHeight,
          offset, line, paintWidth, height);
      }
      floor.restore();
      floor.save();
      floor.globalCompositeOperation = "destination-in";
      floor.fillStyle = glassFade;
      floor.fillRect(0, 0, paintWidth, floorHeight);
      floor.restore();
    }

    function refresh() {
      const gold = document.documentElement.dataset.ballersEntryTheme === "gold";
      palette = gold ? ["#513d21", "#846037", "#968053", "#b8a961"] : ["#392450", "#654486", "#847096", "#ab79db"];
      paintVault(upper, palette);
      paint();
    }

    function bend() {
      if (pendingPoint) {
        const { clientX, clientY } = pendingPoint;
        pendingPoint = null;
        const bounds = canvas.getBoundingClientRect();
        const { left, top, width, height } = stage.getBoundingClientRect();
        pointer = {
          x: (clientX - bounds.left) / bounds.width * paintWidth,
          y: (clientY - bounds.top) / bounds.height * paintHeight,
        };
        stage.style.setProperty("--bl-look-x", edgeOffset((clientX - left) / width * 2 - 1).toFixed(3));
        stage.style.setProperty("--bl-look-y", edgeOffset((clientY - top) / height * 2 - 1).toFixed(3));
      }
      let moving = 0;
      let unfinished = false;
      stadiumWords.forEach((word, index) => {
        const dx = pointer ? word.x - pointer.x : 1000;
        const dy = pointer ? word.y - pointer.y : 1000;
        const distance = Math.hypot(Math.max(0, Math.abs(dx) - word.width / 3), dy * 1.33);
        const target = distance > 106 ? 0 : (Math.sign(dx) || 1) * Math.pow(1 - distance / 106, 2) * 31;
        const difference = target - shifts[index];
        if (Math.abs(difference) > .38) {
          shifts[index] += difference * .22;
          unfinished = true;
        } else shifts[index] = target;
        if (Math.abs(shifts[index]) > .5) moving++;
      });
      canvas.dataset.movingWords = moving;
      if (moving || !faded) paint();
      faded = !moving;
      frame = unfinished ? requestAnimationFrame(bend) : 0;
    }

    function reset() {
      pendingPoint = null;
      pointer = null;
      stage.style.removeProperty("--bl-look-x");
      stage.style.removeProperty("--bl-look-y");
      if (!motion.matches) {
        cancelAnimationFrame(frame);
        frame = 0;
        shifts.fill(0);
        canvas.dataset.movingWords = "0";
        paint();
      } else if (!frame) frame = requestAnimationFrame(bend);
    }

    function look(event) {
      if (event.pointerType !== "mouse" || !motion.matches) return;
      pendingPoint = event;
      if (!frame) frame = requestAnimationFrame(bend);
    }

    refresh();
    void document.fonts.load('800 24px "Ballers Display"').then(() => {
      if (!disposed) refresh();
    }, () => {});
    const theme = new MutationObserver(refresh);
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-ballers-entry-theme"] });
    if (interactive) {
      stage.addEventListener("pointermove", look, { passive: true });
      stage.addEventListener("pointerleave", reset);
      motion.addEventListener("change", reset);
    }
    return () => {
      disposed = true;
      theme.disconnect();
      cancelAnimationFrame(frame);
      stage.removeEventListener("pointermove", look);
      stage.removeEventListener("pointerleave", reset);
      motion.removeEventListener("change", reset);
      stage.style.removeProperty("--bl-look-x");
      stage.style.removeProperty("--bl-look-y");
    };
  }, [interactive]);

  return <div className="bl-arena" ref={arena} data-interactive={interactive || undefined} aria-hidden="true">
    <div className="bl-arena-world">
      <canvas ref={vault} className="bl-arena-vault" width={paintWidth} height={vaultHeight} />
      <canvas ref={wall} className="bl-wall-type" width={paintWidth} height={paintHeight} />
      <div className="bl-arena-floor">
        <canvas ref={glass} className="bl-glass-reflection" width={paintWidth} height={floorHeight} />
        <div className="bl-floor-lights">
          {beams.map(([x, delay]) => <span key={x} style={{ "--bl-beam-x": x + "%", "--bl-beam-delay": delay + "s" }} />)}
        </div>
      </div>
    </div>
  </div>;
}
