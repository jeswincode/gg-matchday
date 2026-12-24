import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import BallersIcon from "../ballers/BallersIcon";
import { ALL_STARS_BALL_FILTER, ALL_STARS_BALL_LARGE } from "../companion/allStarsBall";
import { clamp, smooth } from "./wrappedAnimation";
import { dragRotation, drawWrappedGlobe, faceRotation, globeTextures, interpolateRotation, nearestWrappedSlide } from "./wrappedGlobe";
import { createWrappedShareCard, downloadWrappedCard } from "./wrappedShare";

const number = value => String(value).padStart(2, "0");

export default function WrappedRecap({ data, communityName, reduced, replay }) {
  const slides = data.slides;
  const [index, setIndex] = useState(0);
  const [explore, setExplore] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [shareStatus, setShareStatus] = useState("");
  const canvas = useRef(null);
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
    if (ctx) drawWrappedGlobe(ctx, viewport.current, rotation.current, textures.current);
  }

  function settle(target) {
    cancelAnimationFrame(animation.current);
    const destination = faceRotation(target);
    const start = rotation.current;
    if (reduced) {
      rotation.current = destination;
      redraw();
      return;
    }
    let first;
    const tick = now => {
      first ??= now;
      const progress = clamp((now - first) / 440);
      rotation.current = interpolateRotation(start, destination, smooth(progress));
      redraw();
      if (progress < 1) animation.current = requestAnimationFrame(tick);
      else animation.current = null;
    };
    animation.current = requestAnimationFrame(tick);
  }

  const drawLatest = useEffectEvent(redraw);
  useLayoutEffect(() => {
    const node = canvas.current;
    const context = node.getContext("2d");
    if (!context) return;
    function resize() {
      const { width, height } = node.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (!(width > 0 && height > 0)) return;
      viewport.current = { width, height };
      node.width = Math.round(width * dpr);
      node.height = Math.round(height * dpr);
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawLatest();
    }
    const image = new Image();
    textureImage.current = image;
    let alive = true;
    image.onload = () => {
      if (!alive) return;
      textures.current = globeTextures(context, image, ALL_STARS_BALL_FILTER);
      drawLatest();
    };
    image.src = ALL_STARS_BALL_LARGE;
    const observer = new ResizeObserver(resize);
    observer.observe(node);
    resize();
    return () => {
      alive = false;
      image.onload = null;
      observer.disconnect();
      cancelAnimationFrame(animation.current);
    };
  }, []);

  const focusSlide = target => {
    if (target === index) settle(target);
    else {
      setIndex(target);
      setShareStatus("");
    }
  };
  const animateSlide = useEffectEvent(settle);
  useEffect(() => {
    animateSlide(index);
    return () => cancelAnimationFrame(animation.current);
  }, [index, reduced]);

  function next() {
    if (index < slides.length - 1) focusSlide(index + 1);
    else if (explore) focusSlide(0);
    else setExplore(true);
  }
  function previous() {
    if (index > 0) focusSlide(index - 1);
    else if (explore) focusSlide(slides.length - 1);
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
    gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY, rotation: rotation.current, moved: false };
  }
  function onDrag(event) {
    const start = gesture.current;
    if (!start || start.id !== event.pointerId) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (!start.moved) {
      if (Math.hypot(dx, dy) < 8 || (!explore && Math.abs(dy) > Math.abs(dx) * 1.2)) return;
      start.moved = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      setDragging(true);
    }
    if (!reduced) {
      rotation.current = dragRotation(start.rotation, dx, explore ? dy : dy * .25, viewport.current.width);
      redraw();
    }
  }
  function releaseGesture(event, cancelled = false) {
    const start = gesture.current;
    if (!start || start.id !== event.pointerId) return;
    gesture.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    if (!start.moved) return;
    setDragging(false);
    const dx = event.clientX - start.x;
    if (cancelled) { settle(index); return; }
    if (explore && !reduced) focusSlide(nearestWrappedSlide(rotation.current, slides.length, index));
    else if (dx < -32 && index < slides.length - 1) focusSlide(index + 1);
    else if (dx > 32 && index > 0) focusSlide(index - 1);
    else settle(index);
  }

  async function share() {
    if (sharing) return;
    setSharing(true);
    setShareStatus("");
    try {
      const file = await createWrappedShareCard({
        year: data.year, communityName, slide, playerName: data.personal?.name, ballImage: textureImage.current,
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

  return <div className="bl-wrapped-story" data-exploring={explore || undefined}>
    <div className="bl-wrapped-globe-stage" data-dragging={dragging || undefined}
      onPointerDown={onHold} onPointerMove={onDrag} onPointerUp={releaseGesture}
      onPointerCancel={event => releaseGesture(event, true)} onLostPointerCapture={event => releaseGesture(event, true)}>
      <canvas className="bl-wrapped-globe" ref={canvas} aria-hidden="true" />
      {!reduced && <img aria-hidden="true" className="bl-wrapped-arrival-ball" src={ALL_STARS_BALL_LARGE} alt="" draggable={false} style={{ filter: ALL_STARS_BALL_FILTER }} />}
      <article className="bl-wrapped-slide" aria-live="polite" key={slide.id}>
        <p className="bl-wrapped-eyebrow">{slide.eyebrow}</p>
        <span className="bl-wrapped-stat-rule" aria-hidden="true"><i /></span>
        <strong className="bl-wrapped-value" data-long-value={String(slide.value).length > 7 || undefined}>{slide.value}</strong>
        <h2>{slide.title}</h2>
        <p className="bl-wrapped-detail">{slide.detail}</p>
      </article>
    </div>
    <div className="bl-wrapped-recap-caption">{explore ? "Drag the ball to explore your season." : communityName + " · " + data.year}</div>
    <div className="bl-wrapped-controls" data-no-tab-swipe>
      <div className="bl-wrapped-progress">
        <p className="bl-wrapped-count" aria-label={"Slide " + (index + 1) + " of " + slides.length}><b>{number(index + 1)}</b> / {number(slides.length)}</p>
        <div className="bl-wrapped-segments" aria-hidden="true">
          {slides.map((item, i) => <i key={item.id} data-passed={i < index || undefined} data-current={i === index || undefined} />)}
        </div>
      </div>
      <div className="bl-wrapped-controls-row">
        <button type="button" className="bl-wrapped-icon-control" onClick={previous} disabled={index === 0 && !explore} aria-label="Previous Wrapped slide"><BallersIcon name="left" /></button>
        <button type="button" className="bl-wrapped-next" onClick={next}>{index === slides.length - 1 && !explore ? "Explore the ball" : "Next"} <BallersIcon name="right" /></button>
        <button type="button" className="bl-wrapped-icon-control bl-wrapped-share" onClick={share} disabled={sharing} aria-label="Share this season card"><BallersIcon name="download" /></button>
      </div>
      <button type="button" className="bl-wrapped-replay" onClick={replay}><BallersIcon name="play" /> Replay reveal</button>
      <p className="bl-wrapped-share-status" role="status">{shareStatus}</p>
    </div>
  </div>;
}
