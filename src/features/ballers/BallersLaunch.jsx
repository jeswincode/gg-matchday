import { useEffect, useLayoutEffect, useRef, useState } from "react";
import BallersArena from "./BallersArena";
import useRevealCompletion from "./useRevealCompletion";

export default function BallersLaunch({ ready, sessionReady, fallbackArena, warm, mobile, phase, stage, checking, error, onRetry, onComplete, onSignOut }) {
  const launch = useRef(null);
  const blackout = useRef(null);
  const [slow, setSlow] = useState(false);
  const offline = phase === "offline";
  const retrying = phase === "retrying";
  const pending = retrying || checking;
  const recovery = offline || retrying || phase === "failed";
  const revealed = ready && !recovery;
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

  const heading = offline ? "You’re offline" : retrying ? "Reconnecting…" : "Can’t connect yet";
  const explanation = error || (offline ? "We’ll try again when you’re back online."
    : retrying ? "We’ll open Ballers as soon as your access is confirmed."
    : stage === "directory" ? "We couldn’t load your communities. Try again to continue."
    : "We couldn’t reach Ballers. Check your connection and try again.");
  const status = phase === "ready" ? "Opening Ballers…"
    : slow ? "The server may be starting. We’ll keep trying." : "Connecting to Ballers…";

  return <div className="bl-launch" ref={launch} data-reveal={revealed || undefined} data-warm={warm || undefined}
    data-mobile-launch={mobile || undefined} data-recovery={recovery || undefined}>
    {revealed && !mobile && fallbackArena && <BallersArena />}
    <div className="bl-launch-blackout" ref={blackout} aria-hidden="true" />
    <div className="bl-launch-light" aria-hidden="true" />
    <div className="bl-launch-content">
      <div className="bl-launch-word" role="img" aria-label="Ballers">
        <div className="bl-pixel-mask" aria-hidden="true"><div className="bl-pixel-fill"
          style={{ "--bl-progress": recovery || revealed ? "100%" : sessionReady ? "58%" : "24%" }} /></div>
      </div>
      <div className={recovery ? "bl-recovery" : "bl-launch-feedback"}>
        <div role="status" aria-atomic="true">
          {recovery ? <><h1>{heading}</h1><p>{explanation}</p></> : status}
        </div>
        {recovery && <button className="bl-retry" type="button" aria-disabled={pending || offline || undefined}
          onClick={pending || offline ? undefined : onRetry}>{checking ? "Reconnecting…" : "Retry connection"}</button>}
        {recovery && onSignOut && <button className="bl-recovery-signout" type="button" onClick={onSignOut}>Sign out</button>}
      </div>
    </div>
  </div>;
}
