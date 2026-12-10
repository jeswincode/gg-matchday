import { useEffect, useLayoutEffect, useState } from "react";

const reduceMotion = "(prefers-reduced-motion: reduce)";

export function BallersArena() {
  return <div className="bl-arena" aria-hidden="true">
    <div className="bl-arena-wall">
      {Array.from({ length: 11 }, (_, index) =>
        <i key={index} style={{ "--tile": index - 5 }} />)}
    </div>
    <div className="bl-arena-line" />
  </div>;
}

export default function BallersLaunch({ ready, warm, status, error, onRetry, onComplete }) {
  const [minimumElapsed, setMinimumElapsed] = useState(false);
  const revealed = Boolean(ready && minimumElapsed && !error);

  useLayoutEffect(() => {
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = overflow; };
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => setMinimumElapsed(true), matchMedia(reduceMotion).matches ? 0 : warm ? 420 : 1450);
    return () => window.clearTimeout(timer);
  }, [warm]);

  useEffect(() => {
    if (!revealed) return;
    const timer = window.setTimeout(onComplete, matchMedia(reduceMotion).matches ? 0 : warm ? 430 : 1120);
    return () => window.clearTimeout(timer);
  }, [revealed, onComplete, warm]);

  return <div className="bl-launch" data-reveal={revealed || undefined} data-warm={warm || undefined}>
    {!warm && <BallersArena />}
    <div className="bl-launch-content">
      <div className="bl-pixel-word" aria-hidden="true">{"BALLERS".split("").map((letter, index) =>
        <span key={index} style={{ "--letter": index }}>{letter}</span>)}</div>
      <p className="bl-launch-status" role={error ? "alert" : "status"}>{error || status}</p>
      {error ? <button className="bl-button" type="button" onClick={onRetry}>Retry connection</button>
        : <div className="bl-loading-track" aria-hidden="true"><i /></div>}
    </div>
  </div>;
}
