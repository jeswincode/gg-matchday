import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import BallersIcon from "../ballers/BallersIcon";
import { ALL_STARS_BALL_DOM_FILTER, ALL_STARS_BALL_LARGE, allStarsBallFilter, isGoldBallTheme, watchAllStarsBallTheme } from "../companion/allStarsBall";
import { clamp, smooth } from "./wrappedAnimation";
import { dragRotation, drawWrappedGlobe, faceRotation, globeTextures, interpolateRotation, nearestWrappedFace, projectWrappedGlobe, wrappedFaceAtPoint } from "./wrappedGlobe";
import "./wrapped-physical-globe.css";
import "./wrapped-keepsake.css";

const fullSize = ({ width, height }) => Math.max(width * 1.32, height * .68);
const overviewSize = ({ width, height }) => Math.min(width * .46, height * .30);
const dimensions = (size, zoom) => ({
  radius: overviewSize(size) + (fullSize(size) - overviewSize(size)) * zoom,
  x: size.width / 2,
  y: size.height * (.48 + zoom * .02),
});

// Each white hexagon always owns the same print. Both the artwork and the
// labels are projected using the same world-space quaternion and camera.
function FacePrint({ face, communityName, opening, year }) {
  return <article className="bl-keepsake-print" data-opening={opening || undefined}
    data-long-value={face.value.length > 10 || undefined}>
    <p className="bl-keepsake-eyebrow">{opening ? "A SEASON TO REMEMBER" : face.eyebrow}</p>
    <h2>{face.value}</h2>
    <p className="bl-keepsake-print-title">{opening ? "OUR SEASON" : face.title}</p>
    {opening && <p className="bl-keepsake-edition">{communityName} · {year}</p>}
    <p className="bl-keepsake-detail">{face.detail}</p>
  </article>;
}

