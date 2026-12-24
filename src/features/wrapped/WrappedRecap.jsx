import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import BallersIcon from "../ballers/BallersIcon";
import { ALL_STARS_BALL_FILTER, ALL_STARS_BALL_LARGE } from "../companion/allStarsBall";
import { clamp, smooth } from "./wrappedAnimation";
import { dragRotation, drawWrappedGlobe, faceRotation, globeTextures, interpolateRotation, nearestWrappedSlide, projectWrappedGlobe } from "./wrappedGlobe";
import { createWrappedShareCard, downloadWrappedCard } from "./wrappedShare";
import WrappedStorySlide from "./WrappedStorySlide";
import "./wrapped-physical-globe.css";

const number = value => String(value).padStart(2, "0");

export default function WrappedRecap({ data, communityName, reduced, shareTarget }) {
  const slides = data.slides;
  const [index, setIndex] = useState(0);
  const [visited, setVisited] = useState(() => new Set([0]));
  const [dragging, setDragging] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [shareStatus, setShareStatus] = useState("");
  const canvas = useRef(null);
  const stage = useRef(null);
  const faceNodes = useRef([]);
  const rotation = useRef(faceRotation(0));
  const animation = useRef(null);
  const gesture = useRef(null);
  const textureImage = useRef(null);
  const textures = useRef(null);
  const viewport = useRef({ width: 0, height: 0 });
  const slide = slides[index];

  function redraw() {
    const node = canvas.current;
    const ctx = node?.getContext("2d");
    const size = viewport.current;
    if (!ctx || !(size.width > 0 && size.height > 0)) return;
    const projection = projectWrappedGlobe(size, rotation.current);
    drawWrappedGlobe(ctx, size, rotation.current, textures.current, projection);
    // Twenty permanent editorial labels, attached to the tangent plane of
    // their own hexagon. Reuse the canvas projection, rotate/foreshorten the
    // same DOM content and clip to the actual curved visible face. No
    // unmounting, rasterized text or viewport-fixed swapping during a drag.
    faceNodes.current.forEach((faceNode, i) => {
      if (!faceNode) return;
      const face = projection.faces[i];
      faceNode.toggleAttribute("data-visible", face.visible);
      if (!face.visible) return;
      faceNode.style.clipPath = "polygon(" + face.points.map(([x, y]) => x.toFixed(2) + "px " + y.toFixed(2) + "px").join(",") + ")";
      faceNode.firstElementChild.style.transform = "matrix(" + face.matrix.map(value => value.toFixed(5)).join(",") + ")";
    });
  }

  function rotating(value) {
    stage.current?.toggleAttribute("data-rotating", value);
  }

  function settle(target) {
    cancelAnimationFrame(animation.current);
    const destination = faceRotation(target);
    const start = rotation.current;
    if (reduced) {
      rotation.current = destination;
      redraw();
      rotating(false);
      return;
    }
    rotating(true);
    let first;
    const tick = now => {
      first ??= now;
      const progress = clamp((now - first) / 440);
      rotation.current = interpolateRotation(start, destination, smooth(progress));
      redraw();
      if (progress < 1) animation.current = requestAnimationFrame(tick);
      else {
        animation.current = null;
        rotating(false);
      }
    };
    animation.current = requestAnimationFrame(tick);
  }

  const drawLatest = useEffectEvent(redraw);
  useLayoutEffect(() => {
    const node = canvas.current;
    const context = node.getContext("2d");
    if (!context) return;
    let alive = true;
    function fitFaces() {
      const size = viewport.current;
      if (!(size.width > 0 && size.height > 0)) return;
      const front = projectWrappedGlobe(size, faceRotation(0)).faces[0].points;
      const faceWidth = Math.max(...front.map(point => point[0])) - Math.min(...front.map(point => point[0]));
      const faceHeight = Math.max(...front.map(point => point[1])) - Math.min(...front.map(point => point[1]));
      // Use the safe inner rectangle of the canonical hex. Large, unusual
      // player names or historical labels fit by scaling the complete print,
      // not by making part of a physical face secretly scrollable.
      const maxWidth = faceWidth * .94;
      const maxHeight = faceHeight * .68;
      for (const node of faceNodes.current) {
        const article = node?.querySelector(".bl-wrapped-editorial");
        if (!article) continue;
        const fit = Math.min(1, maxWidth / Math.max(1, article.scrollWidth), maxHeight / Math.max(1, article.scrollHeight));
        article.style.scale = fit.toFixed(4);
      }
    }
    function resize() {
      const { width, height } = node.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (!(width > 0 && height > 0)) return;
      viewport.current = { width, height };
      node.width = Math.round(width * dpr);
      node.height = Math.round(height * dpr);
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      fitFaces();
      drawLatest();
    }
    const image = new Image();
    textureImage.current = image;
    image.onload = () => {
      if (!alive) return;
      textures.current = globeTextures(context, image, ALL_STARS_BALL_FILTER);
      drawLatest();
    };
    image.src = ALL_STARS_BALL_LARGE;
    const observer = new ResizeObserver(resize);
    observer.observe(node);
    const contentObserver = new ResizeObserver(fitFaces);
    for (const faceNode of faceNodes.current) {
      const article = faceNode?.querySelector(".bl-wrapped-editorial");
      if (article) contentObserver.observe(article);
    }
    resize();
    document.fonts?.ready.then(() => { if (alive) fitFaces(); });
    return () => {
      alive = false;
      image.onload = null;
      observer.disconnect();
      contentObserver.disconnect();
      cancelAnimationFrame(animation.current);
    };
  }, []);

  const focusSlide = target => {
    if (target === index) settle(target);
    else {
      setIndex(target);
      setVisited(previous => new Set([...previous, target]));
      setShareStatus("");
    }
  };
  const animateSlide = useEffectEvent(settle);
  useEffect(() => {
    animateSlide(index);
    return () => cancelAnimationFrame(animation.current);
  }, [index, reduced]);

  function next() {
    focusSlide((index + 1) % slides.length);
  }
  function previous() {
    focusSlide((index + slides.length - 1) % slides.length);
  }
  const moveWithKeys = useEffectEvent(event => {
    if (event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey) return;
    if (event.key === "ArrowRight") { event.preventDefault(); next(); }
    if (event.key === "ArrowLeft") { event.preventDefault(); previous(); }
  });
  useEffect(() => {
    document.addEventListener("keydown", moveWithKeys);
    return () => document.removeEventListener("keydown", moveWithKeys);
  }, []);

  function onHold(event) {
    if (!event.isPrimary || event.button !== 0 || event.target.closest("button")) return;
    cancelAnimationFrame(animation.current);
    gesture.current = {
      id: event.pointerId, x: event.clientX, y: event.clientY,
      lastX: event.clientX, lastY: event.clientY, orientation: rotation.current, moved: false,
    };
  }
  function onDrag(event) {
    const start = gesture.current;
    if (!start || start.id !== event.pointerId) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (!start.moved) {
      if (Math.hypot(dx, dy) < 8) return;
      start.moved = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      rotating(true);
      setDragging(true);
    }
    start.orientation = dragRotation(start.orientation, event.clientX - start.lastX, event.clientY - start.lastY, viewport.current.width);
    start.lastX = event.clientX;
    start.lastY = event.clientY;
    // Reduced motion still resolves the same physical resting face, but
    // neither the intermediate spin nor the settling animation is played.
    if (!reduced) {
      rotation.current = start.orientation;
      redraw();
    }
  }
  function releaseGesture(event, cancelled = false) {
    const start = gesture.current;
    if (!start || start.id !== event.pointerId) return;
    gesture.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (!start.moved) {
      // Tap anywhere on the reading surface. A scrolling gesture (or
      // cancellation) never advances, and a real drag has its own route.
      if (!cancelled && Math.hypot(dx, dy) < 8) {
        const bounds = event.currentTarget.getBoundingClientRect();
        if (event.clientX >= bounds.left + bounds.width / 2) next();
        else previous();
      } else settle(index);
      return;
    }
    setDragging(false);
    if (cancelled) { settle(index); return; }
    // Empty hexagons remain empty: every gesture settles to the nearest
    // genuinely populated highlight, regardless of axis or starting face.
    const finalOrientation = dragRotation(start.orientation, event.clientX - start.lastX, event.clientY - start.lastY, viewport.current.width);
    if (!reduced) {
      rotation.current = finalOrientation;
      redraw();
    }
    focusSlide(nearestWrappedSlide(finalOrientation, slides.length, index));
  }

  async function share() {
    if (sharing) return;
    setSharing(true);
    setShareStatus("");
    try {
      const file = await createWrappedShareCard({
        year: data.year, communityName, slide, playerName: data.personal?.name, ballImage: textureImage.current, preview: data.preview === true,
      });
      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: "Ballers Wrapped " + data.year });
          setShareStatus("Season card shared.");
        } catch (error) {
          if (error?.name === "AbortError") return;
          downloadWrappedCard(file);
          setShareStatus("Season card downloaded.");
        }
      } else {
        downloadWrappedCard(file);
        setShareStatus("Season card downloaded.");
      }
    } catch (error) {
      if (error?.name !== "AbortError") setShareStatus("Couldn't prepare your season card. Try again.");
    } finally {
      setSharing(false);
    }
  }

  useEffect(() => {
    if (!shareStatus) return undefined;
    const timer = setTimeout(() => setShareStatus(""), 4500);
    return () => clearTimeout(timer);
  }, [shareStatus]);

  return <div className="bl-wrapped-story">
    <div ref={stage} className="bl-wrapped-globe-stage bl-wrapped-physical-stage" data-dragging={dragging || undefined}
      onPointerDown={onHold} onPointerMove={onDrag} onPointerUp={releaseGesture}
      onPointerCancel={event => releaseGesture(event, true)} onLostPointerCapture={event => releaseGesture(event, true)}>
      <canvas className="bl-wrapped-globe" ref={canvas} aria-hidden="true" />
      {!reduced && <img aria-hidden="true" className="bl-wrapped-arrival-ball" src={ALL_STARS_BALL_LARGE} alt="" draggable={false} style={{ filter: ALL_STARS_BALL_FILTER }} />}
      <div className="bl-wrapped-faces">
        {slides.map((faceSlide, i) => <div className="bl-wrapped-face" key={faceSlide.id}
          ref={node => { faceNodes.current[i] = node; }}
          data-face-index={i} data-active={i === index || undefined}
          aria-hidden={i !== index || undefined}>
          <div className="bl-wrapped-face-content"><WrappedStorySlide slide={faceSlide} data={data} /></div>
        </div>)}
      </div>
      {/* Screen-reader and keyboard users have real, labelled controls.
          A pointer tap travels through the full stage, not an overlay that
          intercepts swipes. The buttons surface visually on keyboard focus. */}
      <button type="button" className="bl-wrapped-access-nav bl-wrapped-access-prev" onClick={previous}
        disabled={slides.length < 2} aria-label="Previous Wrapped slide"><BallersIcon name="left" /> Previous</button>
      <button type="button" className="bl-wrapped-access-nav bl-wrapped-access-next" onClick={next}
        disabled={slides.length < 2} aria-label="Next Wrapped slide">Next <BallersIcon name="right" />
      </button>
    </div>
    <div className="bl-wrapped-recap-caption">
      {data.preview ? "ADMIN PREVIEW · " : communityName + " · "}Spin in any direction
    </div>
    {shareTarget && createPortal(<button type="button" className="bl-wrapped-icon-control bl-wrapped-share"
      onClick={share} disabled={sharing} aria-label="Share this season card"><BallersIcon name="download" /></button>, shareTarget)}
    <div className="bl-wrapped-controls bl-wrapped-floating-progress" data-no-tab-swipe>
      <div className="bl-wrapped-progress">
        <p className="bl-wrapped-count" aria-live="polite" aria-label={"Slide " + (index + 1) + " of " + slides.length}><b>{number(index + 1)}</b> / {number(slides.length)}</p>
        <div className="bl-wrapped-segments" aria-hidden="true">
          {slides.map((item, i) => <i key={item.id} data-passed={visited.has(i) && i !== index || undefined} data-current={i === index || undefined} />)}
        </div>
      </div>
      <p className="bl-wrapped-share-status" role="status">{shareStatus}</p>
    </div>
  </div>;
}
