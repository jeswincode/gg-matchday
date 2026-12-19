import { useEffect, useLayoutEffect, useRef, useState } from "react";
import BallersArena from "./BallersArena";
import useRevealCompletion from "./useRevealCompletion";

const reduceMotion = "(prefers-reduced-motion: reduce)";

export default function BallersLaunch({ ready, warm, mobile, fallbackArena, status, progress, error, onRetry, onComplete, onSignOut }) {
  const [minimumElapsed, setMinimumElapsed] = useState(false);
  const launch = useRef(null);
  const revealed = Boolean(ready && (mobile || minimumElapsed) && !error);
  useRevealCompletion(launch, mobile && revealed, "bl-mobile-launch-out", 260, onComplete);

  useLayoutEffect(() => {
    document.getElementById("bl-first-frame")?.remove();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = overflow; };
  }, []);

  useEffect(() => {
    if (mobile) return;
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
  }, [mobile, warm]);

  useEffect(() => {
    if (!revealed || mobile) return;
    const duration = getComputedStyle(launch.current).getPropertyValue("--bl-transition").trim();
    const milliseconds = Number.parseFloat(duration) * (duration.endsWith("ms") ? 1 : 1000);
    const fallback = Number.isFinite(milliseconds) ? milliseconds + 150 : 5000;
    const timer = window.setTimeout(onComplete, matchMedia(reduceMotion).matches ? 0 : fallback);
    return () => window.clearTimeout(timer);
  }, [revealed, mobile, onComplete]);

  return <div className="bl-launch" ref={launch} data-reveal={revealed || undefined} data-warm={warm || undefined}
    data-mobile-launch={mobile || undefined}>
    {revealed && fallbackArena && !mobile && <BallersArena />}
    <div className="bl-launch-blackout" aria-hidden="true"
      onAnimationEnd={event => { if (!mobile && event.animationName === "bl-uncover") onComplete(); }} />
    <div className="bl-launch-light" aria-hidden="true" />
    <div className="bl-launch-word" role="img" aria-label="Ballers">
      <div className="bl-pixel-mask" aria-hidden="true">
        <div className="bl-pixel-fill" style={{ "--bl-progress": (revealed ? 100 : progress) + "%" }} />
      </div>
    </div>
    <div className="bl-launch-feedback">
      <p role={error ? "alert" : "status"}>{error || status}</p>
      {error && <button className="bl-button" type="button" onClick={onRetry}>Retry connection</button>}
      {error && onSignOut && <button className="bl-button" type="button" onClick={onSignOut}>Sign out</button>}
    </div>
  </div>;
}
