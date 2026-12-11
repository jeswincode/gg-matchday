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

export default function BallersLaunch({ ready, warm, fallbackArena, status, progress, error, onRetry, onComplete }) {
  const [minimumElapsed, setMinimumElapsed] = useState(false);
  const revealed = Boolean(ready && minimumElapsed && !error);
  const transitionTime = warm ? 2250 : 3100;

  useLayoutEffect(() => {
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = overflow; };
  }, []);

  useEffect(() => {
    let active = true;
    const reduced = matchMedia(reduceMotion).matches;
    let floorTimer;
    let fontTimer;
    const minimum = new Promise(resolve => { floorTimer = window.setTimeout(resolve, reduced ? 0 : warm ? 440 : 1130); });
    const typography = reduced ? null : Promise.race([
      document.fonts?.load('800 24px "Ballers Display"'),
      new Promise(resolve => { fontTimer = window.setTimeout(resolve, 1350); }),
    ]);
    void Promise.allSettled([minimum, typography]).then(() => { if (active) setMinimumElapsed(true); });
    return () => {
      active = false;
      window.clearTimeout(floorTimer);
      window.clearTimeout(fontTimer);
    };
  }, [warm]);

  useEffect(() => {
    if (!revealed) return;
    const timer = window.setTimeout(onComplete, matchMedia(reduceMotion).matches ? 0 : transitionTime + 150);
    return () => window.clearTimeout(timer);
  }, [revealed, onComplete, transitionTime]);

  return <div className="bl-launch" data-reveal={revealed || undefined} data-warm={warm || undefined}>
    {revealed && fallbackArena && <BallersArena />}
    <div className="bl-launch-blackout" aria-hidden="true"
      onAnimationEnd={event => { if (event.animationName === "bl-uncover") onComplete(); }} />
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
