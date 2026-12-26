import { useEffect, useEffectEvent, useRef } from "react";
import { ALL_STARS_BALL_LARGE, allStarsBallFilter, isGoldBallTheme, watchAllStarsBallTheme } from "../companion/allStarsBall";
import { clamp, makeWrappedDust, smooth, wrappedDockGeometry, wrappedDustPosition, wrappedShot, WRAPPED_DUST, groundedWrappedBall } from "./wrappedAnimation";

function paintBall(ctx, art, x, y, radius, angle = 0, opacity = 1) {
  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.translate(x, y);
  ctx.rotate(angle);
  if (art) {
    ctx.drawImage(art, -radius, -radius, radius * 2, radius * 2);
  } else {
    const gradient = ctx.createRadialGradient(-radius * .3, -radius * .3, 0, 0, 0, radius);
    const gold = isGoldBallTheme();
    gradient.addColorStop(0, gold ? "#fff3d0" : "#f7f0ff");
    gradient.addColorStop(.45, gold ? "#c79743" : "#a15bff");
    gradient.addColorStop(1, gold ? "#573919" : "#352050");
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
    let gold = isGoldBallTheme();
    const paletteFor = gold => gold ? ["255,231,163", "232,181,84"] : ["238,212,255", "177,107,255"];
    let palette = paletteFor(gold);
    let particles = makeWrappedDust(run.origin, undefined, gold);
    const image = new Image();
    let smallArt = null;
    let largeArt = null;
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

    function prepareArt(source, large = false) {
      if (!alive || !source?.complete || !source.naturalWidth) return;
      // Prepare colour correction once; applying a filter to a viewport-sized
      // zoom every frame is both expensive and inconsistent across mobile GPUs.
      const texture = document.createElement("canvas");
      texture.width = source.naturalWidth;
      texture.height = source.naturalHeight;
      const paint = texture.getContext("2d");
      if (!paint) return;
      paint.filter = allStarsBallFilter(gold);
      paint.drawImage(source, 0, 0);
      if (large) largeArt = texture;
      else smallArt = texture;
    }
    // The ticket already loaded the same small approved asset; use it
    // until the high-resolution texture decodes rather than inventing a ball.
    prepareArt(run.ballImage);
    image.onload = () => prepareArt(image, true);
    image.src = ALL_STARS_BALL_LARGE;
    const unwatchTheme = watchAllStarsBallTheme(nextGold => {
      gold = nextGold;
      palette = paletteFor(gold);
      particles = makeWrappedDust(run.origin, undefined, gold);
      prepareArt(run.ballImage);
      prepareArt(image, true);
    });

    function measure(now) {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (!width || !height) return false;
      if (initialWidth != null && Math.abs(width - initialWidth) > 24) return false;
      initialWidth ??= width;
      const resized = width !== viewport.width || height !== viewport.height;
      if (resized) {
        viewport = { width, height };
        const density = Math.min(window.devicePixelRatio || 1, 1.75);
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
      const target = groundedWrappedBall(geometry, dock, viewport);
      if (kickStart == null) lastTarget = target;
      ctx.clearRect(0, 0, viewport.width, viewport.height);

      const art = smallArt || largeArt;
      const focus = smooth((elapsed - WRAPPED_DUST.collectAt + 250) / 650);
      if (focus > 0 && shotStart == null) {
        // A short stage-light cue makes the live, normally sized actor and
        // the actual ball legible against the busy Home screen. No clone,
        // no enlarging Pip, and no change to the saved kit or dock geometry.
        const spot = ctx.createRadialGradient(target.x, target.y - 27, 32, target.x, target.y - 27, 210);
        spot.addColorStop(0, "rgba(0,0,0,0)");
        spot.addColorStop(.38, "rgba(4,2,9," + .12 * focus + ")");
        spot.addColorStop(1, "rgba(4,2,9," + .48 * focus + ")");
        ctx.fillStyle = spot;
        ctx.fillRect(0, 0, viewport.width, viewport.height);
      }
      if (elapsed < WRAPPED_DUST.kickAt) {
        // The card itself flashes and breaks away as a dense sheet of chips.
        const flash = Math.sin(Math.PI * clamp(elapsed / 420));
        if (flash > 0) {
          ctx.fillStyle = `rgba(${palette[0]},${flash * .13})`;
          ctx.fillRect(run.origin.left, run.origin.top, run.origin.width, run.origin.height);
        }
        for (const particle of particles) {
          const spot = wrappedDustPosition(particle, elapsed, dock.tiles, target);
          ctx.globalAlpha = spot.opacity;
          ctx.fillStyle = particle.color;
          if (spot.opacity > 0) {
            ctx.fillRect(spot.x, spot.y, spot.size, spot.size);
            if (particle.phase < .6 && elapsed > WRAPPED_DUST.fallAt && elapsed < WRAPPED_DUST.collectAt) {
              // Tiny luminous rain streaks show direction without turning
              // the dust into large floating confetti or expensive shadows.
              ctx.globalAlpha = spot.opacity * .32;
              ctx.fillRect(spot.x, spot.y - 3, Math.max(.7, spot.size * .52), 3);
            }
          }
        }
        ctx.globalAlpha = 1;
        const fuse = smooth((elapsed - (WRAPPED_DUST.kickAt - 350)) / 350);
        if (fuse > 0) {
          if (!art) { stop(); return; }
          // The ordinary dribble/juggle image remains exactly 17px at
          // full fusion, with the identical colour correction. Bright dust
          // wraps the circumference briefly, then clears before contact.
          const glow = ctx.createRadialGradient(target.x, target.y, 3, target.x, target.y, 20);
          glow.addColorStop(0, `rgba(${palette[0]},${.55 * (1 - fuse)})`);
          glow.addColorStop(1, `rgba(${palette[1]},0)`);
          ctx.fillStyle = glow;
          ctx.fillRect(target.x - 20, target.y - 20, 40, 40);
          paintBall(ctx, art, target.x, target.y, target.radius, 0, fuse);
        }
      } else {
        if (kickStart == null) {
          kickStart = now;
          contactFloor = target.floor;
          // The live actor owns pose timing. Contact is an elapsed time,
          // rather than a guessed CSS frame or a replacement animation sprite.
          kickTiming = run.session?.kick() || { duration: 320, contactAt: 320 };
        }
        const contactAt = kickStart + kickTiming.contactAt;
        const contact = { ...lastTarget, y: lastTarget.y + target.floor - contactFloor };
        if (now < contactAt) {
          paintBall(ctx, art, contact.x, contact.y, contact.radius);
        } else {
          shotStart ??= contactAt;
          shotOrigin ??= contact;
          const progress = clamp((now - shotStart) / WRAPPED_DUST.flightMs);
          const shot = wrappedShot(shotOrigin, viewport, progress);
          if (progress < 1) {
            const previous = wrappedShot(shotOrigin, viewport, Math.max(0, progress - .24));
            // Bright motion and a brief impact burst travel from the boot to
            // the lens. Retain an uninterrupted single football silhouette.
            ctx.save();
            const streak = ctx.createLinearGradient(previous.x, previous.y, shot.x + .01, shot.y + .01);
            streak.addColorStop(0, `rgba(${palette[1]},0)`);
            streak.addColorStop(1, `rgba(${palette[0]},${.72 * (1 - progress * .6)})`);
            ctx.strokeStyle = streak;
            ctx.lineCap = "round";
            ctx.lineWidth = 1.6 + Math.min(shot.radius * .025, 8);
            for (const side of [-1, 1]) {
              ctx.beginPath();
              ctx.moveTo(previous.x + side * previous.radius / 2, previous.y + previous.radius);
              ctx.lineTo(shot.x + side * shot.radius * .62, shot.y);
              ctx.stroke();
            }
            // At contact a ring and short sparks erupt from the foot then
            // dissipate well before the big ball arrives at the screen.
            if (progress < .24) {
              const t = progress / .24;
              ctx.strokeStyle = `rgba(${palette[0]},${.85 * (1 - t)})`;
              ctx.lineWidth = 1.4;
              ctx.beginPath();
              ctx.arc(shotOrigin.x, shotOrigin.y, 6 + 29 * t, 0, Math.PI * 2);
              ctx.stroke();
              for (let i = 0; i < 12; i++) {
                const a = i * Math.PI / 6;
                const r = 10 + 30 * t;
                ctx.beginPath();
                ctx.moveTo(shotOrigin.x + Math.cos(a) * r, shotOrigin.y + Math.sin(a) * r);
                ctx.lineTo(shotOrigin.x + Math.cos(a) * (r + 7), shotOrigin.y + Math.sin(a) * (r + 7));
                ctx.stroke();
              }
            }
            ctx.restore();
            // The shot stays the same approved carbon-fibre texture from
            // its pocket-sized fusion through the inverse-depth approach.
            paintBall(ctx, shot.radius > 30 ? (largeArt || art) : art, shot.x, shot.y, shot.radius, shot.angle);
          } else {
            paintBall(ctx, shot.radius > 30 ? (largeArt || art) : art, shot.x, shot.y, shot.radius, shot.angle);
            const settle = clamp((now - shotStart - WRAPPED_DUST.flightMs) / WRAPPED_DUST.impactMs);
            ctx.fillStyle = `rgba(${palette[0]},${.32 * (1 - settle)})`;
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
      unwatchTheme();
      cancelAnimationFrame(animationFrame);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [run]);

  return <canvas ref={canvasRef} className="bl-wrapped-intro-canvas" aria-hidden="true" />;
}
