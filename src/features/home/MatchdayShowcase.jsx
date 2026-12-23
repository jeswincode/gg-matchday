import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { date, rating } from "../../lib/format";
import { matchDateKey } from "../../lib/date";
import BallersIcon from "../ballers/BallersIcon";
import BallersAvatar from "../ballers/BallersAvatar";
import BroadcastScore from "../ballers/BroadcastScore";
import { matchdaySlides } from "./matchdaySlides";

function Slide({ slide, primary, clubsForMatch, onMatch, onPlayer, ratingName }) {
  const { match, player, players, day, key } = slide;
  function follow(event, open) {
    event.currentTarget.focus({ preventScroll: true });
    open();
  }
  if (match) {
    const teams = [match.teamA, match.teamB];
    return <div className="bl-mobile-home-result-hit-area">
      <BroadcastScore names={teams.map(team => team.label)} clubs={clubsForMatch(match._id)}
        score={teams.map(team => team.score)} teams={teams} descriptionId={primary ? "mobile-home-score-description" : undefined} />
      <p><time dateTime={matchDateKey(match.date)}>{date(match.date)}</time> · Full time</p>
      <button type="button" className="bl-mobile-home-action" id={primary ? "mobile-home-result" : undefined} data-mobile-home-return
        data-home-score-action aria-describedby="mobile-home-score-description"
        onClick={event => follow(event, () => onMatch(match._id))}>
        <span className="bl-mobile-home-result-label">View match <BallersIcon name="right" /></span>
      </button>
    </div>;
  }
  if (player) return <button type="button" className="bl-showcase-star" id={primary ? "home-" + key : undefined} data-mobile-home-return
    onClick={event => follow(event, () => onPlayer(player.playerId))}>
    <BallersAvatar player={player} />
    <span><strong>{player.name}</strong>
      <small>{day ? date(day) + " · Match rating" : "All time · " + ratingName}</small></span>
    <b>{rating(player.score)}</b>
    <span className="bl-mobile-home-result-label">View player <BallersIcon name="right" /></span>
  </button>;
  return <ol className="bl-showcase-leaders" aria-label={"All-time " + key}>
    {players.map((row, index) => <li key={row.playerId}>
      <button type="button" id={primary ? "home-" + key + "-" + row.playerId : undefined} data-mobile-home-return
        onClick={event => follow(event, () => onPlayer(row.playerId))}>
        <span>{index + 1}</span><BallersAvatar player={row} />
        <strong>{row.name}</strong><b>{row[key]}</b>
      </button>
    </li>)}
  </ol>;
}