export default function WrappedKeepsake({ faces, initialFace = 0, mode = "summary", reduced, communityName, preview, year=2026,
  onOpen, onContinue, onSelected, openingReplay = false, arrival = false, initialZoom = 0, onZoom, onReplayFull }) {
  const opening = mode === "opening";
  const [index, setIndex] = useState(initialFace);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const canvas = useRef(null);
  const stage = useRef(null);
  const labels = useRef([]);
  const rotation = useRef(faceRotation(initialFace));
  const zoom = useRef(opening || arrival ? 1 : initialZoom);
  const animation = useRef(null);
  const gesture = useRef(null);
  const pointers = useRef(new Map());
  const wheelTimer = useRef(null);
  const gestureFrame = useRef(null);
  const textures = useRef(null);
  const size = useRef({ width: 0, height: 0 });
  const projection = useRef(null);
  const indices = faces.map(face => face.faceIndex);
  const selected = faces.find(face => face.faceIndex === index) || faces[0];
  const busyRef = useRef(false);
  const alive = useRef(true);

  function redraw() {
    const ctx = canvas.current?.getContext("2d");
    const viewport = size.current;
    if (!ctx || !viewport.width || !viewport.height) return;
    const view = dimensions(viewport, zoom.current);
    const projected = projectWrappedGlobe(viewport, rotation.current, view);
    projection.current = projected;
    drawWrappedGlobe(ctx, viewport, rotation.current, textures.current, projected, isGoldBallTheme());
    stage.current?.style.setProperty("--print-size", Math.max(52, view.radius * .58) + "px");
    stage.current?.setAttribute("data-zoom", zoom.current.toFixed(3));
    stage.current?.parentElement?.toggleAttribute("data-surface", !opening && zoom.current >= .58);
    for (const face of faces) {
      const node = labels.current[face.faceIndex];
      if (!node) continue;
      const p = projected.faces[face.faceIndex];
      node.toggleAttribute("data-visible", p.visible);
      if (!p.visible) continue;
      node.style.clipPath = "polygon(" + p.points.map(([x,y]) => x.toFixed(2)+"px "+y.toFixed(2)+"px").join(",") + ")";
      // Canvas centre can move; the projection's translation is relative
      // to that centre, while the DOM starts at the stage centre.
      const m = p.matrix.slice();
      m[4] += projected.x - viewport.width / 2;
      m[5] += projected.y - viewport.height / 2;
      node.firstElementChild.style.transform = "matrix(" + m.map(value => value.toFixed(5)).join(",") + ")";
    }
  }
  const drawLatest = useEffectEvent(redraw);
  function queueGestureDraw() {
    if (gestureFrame.current !== null) return;
    gestureFrame.current = requestAnimationFrame(() => {
      gestureFrame.current = null;
      if (alive.current) redraw();
    });
  }

  function setBusyState(value) { busyRef.current = value; setBusy(value); }
  function animateTo(face, nextZoom, duration, complete) {
    cancelAnimationFrame(animation.current);
    cancelAnimationFrame(gestureFrame.current);gestureFrame.current=null;
    const start = rotation.current, destination = faceRotation(face);
    const startZoom = zoom.current;
    if (reduced || duration === 0) {
      rotation.current = destination; zoom.current = nextZoom; redraw();
      stage.current?.removeAttribute("data-rotating"); complete?.(); return;
    }
    stage.current?.setAttribute("data-rotating", "");
    let from;
    function frame(now) {
      if (!alive.current) return;
      from ??= now;
      const progress = clamp((now - from) / duration);
      const t = smooth(progress);
      rotation.current = interpolateRotation(start, destination, t);
      zoom.current = startZoom + (nextZoom - startZoom) * t;
      redraw();
      if (progress < 1) animation.current = requestAnimationFrame(frame);
      else {
        animation.current = null;
        stage.current?.removeAttribute("data-rotating");
        complete?.();
      }
    }
    animation.current = requestAnimationFrame(frame);
  }

  function choose(face) { setIndex(face); onSelected?.(face); }
  function select(face) {
    if (busyRef.current) return;
    choose(face); animateTo(face, zoom.current, 470);
  }
  function enter(face) {
    if (busyRef.current || opening) return;
    const target = faces.find(item => item.faceIndex === face);
    if (!target) return;
    setBusyState(true);
    choose(face);
    animateTo(face, 1, 600, () => onOpen(target));
  }
  function continueOpening() {
    if (busyRef.current) return;
    setBusyState(true);
    if (openingReplay) { onContinue(); return; }
    // A short physical push forward through the 2026 edition mark into
    // the first animated chapter, not another swipeable slide.
    animateTo(0, 2.5, 560, onContinue);
  }

  const arrive = useEffectEvent(() => {
    if (opening) return;
    if (arrival) {
      setBusyState(true);
      animateTo(index, initialZoom, 950, () => setBusyState(false));
    }
  });
  const openAfterHold = useEffectEvent(continueOpening);
  useLayoutEffect(() => {
    alive.current = true;
    const activePointers = pointers.current;
    const node = canvas.current;
    const context = node.getContext("2d");
    if (!context) return undefined;
    function resize() {
      const { width,height } = node.getBoundingClientRect();
      if (!width || !height) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      size.current = { width,height };
      node.width = Math.round(width*dpr); node.height = Math.round(height*dpr);
      context.setTransform(dpr,0,0,dpr,0,0);
      drawLatest();
    }
    const observer = new ResizeObserver(resize);
    observer.observe(node);
    const image = new Image();
    const refreshTexture = () => {
      if (!alive.current) return;
      const gold = isGoldBallTheme();
      textures.current = image.complete && image.naturalWidth
        ? globeTextures(context, image, allStarsBallFilter(gold), gold) : null;
      drawLatest();
    };
    image.onload = refreshTexture;
    image.src = ALL_STARS_BALL_LARGE;
    const unwatchTheme = watchAllStarsBallTheme(refreshTexture);
    resize();
    arrive();
    return () => { alive.current=false; image.onload=null; unwatchTheme(); observer.disconnect(); cancelAnimationFrame(animation.current); clearTimeout(wheelTimer.current); cancelAnimationFrame(gestureFrame.current); gestureFrame.current=null; activePointers.clear(); };
  }, []);
  useEffect(() => {
    if (!opening || openingReplay) return undefined;
    let remaining = 1800;
    let started = performance.now();
    let timer;
    const schedule = () => { started = performance.now(); timer = setTimeout(openAfterHold, Math.max(0,remaining)); };
    function visibility() {
      clearTimeout(timer);
      if (document.hidden) remaining -= performance.now()-started;
      else schedule();
    }
    if (!document.hidden) schedule();
    document.addEventListener("visibilitychange",visibility);
    return () => { clearTimeout(timer); document.removeEventListener("visibilitychange",visibility); };
  }, [opening,openingReplay]);

  function move(step) {
    const active = indices.indexOf(index);
    select(indices[(active + step + indices.length) % indices.length]);
  }
  const keys = useEffectEvent(event => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || (event.target?.closest("button") && ["Enter"," "].includes(event.key))) return;
    if (opening && (event.key === "Enter" || event.key === "ArrowRight" || event.key === " ")) {
      event.preventDefault(); continueOpening(); return;
    }
    if (!opening && ["+", "=", "-", "0"].includes(event.key)) {
      event.preventDefault();
      changeZoom(event.key === "0" ? 0 : zoom.current + (event.key === "-" ? -.3 : .3));
      return;
    }
    if (!opening && ["ArrowRight","ArrowLeft","ArrowUp","ArrowDown","Enter"," "].includes(event.key)) {
      event.preventDefault();
      if (event.key === "Enter" || event.key === " ") enter(index);
      else move(["ArrowRight","ArrowDown"].includes(event.key) ? 1 : -1);
    }
  });
  useEffect(() => { document.addEventListener("keydown",keys); return () => document.removeEventListener("keydown",keys); }, []);

  // Pinching changes the real camera radius; it never scales a screenshot.
  // Rotation, projected label clips and hit testing all share that camera.
  function pinchSnapshot() {
    const [a,b] = [...pointers.current.values()];
    return a && b ? { distance:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)), x:(a.x+b.x)/2,y:(a.y+b.y)/2 } : null;
  }
  function spin(dx,dy) {
    const radius = dimensions(size.current,zoom.current).radius;
    rotation.current = dragRotation(rotation.current,dx,dy,Math.max(size.current.width,radius*2));
  }
  function changeZoom(value) {
    if (opening || busyRef.current) return;
    cancelAnimationFrame(animation.current);
    zoom.current = clamp(value);
    redraw();
    onZoom?.(zoom.current);
    // While a wheel or key is adjusting zoom, keep the current orientation.
    // The next drag finishes by settling onto the nearest populated panel.
    stage.current?.removeAttribute("data-rotating");
  }
  const wheel = useEffectEvent(event => {
    if (opening || busyRef.current) return;
    event.preventDefault();
    changeZoom(zoom.current - event.deltaY * (event.deltaMode === 1 ? .035 : .0015));
    clearTimeout(wheelTimer.current);
    wheelTimer.current = setTimeout(() => {
      if (pointers.current.size === 0 && !busyRef.current) select(nearestWrappedFace(rotation.current,indices,index));
    },180);
  });
  useEffect(() => {
    const node = stage.current;
    node?.addEventListener("wheel",wheel,{passive:false});
    return () => node?.removeEventListener("wheel",wheel);
  }, []);

  function onHold(event) {
    if (busyRef.current || event.button !== 0 || event.target.closest("button") || (opening && !event.isPrimary)) return;
    if (!opening) {
      cancelAnimationFrame(animation.current);
      clearTimeout(wheelTimer.current);
    }
    if (pointers.current.size >= 2) return;
    pointers.current.set(event.pointerId,{ x:event.clientX,y:event.clientY });
    event.currentTarget.setPointerCapture(event.pointerId);
    if (pointers.current.size === 1) {
      gesture.current = { x:event.clientX,y:event.clientY,lastX:event.clientX,lastY:event.clientY,moved:false,pinched:false };
    } else {
      const start = pinchSnapshot();
      gesture.current = { moved:true,pinched:true,pinch:start,lastCenterX:start.x,lastCenterY:start.y,pinchRadius:dimensions(size.current,zoom.current).radius };
      setDragging(true);
      stage.current?.setAttribute("data-rotating","");
    }
  }
  function onDrag(event) {
    const start = gesture.current;
    if (!start || !pointers.current.has(event.pointerId) || opening || busyRef.current) return;
    pointers.current.set(event.pointerId,{ x:event.clientX,y:event.clientY });
    if (pointers.current.size === 2) {
      const next = pinchSnapshot();
      if (!start.pinch || !next) return;
      const viewport = size.current;
      const minimum = overviewSize(viewport), maximum = fullSize(viewport);
      zoom.current = clamp((start.pinchRadius * next.distance / start.pinch.distance-minimum)/Math.max(1,maximum-minimum));
      if (!reduced) spin(next.x-start.lastCenterX,next.y-start.lastCenterY);
      start.lastCenterX=next.x;start.lastCenterY=next.y;
      queueGestureDraw();
      return;
    }
    if (!start.moved) {
      if (Math.hypot(event.clientX-start.x,event.clientY-start.y)<8) return;
      start.moved=true;setDragging(true);
      stage.current?.setAttribute("data-rotating","");
    }
    spin(event.clientX-start.lastX,event.clientY-start.lastY);
    start.lastX=event.clientX;start.lastY=event.clientY;
    if (!reduced) queueGestureDraw();
  }
  function release(event,cancelled=false) {
    const start=gesture.current;
    if (!start || !pointers.current.has(event.pointerId)) return;
    pointers.current.delete(event.pointerId);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    if (pointers.current.size) {
      const [{x,y}]=[...pointers.current.values()];
      gesture.current={x,y,lastX:x,lastY:y,moved:true,pinched:true};
      return;
    }
    gesture.current=null;
    setDragging(false);
    if (start.pinched) onZoom?.(zoom.current);
    if (opening) {
      if (!cancelled && Math.hypot(event.clientX-start.x,event.clientY-start.y)<8) continueOpening();
      return;
    }
    if (!cancelled && !start.moved && !start.pinched && Math.hypot(event.clientX-start.x,event.clientY-start.y)<8) {
      const bounds=event.currentTarget.getBoundingClientRect();
      const hit=projection.current && wrappedFaceAtPoint(projection.current,event.clientX-bounds.left,event.clientY-bounds.top,indices);
      if (hit != null) enter(hit);
      else select(index);
      return;
    }
    if (!cancelled && start.moved && !start.pinched) spin(event.clientX-start.lastX,event.clientY-start.lastY);
    select(nearestWrappedFace(rotation.current,indices,index));
  }

  return <div className="bl-wrapped-keepsake" data-mode={mode} data-busy={busy||undefined} data-opening-replay={openingReplay||undefined}>
    <div className="bl-keepsake-stage bl-wrapped-physical-stage" ref={stage} data-dragging={dragging||undefined}
      tabIndex={0} aria-label={opening ? `${year} season keepsake opening` : "Rotate the physical Wrapped football, pinch to zoom, then open a highlight"}
      onPointerDown={onHold} onPointerMove={onDrag} onPointerUp={release}
      onPointerCancel={event=>release(event,true)} onLostPointerCapture={event=>release(event,true)}>
      <canvas className="bl-keepsake-canvas" ref={canvas} aria-hidden="true"/>
      {opening && !openingReplay && !reduced && <img aria-hidden="true" className="bl-wrapped-arrival-ball"
        src={ALL_STARS_BALL_LARGE} alt="" draggable={false} style={{filter:ALL_STARS_BALL_DOM_FILTER}}/>}
      <div className="bl-wrapped-faces">
        {faces.map(face=><div className="bl-wrapped-face bl-keepsake-face" key={face.faceIndex}
          ref={node=>{labels.current[face.faceIndex]=node;}}
          data-face-index={face.faceIndex} data-active={index===face.faceIndex||undefined}
          aria-hidden={index!==face.faceIndex||undefined}>
          <div className="bl-wrapped-face-content"><FacePrint face={face} communityName={communityName} opening={face.faceIndex===0} year={year}/></div>
        </div>)}
      </div>
    </div>
    {!opening && <div className="bl-keepsake-heading"><p>{preview ? "ADMIN PREVIEW" : communityName}</p><h2>Your season keepsake</h2>
      <span>Spin in any direction · Pinch to zoom</span></div>}
    {opening ? <button type="button" className="bl-keepsake-opening-action" disabled={busy} onClick={continueOpening}>
      {openingReplay ? "Back to keepsake" : "Continue"}</button> :
      <div className="bl-keepsake-footer">
        <p aria-live="polite">{selected.title} · {selected.value}</p>
        <span>Tap a highlight to relive it</span><span className="bl-keepsake-zoom-hint">Drag the surface · Pinch inward to zoom out</span>
        {onReplayFull && <button type="button" className="bl-keepsake-replay-full" disabled={busy} onClick={onReplayFull}>↶ Replay full highlights</button>}
        <div className="bl-keepsake-controls" aria-label="Keepsake controls">
          <button type="button" aria-label="Previous keepsake highlight" disabled={busy} onClick={()=>move(-1)}><BallersIcon name="left"/></button>
          <button type="button" aria-label={"Open "+selected.title} disabled={busy} onClick={()=>enter(index)}>Open highlight</button>
          <button type="button" aria-label="Next keepsake highlight" disabled={busy} onClick={()=>move(1)}><BallersIcon name="right"/></button>
          <button type="button" aria-label="Zoom in on keepsake" disabled={busy} onClick={()=>changeZoom(zoom.current+.3)}>+</button>
          <button type="button" aria-label="Zoom out of keepsake" disabled={busy} onClick={()=>changeZoom(zoom.current-.3)}>−</button>
        </div>
      </div>}
  </div>;
}
