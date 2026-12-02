import { useEffect, useRef } from "react";
import useBallersMobile from "./useBallersMobile";

export default function BallersAtmosphere() {
  const mobile = useBallersMobile();
  const surface = useRef(null);

  useEffect(() => {
    if (!mobile) return;
    const layer = surface.current;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    let x = 0, y = 0, frame = 0, elapsed = 0, companion = null, lastCompanion = null;

    function point(event) {
      x = (event.clientX / window.innerWidth - .5) * 12;
      y = (event.clientY / window.innerHeight - .5) * 12;
    }

    function draw(time) {
      frame = requestAnimationFrame(draw);
      if (time - elapsed < 45) return;
      elapsed = time;
      if (!companion?.isConnected) companion = document.querySelector(".gg-companion-token");
      const box = companion?.getBoundingClientRect();
      const position = box && { x: box.left, y: box.top };
      const driftX = position && lastCompanion ? Math.max(-8, Math.min(8, (position.x - lastCompanion.x) / 2)) : 0;
      const driftY = position && lastCompanion ? Math.max(-8, Math.min(8, (position.y - lastCompanion.y) / 2)) : 0;
      lastCompanion = position;
      const transform = `translate3d(${(x + driftX).toFixed(1)}px, ${(y + driftY).toFixed(1)}px, 0)`;
      if (layer.style.transform !== transform) layer.style.transform = transform;
    }

    function sync() {
      cancelAnimationFrame(frame);
      if (motion.matches || document.hidden) { layer.style.transform = ""; return; }
      frame = requestAnimationFrame(draw);
    }

    window.addEventListener("pointermove", point, { passive: true });
    document.addEventListener("visibilitychange", sync);
    motion.addEventListener("change", sync);
    sync();
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", point);
      document.removeEventListener("visibilitychange", sync);
      motion.removeEventListener("change", sync);
    };
  }, [mobile]);

  return mobile ? <div className="ballers-atmosphere" aria-hidden="true"><div ref={surface} /></div> : null;
}