export default function MatchdayShowcase({ matches, leaderboard, complete, ready, active, selected, onSelect, ...props }) {
  const slides = useMemo(() => {
    const items = matchdaySlides(matches, leaderboard, complete);
    return ready ? items : items.slice(0, 1);
  }, [matches, leaderboard, complete, ready]);
  const [current, setCurrent] = useState(selected);
  const index = Math.max(0, slides.findIndex(item => item.key === current));
  const slide = slides[index];
  const multiple = slides.length > 1;
  const root = useRef(null);
  const track = useRef(null);
  const motion = useRef(null);
  const automaticMotion = useRef(false);
  const carry = useRef(0);
  const gesture = useRef(null);
  const dragged = useRef(false);
  const [resting, setResting] = useState(true);
  const [focused, setFocused] = useState(false);
  const [paused, setPaused] = useState(false);
  const [visible, setVisible] = useState(false);
  const [reduced, setReduced] = useState(() => matchMedia("(prefers-reduced-motion: reduce)").matches);

  useEffect(() => {
    if (!active || !multiple) return;
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const preference = () => setReduced(media.matches);
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    const node = root.current;
    observer.observe(node);
    // Consume only a locked horizontal gesture. Otherwise the browser can treat
    // the next tap as a request to stop a fling instead of activating its target.
    function preventFling(event) {
      if (dragged.current && gesture.current && event.touches.length === 1 && event.cancelable) event.preventDefault();
    }
    node.addEventListener("touchmove", preventFling, { passive: false });
    media.addEventListener("change", preference);
    return () => {
      node.removeEventListener("touchmove", preventFling);
      observer.disconnect();
      media.removeEventListener("change", preference);
    };
  }, [active, multiple]);

  // Preserve the visible offset when the next slide becomes the primary slide.
  // Recenter before paint, including at the loop boundary.
  useLayoutEffect(() => {
    const rail = track.current;
    if (!rail) return;
    rail.style.transform = carry.current ? "translateX(" + carry.current + "px)" : "";
    carry.current = 0;
    return () => {
      motion.current?.cancel();
      motion.current = null;
      automaticMotion.current = false;
      gesture.current = null;
      rail.style.transform = "";
    };
  }, [slide?.key, multiple]);

  function freeze() {
    const rail = track.current;
    const transform = getComputedStyle(rail).transform;
    const offset = transform === "none" ? 0 : new DOMMatrixReadOnly(transform).m41;
    motion.current?.cancel();
    motion.current = null;
    automaticMotion.current = false;
    rail.style.transform = "translateX(" + offset + "px)";
    return offset;
  }

  function settle(delta, automatic = false) {
    const rail = track.current;
    const start = freeze();
    const end = automatic ? -rail.clientWidth / 2 : -delta * rail.clientWidth;
    const finish = () => {
      carry.current = automatic ? rail.clientWidth / 2 : 0;
      rail.style.transform = carry.current ? "translateX(" + carry.current + "px)" : "";
      motion.current = null;
      automaticMotion.current = false;
      if (delta) setCurrent(slides[(index + delta + slides.length) % slides.length].key);
      setResting(true);
    };
    if (reduced || start === end) return finish();
    setResting(false);
    const animation = rail.animate([
      { transform: "translateX(" + start + "px)" },
      { transform: "translateX(" + end + "px)" },
    ], { duration: automatic ? Math.max(1, Math.abs(end - start) / .045) : 280, easing: automatic ? "linear" : "cubic-bezier(.2,.8,.3,1)" });
    motion.current = animation;
    automaticMotion.current = automatic;
    animation.onfinish = () => { if (motion.current === animation) flushSync(finish); };
  }

  const advance = useEffectEvent(() => {
    if (!document.hidden && !gesture.current && !motion.current) settle(1, true);
  });
  const pauseMotion = useEffectEvent(() => {
    if (automaticMotion.current && track.current) {
      freeze();
      setResting(true);
    }
  });
  useEffect(() => {
    if (!active || !visible || !multiple || focused || reduced || paused) {
      pauseMotion();
      return;
    }
    const frame = requestAnimationFrame(() => advance());
    return () => cancelAnimationFrame(frame);
  }, [active, visible, multiple, focused, reduced, resting, paused, slide?.key]);
  useEffect(() => {
    function visibility() {
      if (document.hidden) pauseMotion();
      else if (active && visible && multiple && !focused && !reduced && !paused && resting) advance();
    }
    document.addEventListener("visibilitychange", visibility);
    return () => document.removeEventListener("visibilitychange", visibility);
  }, [active, visible, multiple, focused, reduced, paused, resting]);

  function hold(event) {
    dragged.current = false;
    if (event.target.closest(".bl-showcase-pause") || !multiple || !event.isPrimary || event.button !== 0 || event.clientX < 24 || event.clientX > innerWidth - 24) return;
    gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY, start: freeze() };
    setResting(false);
  }
  function drag(event) {
    const held = gesture.current;
    if (held?.id !== event.pointerId) return;
    const dx = event.clientX - held.x;
    if (!dragged.current) {
      if (Math.abs(dx) < 7 || Math.abs(dx) < Math.abs(event.clientY - held.y) * 1.35) return;
      dragged.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    const width = track.current.clientWidth;
    track.current.style.transform = "translateX(" + Math.max(-width, Math.min(width, held.start + dx)) + "px)";
  }
  function release(event) {
    const held = gesture.current;
    if (held?.id !== event.pointerId) return;
    gesture.current = null;
    const dx = event.clientX - held.x;
    const swipe = dragged.current && event.type === "pointerup" && Math.abs(dx) >= 40;
    if (swipe) settle(-Math.sign(dx));
    else if (dragged.current) settle(-Math.round(held.start / track.current.clientWidth));
    else setResting(true);
  }

  if (!slide) return null;
  return <section ref={root} className="bl-mobile-home-lead bl-showcase" aria-labelledby="journal-matchday-moment"
    aria-roledescription="carousel" data-no-tab-swipe tabIndex={multiple ? 0 : undefined}
    onPointerDown={hold} onPointerMove={drag} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={event => { if (event.target === root.current) release(event); }}
    onFocus={event => setFocused(event.target.matches(":focus-visible"))} onBlur={() => setFocused(false)}
    onKeyDown={event => {
      if (multiple && !event.target.closest(".bl-showcase-pause") && ["ArrowLeft", "ArrowRight"].includes(event.key)) {
        event.preventDefault();
        root.current.focus({ preventScroll: true });
        settle(event.key === "ArrowLeft" ? -1 : 1);
      }
    }}
    onClickCapture={event => {
      if (dragged.current && event.detail) {
        event.preventDefault();
        event.stopPropagation();
      } else onSelect(slide.key);
    }}>
    {multiple && !reduced && <button type="button" className="bl-showcase-pause" aria-label={paused ? "Resume showcase" : "Pause showcase"} onClick={() => setPaused(value => !value)}><BallersIcon name={paused ? "play" : "pause"} /></button>}
    <div className="bl-showcase-track" ref={track}>
      {(multiple ? [-1, 0, 1, ...Array.from({ length: Math.max(0, slides.length - 3) }, (_, i) => i + 2)] : [0]).map(offset => {
        const item = slides[(index + offset + slides.length) % slides.length];
        const primary = offset === 0;
        const Title = primary ? "h1" : "div";
        return <div key={offset} className="bl-showcase-panel" inert={!primary} aria-hidden={!primary}
          style={{ transform: "translateX(" + offset * 100 + "%)" }}>
          <div className="bl-showcase-face">
            <Title className="bl-showcase-title" id={primary ? "journal-matchday-moment" : undefined} tabIndex={-1}>{item.title}</Title>
            <div className="bl-showcase-frame">
              <Slide slide={item} primary={primary} {...props} />
            </div>
          </div>
        </div>;
      })}
    </div>
    {multiple && <div className="bl-showcase-progress" role="img"
      aria-label={`Panel ${index + 1} of ${slides.length}: ${slide.title}`}>
      {slides.map((item, position) => <span key={item.key} aria-hidden="true" data-active={position === index || undefined} />)}
    </div>}
  </section>;
}
