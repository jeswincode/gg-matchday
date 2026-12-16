import { useLayoutEffect, useRef, useState } from "react";

const settleDuration = 180;
const reducedMotion = "(prefers-reduced-motion: reduce)";

export default function useCommunityArc({ enabled, active, initial, count, track }) {
  const [position, setPosition] = useState(initial);
  const [size, setSize] = useState(null);
  const live = useRef(initial);
  const frame = useRef(0);
  const queued = useRef(initial);
  const destination = useRef(null);
  const gesture = useRef(null);
  const dragged = useRef(false);

  const clamp = value => Math.max(0, Math.min(count - 1, value));
  function paint(value) {
    live.current = value;
    setPosition(value);
  }

  useLayoutEffect(() => {
    const rail = track.current;
    if (!enabled || !rail) return;
    function measure() {
      const { clientWidth: width, clientHeight: height } = rail;
      if (width && height) setSize(current =>
        current?.width === width && current.height === height ? current : { width, height });
    }
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(rail);
    return () => observer.disconnect();
  }, [enabled, track]);

  useLayoutEffect(() => {
    if (!enabled || !active) return;
    return () => {
      cancelAnimationFrame(frame.current);
      frame.current = 0;
      gesture.current = null;
      destination.current = null;
      dragged.current = false;
    };
  }, [enabled, active]);

  function snap(index, complete) {
    cancelAnimationFrame(frame.current);
    frame.current = 0;
    const target = clamp(index);
    const start = live.current;
    destination.current = null;
    if (start === target || matchMedia(reducedMotion).matches) {
      paint(target);
      complete?.();
      return;
    }
    destination.current = target;
    const started = performance.now();
    function animate(now) {
      const time = Math.min(1, (now - started) / settleDuration);
      if (time < 1) {
        paint(start + (target - start) * (1 - (1 - time) ** 3));
        frame.current = requestAnimationFrame(animate);
      } else {
        frame.current = 0;
        destination.current = null;
        paint(target);
        complete?.();
      }
    }
    frame.current = requestAnimationFrame(animate);
  }

  function bind(step) {
    if (!enabled || !active || !step) return {};
    function finish(event) {
      const drag = gesture.current;
      if (!drag || drag.id !== event.pointerId) return;
      gesture.current = null;
      if (drag.origin == null) return;
      paint(queued.current);
      snap(Math.round(queued.current));
    }

    return {
      onPointerDown(event) {
        if (!event.isPrimary || event.button !== 0) return;
        dragged.current = false;
        gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
      },
      onPointerMove(event) {
        const drag = gesture.current;
        if (!drag || drag.id !== event.pointerId) return;
        const dx = event.clientX - drag.x;
        const dy = event.clientY - drag.y;
        if (drag.origin == null) {
          if (Math.abs(dy) > 8 && Math.abs(dy) >= Math.abs(dx)) {
            gesture.current = null;
            return;
          }
          if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy) * 1.25) return;
          cancelAnimationFrame(frame.current);
          frame.current = 0;
          destination.current = null;
          drag.origin = live.current;
          dragged.current = true;
          event.currentTarget.setPointerCapture(event.pointerId);
        }
        queued.current = clamp(drag.origin - dx / step);
        if (!frame.current) frame.current = requestAnimationFrame(() => {
          frame.current = 0;
          paint(queued.current);
        });
      },
      onPointerUp: finish,
      onPointerCancel: finish,
      onLostPointerCapture(event) {
        if (event.target === event.currentTarget) finish(event);
      },
      onPointerLeave(event) {
        if (gesture.current?.origin == null && event.pointerType === "mouse") gesture.current = null;
      },
      onClickCapture(event) {
        if (!dragged.current || event.detail === 0) return;
        event.preventDefault();
        event.stopPropagation();
      },
    };
  }

  return {
    size, position: clamp(position), snap, bind,
    isCentered: index => live.current === index && destination.current == null,
    getTarget: () => destination.current ?? Math.round(live.current),
  };
}
