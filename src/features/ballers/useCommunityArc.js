import { useCallback, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";

const glideMs = 115;
const maxGlide = .38;
const edgeTravel = .14;
const springRate = .024;
const restrict = (value, min, max) => Math.max(min, Math.min(max, value));

function followFinger(drag, dx, step, time) {
  const position = drag.origin - dx / step;
  const elapsed = time - drag.sample.time;
  if (position !== drag.sample.position && elapsed > 0) {
    const speed = (position - drag.sample.position) / Math.max(elapsed, 12);
    drag.velocity = elapsed < 75 ? .75 * speed + .25 * drag.velocity : speed;
    drag.sample = { position, time };
  }
  return position;
}
const motionQuery = "(prefers-reduced-motion: no-preference)";

function watchMotion(change) {
  const query = window.matchMedia(motionQuery);
  query.addEventListener("change", change);
  return () => query.removeEventListener("change", change);
}

const motionAllowed = () => window.matchMedia(motionQuery).matches;
const horizontal = (dx, dy) => Math.abs(dx) >= 8 && Math.abs(dx) >= Math.abs(dy) * 1.25;

export default function useCommunityArc({ enabled, active, initial, count, track, renderArc }) {
  const animated = useSyncExternalStore(watchMotion, motionAllowed);
  const [current, setCurrent] = useState(initial);
  const [settled, setSettled] = useState(initial);
  const [moving, setMoving] = useState(false);
  const [size, setSize] = useState(null);
  const live = useRef(initial);
  const nearest = useRef(initial);
  const getPosition = useCallback(() => live.current, []);
  const frame = useRef(0);
  const queued = useRef(initial);
  const destination = useRef(null);
  const gesture = useRef(null);
  const dragged = useRef(false);

  const clamp = value => restrict(value, 0, count - 1);

  function resistEdge(value) {
    const edge = clamp(value);
    const overflow = value - edge;
    return edge + edgeTravel * overflow / (edgeTravel + Math.abs(overflow));
  }
  function paint(value) {
    live.current = value;
    renderArc.current?.(value);
    const next = Math.round(clamp(value));
    if (next !== nearest.current) {
      nearest.current = next;
      setCurrent(next);
    }
  }

  useLayoutEffect(() => {
    const rail = track.current;
    if (!enabled || !rail) return;
    const backdrop = rail.closest("[data-mobile-room]")?.querySelector(".bl-arena");
    function measure() {
      const { clientWidth: width, clientHeight: height } = rail;
      const headroom = Math.max(0, (backdrop?.clientHeight ?? height) - height);
      if (width && height) setSize(current =>
        current?.width === width && current.height === height && current.headroom === headroom ? current : { width, height, headroom });
    }
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(rail);
    if (backdrop) observer.observe(backdrop);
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

  function snap(index, complete, velocity = 0) {
    cancelAnimationFrame(frame.current);
    frame.current = 0;
    const target = clamp(index);
    const start = live.current;
    function finishSnap() {
      destination.current = null;
      paint(target);
      setSettled(target);
      setMoving(false);
      complete?.();
    }
    if (start === target || !animated) {
      finishSnap();
      return;
    }
    destination.current = target;
    setMoving(true);
    const offset = start - target;
    // A critically damped spring carries release speed toward the snap point without bounce.
    const speed = restrict(-Math.sign(offset) * velocity, 0, springRate * Math.abs(offset));
    const drift = springRate * offset - Math.sign(offset) * speed;
    const started = performance.now();
    function animate(now) {
      const time = Math.max(0, now - started);
      const remaining = (offset + drift * time) * Math.exp(-springRate * time);
      if (Math.abs(remaining) > .001) {
        paint(target + remaining);
        frame.current = requestAnimationFrame(animate);
      } else {
        frame.current = 0;
        finishSnap();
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
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      const released = event.type === "pointerup";
      if (drag.origin == null && (!released || !horizontal(dx, dy))) return;
      dragged.current = true;
      const time = event.timeStamp;
      const final = drag.origin != null && released
        ? followFinger(drag, dx, step, time)
        : drag.origin == null ? live.current - dx / step : queued.current;
      const velocity = released && drag.sample ? drag.velocity * Math.max(0, 1 - (time - drag.sample.time) / 80) : 0;
      const glide = animated ? restrict(velocity * glideMs, -maxGlide, maxGlide) : 0;
      paint(resistEdge(final));
      snap(Math.round(final + glide), undefined, velocity);
    }

    return {
      onPointerDown(event) {
        if (!event.isPrimary || event.button !== 0) return;
        dragged.current = false;
        gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp, velocity: 0 };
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
          if (!horizontal(dx, dy)) return;
          cancelAnimationFrame(frame.current);
          frame.current = 0;
          destination.current = null;
          drag.origin = live.current;
          drag.sample = { position: drag.origin, time: drag.time };
          dragged.current = true;
          setMoving(true);
          event.currentTarget.setPointerCapture(event.pointerId);
        }
        queued.current = followFinger(drag, dx, step, event.timeStamp);
        if (!frame.current) frame.current = requestAnimationFrame(() => {
          frame.current = 0;
          paint(resistEdge(queued.current));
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
    size, current: clamp(current), settled: clamp(settled), moving, getPosition, snap, bind,
    isCentered: index => live.current === index && destination.current == null,
    getTarget: () => destination.current ?? Math.round(live.current),
  };
}
