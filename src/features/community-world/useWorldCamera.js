import { useCallback, useLayoutEffect, useRef } from "react";
import { clamp, HEIGHT, SPAWN, WIDTH } from "./worldGeometry";
export default function useWorldCamera() {
  const viewport = useRef(null);
  const scene = useRef(null);
  const attachViewport = useCallback(node => { viewport.current = node; }, []);
  const attachScene = useCallback(node => { scene.current = node; }, []);
  const camera = useRef({ x: 0, y: 0, scale: 1, min: 1 });
  const pointers = useRef(new Map());
  const drag = useRef(null);
  const pinch = useRef(null);
  const follow = useRef(false);
  const bounds = useCallback(() => {
    const view = viewport.current;
    const map = scene.current;
    if (!view || !map) return;
    const a = camera.current;
    const width = WIDTH * a.scale, height = HEIGHT * a.scale;
    a.x = width > view.clientWidth ? clamp(a.x, view.clientWidth - width, 0) : (view.clientWidth - width) / 2;
    a.y = height > view.clientHeight ? clamp(a.y, view.clientHeight - height, 0) : (view.clientHeight - height) / 2;
    map.style.transform = `translate3d(${a.x}px, ${a.y}px, 0) scale(${a.scale})`;
  }, []);
  function center(point = SPAWN) {
    const view = viewport.current;
    if (!view) return;
    const a = camera.current;
    a.x = view.clientWidth * 0.5 - WIDTH * a.scale * point[0];
    a.y = view.clientHeight * 0.55 - HEIGHT * a.scale * point[1];
    bounds();
  }
  useLayoutEffect(() => {
    const view = viewport.current;
    if (!view) return;
    const observer = new ResizeObserver(() => {
      const { clientWidth: w, clientHeight: h } = view;
      if (!w || !h) return;
      const a = camera.current;
      a.min = Math.max(w / WIDTH, h / HEIGHT);
      a.scale = a.min * (w < 768 ? 1.1 : 1);
      a.x = (w - WIDTH * a.scale) / 2;
      a.y = (h - HEIGHT * a.scale) / 2;
      bounds();
    });
    observer.observe(view);
    return () => {
      observer.disconnect();
      };
  // The DOM refs are stable throughout the map mount.
  }, [bounds]);
  function adjust(factor, px, py) {
    const view = viewport.current;
    if (!view) return;
    follow.current = false;
    const a = camera.current;
    const next = clamp(a.scale * factor, a.min, a.min * 2.1);
    const rect = view.getBoundingClientRect();
    const x = px === undefined ? view.clientWidth / 2 : px - rect.left;
    const y = py === undefined ? view.clientHeight / 2 : py - rect.top;
    a.x = x - (x - a.x) * next / a.scale;
    a.y = y - (y - a.y) * next / a.scale;
    a.scale = next;
    bounds();
  }
  function pointerDown(event) {
    if (event.target.closest("button") || event.button !== 0) return;
    follow.current = false;
    const points = pointers.current;
    points.set(event.pointerId, [event.clientX, event.clientY]);
    viewport.current.setPointerCapture(event.pointerId);
    if (points.size === 2) {
      const [a,b] = [...points.values()];
      pinch.current = { distance: Math.hypot(a[0] - b[0], a[1] - b[1]), scale: camera.current.scale,
        x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, ox: camera.current.x, oy: camera.current.y };
      drag.current = null;
    } else if (points.size === 1) {
      drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, ox: camera.current.x, oy: camera.current.y };
    }
  }
  function pointerMove(event) {
    const points = pointers.current;
    if (!points.has(event.pointerId)) return;
    points.set(event.pointerId, [event.clientX, event.clientY]);
    const d = drag.current, p = pinch.current, a = camera.current;
    if (p && points.size === 2 && p.distance > 0) {
      const [u,v] = [...points.values()];
      const next = clamp(p.scale * Math.hypot(u[0] - v[0], u[1] - v[1]) / p.distance, a.min, a.min * 2.1);
      a.x = (u[0] + v[0]) / 2 - (p.x - p.ox) * next / p.scale;
      a.y = (u[1] + v[1]) / 2 - (p.y - p.oy) * next / p.scale;
      a.scale = next;
      bounds();
    } else if (d?.id === event.pointerId) {
      a.x = d.ox + event.clientX - d.x;
      a.y = d.oy + event.clientY - d.y;
      bounds();
    }
  }
  function pointerUp(event) {
    const points = pointers.current;
    points.delete(event.pointerId);
    pinch.current = null;
    drag.current = null;
    if (points.size === 1) {
      const [id, p] = [...points.entries()][0];
      drag.current = { id, x: p[0], y: p[1], ox: camera.current.x, oy: camera.current.y };
    }
  }
  function panKey(event) {
    if (event.target.closest("button")) return;
    const keys = { ArrowLeft: [100,0], ArrowRight: [-100,0], ArrowUp: [0,100], ArrowDown: [0,-100] };
    if (keys[event.key]) {
      event.preventDefault();
      follow.current = false;
      camera.current.x += keys[event.key][0];
      camera.current.y += keys[event.key][1];
      bounds();
    } else if (["+", "="].includes(event.key)) { event.preventDefault(); adjust(1.2); }
    else if (event.key === "-") { event.preventDefault(); adjust(0.83); }
  }
  function track(point) {
    if (!follow.current || !viewport.current) return;
    const a = camera.current, v = viewport.current;
    const x = a.x + point[0] * WIDTH * a.scale, y = a.y + point[1] * HEIGHT * a.scale;
    if (x < v.clientWidth * 0.19 || x > v.clientWidth * 0.81 || y < v.clientHeight * 0.18 || y > v.clientHeight * 0.8) {
      a.x += (v.clientWidth * 0.5 - x) * 0.1;
      a.y += (v.clientHeight * 0.55 - y) * 0.1;
      bounds();
    }
  }
  return {
    attachViewport, attachScene, center, adjust, track, startFollow: () => { follow.current = true; },
    handlers: { onPointerDown: pointerDown, onPointerMove: pointerMove, onPointerUp: pointerUp,
      onPointerCancel: pointerUp, onWheel: event => adjust(event.deltaY < 0 ? 1.12 : 0.89, event.clientX, event.clientY),
      onDoubleClick: event => { if (!event.target.closest("button")) adjust(1.3, event.clientX, event.clientY); },
      onKeyDown: panKey },
  };
}
