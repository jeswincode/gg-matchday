import { useEffect, useState } from "react";

export default function BallersLaunch({ ready, onComplete }) {
  const [minimumElapsed, setMinimumElapsed] = useState(false);
  const revealed = ready && minimumElapsed;

  useEffect(() => {
    const timer = window.setTimeout(() => setMinimumElapsed(true), 460);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!revealed) return;
    const duration = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 420;
    const timer = window.setTimeout(onComplete, duration);
    return () => window.clearTimeout(timer);
  }, [revealed, onComplete]);

  return <div className="ballers-launch" data-reveal={revealed || undefined} role="status" aria-label="Loading Ballers">
    <img src="/ballers-mark.png" alt="" width="420" height="400" />
  </div>;
}
