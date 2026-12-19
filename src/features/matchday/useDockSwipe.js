import { useEffect, useEffectEvent } from "react";
import { isHorizontalScroller } from "../../lib/horizontalScroller";

const noSwipe = "input, textarea, select, form, video, audio, [contenteditable]:not([contenteditable=false]), [role=slider], [data-no-tab-swipe], [inert], [role=dialog]:not([data-dock-swipe]), dialog, .bl-ranking-filters, .bl-ranking-options, .bl-matches-tools, .mc-bottom-sheet";

export default function useDockSwipe(enabled, tabs, active, onNavigate) {
  const currentTab = useEffectEvent(() => active);
  const navigate = useEffectEvent(onNavigate);

  useEffect(() => {
    if (!enabled) return;
    let gesture;

    function reset() {
      gesture = null;
      document.removeEventListener("touchmove", move, true);
    }

    function start(event) {
      reset();
      if (event.touches.length !== 1 || !(event.target instanceof Element)) return;
      const touch = event.touches[0];
      const surface = event.target.closest("[data-dock-swipe]");
      const width = document.documentElement.clientWidth;
      if (!surface || event.target.closest(noSwipe) || touch.clientX < 22 || touch.clientX > width - 22) return;
      const index = tabs.indexOf(currentTab());
      if (index < 0 || isHorizontalScroller(event.target, surface)) return;
      gesture = { id: touch.identifier, x: touch.clientX, y: touch.clientY, index, width, locked: false };
      document.addEventListener("touchmove", move, { capture: true, passive: false });
    }

    function move(event) {
      if (event.touches.length !== 1 || event.touches[0].identifier !== gesture?.id) return reset();
      const touch = event.touches[0];
      const x = Math.abs(touch.clientX - gesture.x);
      const y = Math.abs(touch.clientY - gesture.y);
      if (!gesture.locked) {
        if (y > 10 && y >= x) return reset();
        if (x < 12 || x < y * 1.35) return;
        gesture.locked = true;
      }
      if (event.cancelable) event.preventDefault();
      else reset();
    }

    function end(event) {
      const finished = gesture;
      reset();
      if (!finished?.locked || currentTab() !== tabs[finished.index]) return;
      const touch = Array.from(event.changedTouches).find(item => item.identifier === finished.id);
      if (!touch) return;
      const x = touch.clientX - finished.x;
      const y = touch.clientY - finished.y;
      if (Math.abs(x) < Math.max(42, finished.width * .11) || Math.abs(x) < Math.abs(y) * 1.4) return;
      const destination = tabs[finished.index + (x < 0 ? 1 : -1)];
      if (destination) navigate(destination);
    }

    document.addEventListener("touchstart", start, { capture: true, passive: true });
    document.addEventListener("touchend", end, { capture: true, passive: true });
    document.addEventListener("touchcancel", reset, true);
    return () => {
      reset();
      document.removeEventListener("touchstart", start, true);
      document.removeEventListener("touchend", end, true);
      document.removeEventListener("touchcancel", reset, true);
    };
  }, [enabled, tabs]);
}
