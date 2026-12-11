import { useEffect, useRef } from "react";

export default function ScrollGallery({ active, children }) {
  const stage = useRef(null);
  const pin = useRef(null);
  const viewport = useRef(null);

  useEffect(() => {
    if (!active) return;
    const scene = stage.current;
    const sticky = pin.current;
    const gallery = viewport.current;
    let frame = 0;
    let stickyTop = null;
    let vertical = 0;
    let horizontal = 0;

    function paint() {
      frame = 0;
      if (stickyTop === null || !vertical || !horizontal) return;
      const progress = (stickyTop - scene.getBoundingClientRect().top) / vertical;
      gallery.scrollLeft = Math.round(Math.min(1, Math.max(0, progress)) * horizontal);
    }

    function move() {
      if (stickyTop !== null && !frame) frame = requestAnimationFrame(paint);
    }

    function measure() {
      const style = getComputedStyle(sticky);
      stickyTop = style.position === "sticky" ? parseFloat(style.top) : null;
      vertical = scene.offsetHeight - sticky.offsetHeight;
      horizontal = gallery.scrollWidth - gallery.clientWidth;
      move();
    }

    const resize = new ResizeObserver(measure);
    resize.observe(scene);
    resize.observe(gallery.firstElementChild);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", move, { passive: true });
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    motion.addEventListener("change", measure);
    measure();
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      motion.removeEventListener("change", measure);
      window.removeEventListener("scroll", move);
    };
  }, [active]);

  return <div className="bl-editorial-news-scene" ref={stage} data-scroll-gallery={active || undefined}>
    <div className="bl-editorial-news-pin" ref={pin}>
      <div className="bl-editorial-news-viewport" ref={viewport}>{children}</div>
    </div>
  </div>;
}
