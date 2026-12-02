import { useEffect, useRef } from "react";

export default function useBallersDock(enabled, destination) {
  const dock = useRef(null);

  useEffect(() => {
    const element = dock.current;
    if (!enabled || !element) return;
    let lastY = Math.max(0, window.scrollY);
    let distance = 0;

    function show() { delete element.dataset.scrollHidden; }

    function scroll() {
      const y = Math.max(0, window.scrollY);
      const delta = y - lastY;
      lastY = y;
      if (y < 48) { distance = 0; show(); return; }
      if (delta === 0) return;
      distance = Math.sign(delta) === Math.sign(distance) ? distance + delta : delta;
      if (delta > 0 && distance > 28 && !element.querySelector(":focus-visible")
        && !element.querySelector("[data-dragging], [aria-expanded=true]")) element.dataset.scrollHidden = "";
      if (delta < 0 && distance < -76) show();
    }

    show();
    window.addEventListener("scroll", scroll, { passive: true });
    element.addEventListener("focusin", show);
    return () => {
      show();
      window.removeEventListener("scroll", scroll);
      element.removeEventListener("focusin", show);
    };
  }, [enabled, destination]);

  return dock;
}
