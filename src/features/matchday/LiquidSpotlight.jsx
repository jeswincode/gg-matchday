import { useEffect, useId, useRef } from "react";
import { ballersMark } from "../ballers/entryAppearance";

const motionQuery = "(any-pointer: fine) and (prefers-reduced-motion: no-preference)";
const lifetime = 970;
const markInterval = 24;

function drop(x, y, radius) {
  if (radius < 3) return "";
  const r = Math.round(radius);
  return `M${Math.round(x - r)} ${Math.round(y)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
}

export default function LiquidSpotlight({ hero, title, brand, theme }) {
  const id = useId();
  const surface = useRef(null);
  const field = useRef(null);
  const echo = useRef(null);
  const crest = useRef(null);

  useEffect(() => {
    const stage = hero.current;
    const heading = title.current;
    const svg = surface.current;
    const brush = field.current;
    const afterimage = echo.current;
    const graphic = crest.current;
    const motion = matchMedia(motionQuery);
    let width = 0;
    let height = 0;
    let frame = 0;
    let previous = 0;
    let over = false;
    let target;
    let head;
    let titleBounds;
    let speed = 0;
    let marks = [];

    function measureTitle(bounds) {
      const word = heading.getBoundingClientRect();
      titleBounds = { x: word.left - bounds.left, y: word.top - bounds.top, width: word.width, height: word.height };
    }

    function resize() {
      const bounds = stage.getBoundingClientRect();
      width = bounds.width;
      height = bounds.height;
      measureTitle(bounds);
      svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
      const size = Math.min(550, Math.max(150, width * .41));
      graphic.setAttribute("transform", `translate(${(width - size) / 2} ${(height - size) / 2}) scale(${size / 420})`);
    }

    function schedule() {
      if (!frame) frame = requestAnimationFrame(paint);
    }

    function paint(time) {
      frame = 0;
      const elapsed = previous ? Math.min(50, time - previous) : 16;
      previous = time;
      const x = head.x;
      const y = head.y;
      const follow = 1 - Math.exp(-elapsed / 66);
      head.x += (target.x - x) * follow;
      head.y += (target.y - y) * follow;
      const dx = head.x - x;
      const dy = head.y - y;
      speed += (Math.min(2, Math.hypot(dx, dy) / Math.max(1, elapsed)) - speed) * follow;

      const size = Math.min(112, Math.max(54, Math.min(width * .083, height * .16)));
      const latest = marks.at(-1);
      if (over && (!latest || time - latest.time >= markInterval && Math.hypot(head.x - latest.x, head.y - latest.y) >= size * .19)) {
        const angle = Math.atan2(dy, dx);
        const spread = Math.sin(time * .014) * size * .24;
        marks.push({ ...head, time, sideX: -Math.sin(angle) * spread, sideY: Math.cos(angle) * spread,
          vx: dx, vy: dy, radius: size * (.86 + speed * .26) });
      }
      marks = marks.filter(mark => time - mark.time < lifetime);

      let liquid = "";
      let reflection = "";
      for (const mark of marks) {
        const age = (time - mark.time) / lifetime;
        const drift = Math.sin(age * Math.PI * .5);
        const width = Math.sin(Math.PI * Math.min(1, age / .19) * .5) * (1 - age) ** .66;
        const cx = mark.x + mark.vx * drift * .9;
        const cy = mark.y + mark.vy * drift * .9;
        const radius = mark.radius * width;
        liquid += drop(cx + mark.sideX * drift, cy + mark.sideY * drift, radius);
        const echoGrowth = Math.min(1, Math.max(0, (age - .14) / .2));
        reflection += drop(cx + mark.sideX * 2, cy + mark.sideY * 2 + size * .19, radius * 1.28 * echoGrowth);
      }
      brush.setAttribute("d", liquid);
      afterimage.setAttribute("d", reflection);
      svg.style.opacity = liquid || reflection ? "1" : "0";
      stage.style.setProperty("--hero-light-x", head.x / Math.max(1, width) * 100 + "%");
      stage.style.setProperty("--hero-light-y", head.y / Math.max(1, height) * 100 + "%");
      if (over) {
        heading.style.setProperty("--pixel-x", (head.x - titleBounds.x) / Math.max(1, titleBounds.width) * 100 + "%");
        heading.style.setProperty("--pixel-y", (head.y - titleBounds.y) / Math.max(1, titleBounds.height) * 100 + "%");
      }
      if (marks.length || Math.hypot(target.x - head.x, target.y - head.y) > .4) schedule();
      else {
        previous = 0;
        if (!over) resetLight();
      }
    }

    function follow(event) {
      if ((event.pointerType !== "mouse" && event.pointerType !== "pen") || !motion.matches) return;
      const bounds = stage.getBoundingClientRect();
      if (!over) measureTitle(bounds);
      target = { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
      if (!over) head = { ...target };
      over = true;
      stage.dataset.spotlight = "";
      schedule();
    }

    function resetLight() {
      delete stage.dataset.spotlight;
      stage.style.removeProperty("--hero-light-x");
      stage.style.removeProperty("--hero-light-y");
      heading.style.removeProperty("--pixel-x");
      heading.style.removeProperty("--pixel-y");
    }

    function leave() {
      if (!over) return;
      over = false;
      delete stage.dataset.spotlight;
      target = { x: width * .5, y: height * .51 };
      schedule();
    }

    function motionChanged() {
      if (motion.matches) return;
      cancelAnimationFrame(frame);
      frame = previous = 0;
      over = false;
      marks = [];
      speed = 0;
      brush.setAttribute("d", "");
      afterimage.setAttribute("d", "");
      svg.style.opacity = "0";
      resetLight();
    }

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(stage);
    stage.addEventListener("pointermove", follow, { passive: true });
    stage.addEventListener("pointerleave", leave);
    motion.addEventListener("change", motionChanged);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      stage.removeEventListener("pointermove", follow);
      stage.removeEventListener("pointerleave", leave);
      motion.removeEventListener("change", motionChanged);
    };
  }, [hero, title]);

  return <svg ref={surface} className="bl-liquid-spotlight" aria-hidden="true">
    <defs>
      <path id={id + "-wash"} ref={field} />
      <filter id={id + "-merge"} x="-20%" y="-20%" width="140%" height="140%">
        <feGaussianBlur stdDeviation="12" />
        <feComponentTransfer><feFuncA type="linear" slope="11" intercept="-4.6" /></feComponentTransfer>
      </filter>
      <mask id={id + "-reveal"} style={{ maskType: "alpha" }}>
        <use href={"#" + id + "-wash"} fill="white" filter={`url(#${id}-merge)`} />
      </mask>
    </defs>
    <path className="bl-liquid-afterimage" ref={echo} filter={`url(#${id}-merge)`} />
    <g mask={`url(#${id}-reveal)`}>
      <rect className="bl-liquid-tint" width="100%" height="100%" />
      <foreignObject width="100%" height="100%">
        <div className="bl-matchday-pitch bl-liquid-pitch" />
      </foreignObject>
      <g className="bl-liquid-crest" ref={crest}>
        {brand.founding ? <image href={ballersMark(theme)} width="420" height="420" /> :
          <text x="210" y="278" textAnchor="middle">{brand.monogram}</text>}
      </g>
    </g>
  </svg>;
}
