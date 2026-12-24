import { useEffect, useEffectEvent, useRef } from "react";
import { ALL_STARS_BALL_FILTER, ALL_STARS_BALL_LARGE } from "../companion/allStarsBall";
import { clamp, makeWrappedDust, smooth, wrappedDockGeometry, wrappedDustPosition, wrappedShot, WRAPPED_DUST } from "./wrappedAnimation";

function paintBall(ctx, art, x, y, radius, angle = 0, opacity = 1) {
  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.translate(x, y);
  ctx.rotate(angle);
  if (art) {
    ctx.drawImage(art, -radius, -radius, radius * 2, radius * 2);
  } else {
    const gradient = ctx.createRadialGradient(-radius * .3, -radius * .3, 0, 0, 0, radius);
    gradient.addColorStop(0, "#f7f0ff");
    gradient.addColorStop(.45, "#a15bff");
    gradient.addColorStop(1, "#352050");
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export default function WrappedIntro({ run, onComplete }) {
  const canvasRef = useRef(null);
  const complete = useEffectEvent(onComplete);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      complete();
      return;
    }
    const particles = makeWrappedDust(run.origin);
    const image = new Image();
    let art = null;
    let alive = true;
    let animationFrame;
    let timeZero;
    let viewport = { width: 0, height: 0 };
    let initialWidth;
    let measuredAt = -Infinity;
    let dock;
    let geometry;
    let kickStart;
    let kickTiming;
    let shotStart;
    let shotOrigin;
    let lastTarget;
    let contactFloor;

    const stop = () => {
      if (!alive) return;
      alive = false;
      cancelAnimationFrame(animationFrame);
      complete();
    };
    const visibility = () => { if (document.hidden) stop(); };
    document.addEventListener("visibilitychange", visibility);

    function prepareArt(source) {
      if (!alive || !source?.complete || !source.naturalWidth) return;
      // Prepare colour correction once; applying a filter to a viewport-sized
      // zoom every frame is both expensive and inconsistent across mobile GPUs.
      const texture = document.createElement("canvas");
      texture.width = source.naturalWidth;
      texture.height = source.naturalHeight;
      const paint = texture.getContext("2d");
      if (!paint) return;
      paint.filter = ALL_STARS_BALL_FILTER;
      paint.drawImage(source, 0, 0);
      art = texture;
    }
    // The ticket already loaded the same small approved asset; use it
    // until the high-resolution texture decodes rather than inventing a ball.
    prepareArt(run.ballImage);
    image.onload = () => prepareArt(image);
    image.src = ALL_STARS_BALL_LARGE;

    function measure(now) {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (!width || !height) return false;
      if (initialWidth != null && Math.abs(width - initialWidth) > 24) return false;
      initialWidth ??= width;
      const resized = width !== viewport.width || height !== viewport.height;
      if (resized) {
        viewport = { width, height };
        const density = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.round(width * density);
        canvas.height = Math.round(height * density);
        ctx.setTransform(density, 0, 0, density, 0, 0);
      }
      if (resized || now - measuredAt > 100 || !dock) {
        measuredAt = now;
        dock = wrappedDockGeometry() || dock;
        geometry = run.session?.getGeometry() || null;
      }
      return Boolean(dock);
    }

    function render(now) {
      if (!alive) return;
      if (!measure(now)) { stop(); return; }
      timeZero ??= now;
      const elapsed = now - timeZero;
      const target = {
        x: clamp(geometry?.contactX ?? dock.x, 10, viewport.width - 10),
        y: clamp(geometry?.contactY ?? dock.floor - 9, 9, viewport.height - 9),
        radius: 8.5,
      };
      if (kickStart == null) lastTarget = target;
      ctx.clearRect(0, 0, viewport.width, viewport.height);

      if (elapsed < WRAPPED_DUST.kickAt) {
        for (const particle of particles) {
          const spot = wrappedDustPosition(particle, elapsed, dock.tiles, target);
          ctx.globalAlpha = spot.opacity;
          ctx.fillStyle = particle.color;
          ctx.fillRect(spot.x, spot.y, spot.size, spot.size);
        }
        ctx.globalAlpha = 1;
        const fuse = smooth((elapsed - (WRAPPED_DUST.kickAt - 380)) / 380);
        if (fuse > 0) {
          if (!art) { stop(); return; }
          paintBall(ctx, art, target.x, target.y, Math.max(1.8, target.radius * fuse), (1 - fuse) * .7, fuse);
        }
      } else {
        if (kickStart == null) {
          kickStart = now;
          contactFloor = dock.floor;
          // The live actor owns pose timing. Contact is an elapsed time,
          // rather than a guessed CSS frame or a replacement animation sprite.
          kickTiming = run.session?.kick() || { duration: 320, contactAt: 320 };
        }
        const contactAt = kickStart + kickTiming.contactAt;
        const contact = { ...lastTarget, y: lastTarget.y + dock.floor - contactFloor };
        if (now < contactAt) {
          paintBall(ctx, art, contact.x, contact.y, contact.radius);
        } else {
          shotStart ??= contactAt;
          shotOrigin ??= contact;
          const progress = clamp((now - shotStart) / WRAPPED_DUST.flightMs);
          const shot = wrappedShot(shotOrigin, viewport, progress);
          if (progress < 1) {
            const previous = wrappedShot(shotOrigin, viewport, Math.max(0, progress - .16));
            // Tapered motion streaks behind the ball, not a second ball actor.
            ctx.save();
            ctx.strokeStyle = "rgba(197,137,255," + .55 * (1 - progress) + ")";
            ctx.lineWidth = 1.2 + Math.min(shot.radius * .02, 8);
            for (const side of [-1, 1]) {
              ctx.beginPath();
              ctx.moveTo(previous.x + side * previous.radius / 2, previous.y + previous.radius);
              ctx.lineTo(shot.x + side * shot.radius * .62, shot.y);
              ctx.stroke();
            }
            ctx.restore();
            // The shot stays the same approved carbon-fibre texture from
            // its pocket-sized fusion through the inverse-depth approach.
            paintBall(ctx, art, shot.x, shot.y, shot.radius, shot.angle);
          } else {
            paintBall(ctx, art, shot.x, shot.y, shot.radius, shot.angle);
            const settle = clamp((now - shotStart - WRAPPED_DUST.flightMs) / WRAPPED_DUST.impactMs);
            ctx.fillStyle = "rgba(221,187,255," + .16 * (1 - settle) + ")";
            ctx.fillRect(0, 0, viewport.width, viewport.height);
            if (settle >= 1) { stop(); return; }
          }
        }
      }
      animationFrame = requestAnimationFrame(render);
    }

    animationFrame = requestAnimationFrame(render);
    return () => {
      alive = false;
      image.onload = null;
      cancelAnimationFrame(animationFrame);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [run]);

  return <canvas ref={canvasRef} className="bl-wrapped-intro-canvas" aria-hidden="true" />;
}
