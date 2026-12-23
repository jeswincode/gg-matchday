import { useEffect, useLayoutEffect, useRef, useState } from "react";
import BallersArena from "./BallersArena";
import useRevealCompletion from "./useRevealCompletion";

export default function BallersLaunch({ ready, sessionReady, fallbackArena, warm, mobile, phase, onComplete }) {
  const launch = useRef(null);
  const blackout = useRef(null);
  const [slow, setSlow] = useState(false);
  const offline = phase === "offline";
  const revealed = ready && !offline;
  useRevealCompletion(launch, mobile && revealed, "bl-mobile-launch-out", 260, onComplete);
  useRevealCompletion(blackout, !mobile && revealed, "bl-uncover", warm ? 3400 : 4850, onComplete);

  useLayoutEffect(() => {
    document.getElementById("bl-first-frame")?.remove();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = overflow; };
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), 6000);
    return () => window.clearTimeout(timer);
  }, []);

  const status = revealed ? "Opening Ballers…"
    : offline ? "You’re offline. We’ll keep trying when you’re back online."
    : slow || phase === "waiting" ? "The server may be starting. We’ll keep trying." : "Connecting to Ballers…";

  return <div className="bl-launch" ref={launch} data-reveal={revealed || undefined} data-warm={warm || undefined}
    data-mobile-launch={mobile || undefined}>
    {revealed && !mobile && fallbackArena && <BallersArena />}
    <div className="bl-launch-blackout" ref={blackout} aria-hidden="true" />
    <div className="bl-launch-light" aria-hidden="true" />
    <div className="bl-launch-content">
      <div className="bl-launch-word" role="img" aria-label="Ballers">
        <div className="bl-pixel-mask" aria-hidden="true"><div className="bl-pixel-fill"
          style={{ "--bl-progress": revealed ? "100%" : sessionReady ? "58%" : "24%" }} /></div>
      </div>
      <div className="bl-launch-feedback" role="status" aria-atomic="true">{status}</div>
    </div>
  </div>;
}
