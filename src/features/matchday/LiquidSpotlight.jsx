import { useEffect, useId, useRef } from "react";
import { ballersMark } from "../ballers/entryAppearance";

const motionQuery = "(any-pointer: fine) and (prefers-reduced-motion: no-preference)";
const lags = [.34, .28, .24, .21, .18, .16, .14, .13, .12, .11, .10, .09];

function ribbon(points, speed, radius) {
  const sides = [[], []];
  const last = points.length - 1;
  for (const [index, point] of points.entries()) {
    const head = points[Math.max(0, index - 1)];
    const tail = points[Math.min(index + 1, last)];
    const dx = head.x - tail.x;
    const dy = head.y - tail.y;
    const length = Math.hypot(dx, dy) || 1;
    const falloff = 1 - index / last;
    const wave = Math.sin(index * .92) * speed * .12 * falloff;
    const swell = Math.sin(Math.PI * index / last);
    const width = Math.max(1, (radius * (.48 + .28 * swell) + speed * .21 * swell) * falloff ** .73);
    sides[0].push([point.x - dy / length * (width + wave), point.y + dx / length * (width + wave)]);
    sides[1].unshift([point.x + dy / length * (width - wave), point.y - dx / length * (width - wave)]);
  }
  const edge = [...sides[0], ...sides[1]];
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2].map(Math.round).join(" ");
  return "M " + mid(edge.at(-1), edge[0]) + edge.map((point, index) =>
    " Q " + point.map(Math.round).join(" ") + " " + mid(point, edge[(index + 1) % edge.length])).join("") + " Z";
}

export default function LiquidSpotlight({ hero, title, brand, theme }) {
  const id = useId();
  const surface = useRef(null);
  const trail = useRef(null);
  const lens = useRef(null);
  const crest = useRef(null);

  useEffect(() => {
    const stage = hero.current;
    const heading = title.current;
    const svg = surface.current;
    const path = trail.current;
    const circle = lens.current;
    const graphic = crest.current;
    const motion = matchMedia(motionQuery);
    const viewport = { width: 0, height: 0 };
    let target;
    let points;
    let amount = 0;
    let speed = 0;
    let over = false;
    let frame = 0;
    let previous = 0;
    let titleBounds;
    function measureTitle(bounds) {
      const word = heading.getBoundingClientRect();
      titleBounds = { x: word.left - bounds.left, y: word.top - bounds.top, width: word.width, height: word.height };
    }

    function resize() {
      const bounds = stage.getBoundingClientRect();
      const { width, height } = bounds;
      viewport.width = width;
      viewport.height = height;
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
      const step = previous ? Math.min(2, Math.max(.4, (time - previous) / 16.67)) : 1;
      previous = time;
      const head = points[0];
      const gap = Math.hypot(target.x - head.x, target.y - head.y);
      const approach = (value, next, lag) => value + (next - value) * (1 - (1 - lag) ** step);
      for (const [index, point] of points.entries()) {
        const predecessor = index ? points[index - 1] : target;
        point.x = approach(point.x, predecessor.x, lags[index]);
        point.y = approach(point.y, predecessor.y, lags[index]);
      }
      speed = approach(speed, Math.min(gap, 118), .21);
      amount = approach(amount, over ? 1 : 0, over ? .29 : .16);
      const radius = Math.min(92, Math.max(42, viewport.width * .051));
      path.setAttribute("d", ribbon(points, speed, radius));
      const second = points[1];
      const angle = Math.atan2(head.y - second.y, head.x - second.x) * 180 / Math.PI;
      circle.setAttribute("transform", `translate(${head.x} ${head.y}) rotate(${angle})`);
      circle.setAttribute("rx", radius + speed * .28);
      circle.setAttribute("ry", radius * .77 - speed * .075);
      svg.style.opacity = amount.toFixed(3);
      stage.style.setProperty("--hero-light-x", head.x / viewport.width * 100 + "%");
      stage.style.setProperty("--hero-light-y", head.y / viewport.height * 100 + "%");
      heading.style.setProperty("--pixel-x", (head.x - titleBounds.x) / Math.max(1, titleBounds.width) * 100 + "%");
      heading.style.setProperty("--pixel-y", (head.y - titleBounds.y) / Math.max(1, titleBounds.height) * 100 + "%");
      const last = points.at(-1);
      if (Math.abs(amount - Number(over)) > .004 || Math.hypot(target.x - last.x, target.y - last.y) > .45 || speed > .35) {
        schedule();
      } else {
        previous = 0;
        if (!over) points = null;
      }
    }

    function follow(event) {
      if (event.pointerType !== "mouse" || !motion.matches) return;
      const bounds = stage.getBoundingClientRect();
      if (!over) measureTitle(bounds);
      target = { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
      if (!points) points = lags.map(() => ({ ...target }));
      over = true;
      stage.dataset.spotlight = "";
      schedule();
    }

    function leave() {
      over = false;
      delete stage.dataset.spotlight;
      if (points) schedule();
    }

    function motionChanged() {
      if (motion.matches) return;
      cancelAnimationFrame(frame);
      frame = previous = 0;
      over = false;
      points = null;
      speed = amount = 0;
      svg.style.opacity = "";
      delete stage.dataset.spotlight;
      stage.style.removeProperty("--hero-light-x");
      stage.style.removeProperty("--hero-light-y");
      heading.style.removeProperty("--pixel-x");
      heading.style.removeProperty("--pixel-y");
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
      <path id={id + "-wake"} ref={trail} />
      <ellipse id={id + "-lens"} ref={lens} />
      <radialGradient id={id + "-wet"}>
        <stop stopColor="white" />
        <stop offset=".72" stopColor="white" />
        <stop offset="1" stopColor="#777" />
      </radialGradient>
      <mask id={id + "-reveal"}>
        <use href={"#" + id + "-wake"} fill="white" />
        <use href={"#" + id + "-lens"} fill={`url(#${id}-wet)`} />
      </mask>
    </defs>
    <use className="bl-liquid-wake" href={"#" + id + "-wake"} />
    <g mask={`url(#${id}-reveal)`}>
      <rect className="bl-liquid-tint" width="100%" height="100%" />
      <svg className="bl-liquid-pitch" width="100%" height="100%" viewBox="0 0 1200 740" preserveAspectRatio="xMidYMid slice">
        <g transform="rotate(-12 600 370)">
          <path d="M132 160H1068V580H132Z M600 160V580 M132 240H290V500H132 M1068 240H910V500H1068" />
          <circle cx="600" cy="370" r="94" />
        </g>
      </svg>
      <g className="bl-liquid-crest" ref={crest}>
        {brand.founding ? <image href={ballersMark(theme)} width="420" height="420" /> :
          <text x="210" y="278" textAnchor="middle">{brand.monogram}</text>}
      </g>
    </g>
  </svg>;
}
