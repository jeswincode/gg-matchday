import { useEffect, useLayoutEffect, useState } from "react";
import BallersArena from "./BallersArena";

const reduceMotion = "(prefers-reduced-motion: reduce)";
const glyphs = [
  ["11110", "11011", "11011", "11110", "11011", "11011", "11110"], // B
  ["01110", "11011", "11011", "11111", "11011", "11011", "11011"], // A
  ["11000", "11000", "11000", "11000", "11000", "11000", "11111"], // L
  ["11000", "11000", "11000", "11000", "11000", "11000", "11111"],
  ["11111", "11000", "11000", "11110", "11000", "11000", "11111"], // E
  ["11110", "11011", "11011", "11110", "11100", "11010", "11011"], // R
  ["01111", "11000", "11000", "01110", "00011", "00011", "11110"], // S
];
const pixelPath = glyphs.flatMap((letter, index) => letter.flatMap((row, y) =>
  [...row].map((cell, x) => cell === "1" ? `M${index * 6 + x} ${y}h1v1h-1z` : ""))).join("");
const wordMask = `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 41 7" shape-rendering="crispEdges"><path d="${pixelPath}"/></svg>`
)}")`;

export default function BallersLaunch({ ready, warm, status, progress, error, onRetry, onComplete }) {
  const [minimumElapsed, setMinimumElapsed] = useState(false);
  const revealed = Boolean(ready && minimumElapsed && !error);
  const transitionTime = warm ? 2450 : 3560;

  useLayoutEffect(() => {
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = overflow; };
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => setMinimumElapsed(true), matchMedia(reduceMotion).matches ? 0 : warm ? 520 : 1480);
    return () => window.clearTimeout(timer);
  }, [warm]);

  useEffect(() => {
    if (!revealed) return;
    const timer = window.setTimeout(onComplete, matchMedia(reduceMotion).matches ? 0 : transitionTime);
    return () => window.clearTimeout(timer);
  }, [revealed, onComplete, transitionTime]);

  return <div className="bl-launch" data-reveal={revealed || undefined} style={{ "--bl-transition": transitionTime + "ms" }}>
    <BallersArena />
    <div className="bl-launch-blackout" aria-hidden="true" />
    <div className="bl-launch-light" aria-hidden="true" />
    <div className="bl-launch-word" role="img" aria-label="Ballers" style={{ "--bl-mask": wordMask }}>
      <div className="bl-pixel-mask" aria-hidden="true">
        <div className="bl-pixel-fill" style={{ "--bl-progress": (revealed ? 100 : progress) + "%" }} />
      </div>
    </div>
    <div className="bl-launch-feedback">
      <p role={error ? "alert" : "status"}>{error || status}</p>
      {error && <button className="bl-button" type="button" onClick={onRetry}>Retry connection</button>}
    </div>
  </div>;
}
