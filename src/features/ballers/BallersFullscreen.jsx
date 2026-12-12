import { useEffect, useState } from "react";
import { fullscreenUnavailable, isFullscreen, rememberFullscreen, requestBallersFullscreen, wantsFullscreen } from "./fullscreenPreference";

export default function BallersFullscreen() {
  const [resume, setResume] = useState(() => wantsFullscreen() && !isFullscreen());
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    let active = isFullscreen();
    let leaving = false;
    function onChange() {
      const next = isFullscreen();
      if (next || (active && !leaving && !document.hidden)) rememberFullscreen(next);
      if (next || active) setResume(false);
      if (next) setUnavailable(false);
      active = next;
    }
    function onHide() { leaving = true; }
    function onShow() {
      leaving = false;
      setResume(wantsFullscreen() && !isFullscreen());
    }
    function onKeyDown(event) {
      if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === "r") {
        rememberFullscreen(false);
        setResume(false);
      }
    }
    function onUnavailable() {
      rememberFullscreen(false);
      setResume(false);
      setUnavailable(true);
    }
    document.addEventListener("fullscreenchange", onChange);
    document.addEventListener("webkitfullscreenchange", onChange);
    window.addEventListener("pagehide", onHide);
    window.addEventListener("pageshow", onShow);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener(fullscreenUnavailable, onUnavailable);
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      document.removeEventListener("webkitfullscreenchange", onChange);
      window.removeEventListener("pagehide", onHide);
      window.removeEventListener("pageshow", onShow);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener(fullscreenUnavailable, onUnavailable);
    };
  }, []);

  if (!resume && !unavailable) return null;
  return <div className="bl-fullscreen-notice">
    {resume && <button type="button" onClick={requestBallersFullscreen}>Resume fullscreen</button>}
    {unavailable && <span role="status">Fullscreen is unavailable in this browser.</span>}
    <button type="button" onClick={() => {
      rememberFullscreen(false);
      setResume(false);
      setUnavailable(false);
    }}>{resume ? "Stay in browser" : "Dismiss"}</button>
  </div>;
}
