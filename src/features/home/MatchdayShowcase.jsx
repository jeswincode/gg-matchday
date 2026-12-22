import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from "react";
import { date, rating } from "../../lib/format";
import { matchDateKey } from "../../lib/date";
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
        <span className="bl-mobile-home-result-label">View match</span>
      </button>
    </div>;
  }
  if (player) return <button type="button" className="bl-showcase-star" id={primary ? "home-" + key : undefined} data-mobile-home-return
    onClick={event => follow(event, () => onPlayer(player.playerId))}>
    <BallersAvatar player={player} />
    <span><strong>{player.name}</strong>
      <small>{day ? date(day) + " · Match rating" : "All time · " + ratingName}</small></span>
    <b>{rating(player.score)}</b>
    <span className="bl-mobile-home-result-label">View player</span>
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

export default function MatchdayShowcase({ matches, leaderboard, complete, active, selected, onSelect, ...props }) {
  const slides = useMemo(() => matchdaySlides(matches, leaderboard, complete), [matches, leaderboard, complete]);
  const [current, setCurrent] = useState(selected);
  const index = Math.max(0, slides.findIndex(item => item.key === current));
  const slide = slides[index];
  const multiple = slides.length > 1;
  const root = useRef(null);
  const track = useRef(null);
  const motion = useRef(null);
  const gesture = useRef(null);
  const dragged = useRef(false);
  const [resting, setResting] = useState(true);
  const [focused, setFocused] = useState(false);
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

  // Only keep the two neighbours mounted. Recenter before paint, including at the loop boundary.
  useLayoutEffect(() => {
    const rail = track.current;
    if (!rail) return;
    return () => {
      motion.current?.cancel();
      motion.current = null;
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
    rail.style.transform = "translateX(" + offset + "px)";
    return offset;
  }

  function settle(delta, automatic = false) {
    const rail = track.current;
    const start = freeze();
    const end = -delta * rail.clientWidth;
    const finish = () => {
      rail.style.transform = "";
      motion.current = null;
      if (delta) setCurrent(slides[(index + delta + slides.length) % slides.length].key);
      setResting(true);
    };
    if (reduced || start === end) return finish();
    setResting(false);
    const animation = rail.animate([
      { transform: "translateX(" + start + "px)" },
      { transform: "translateX(" + end + "px)" },
    ], { duration: automatic ? 1650 : 280, easing: automatic ? "ease-in-out" : "cubic-bezier(.2,.8,.3,1)" });
    motion.current = animation;
    animation.onfinish = () => { if (motion.current === animation) finish(); };
  }

  const advance = useEffectEvent(() => {
    if (!document.hidden && !gesture.current && !motion.current) settle(1, true);
  });
  useEffect(() => {
    if (!active || !visible || !multiple || focused || reduced || !resting) return;
    const timer = setInterval(() => advance(), 9500);
    return () => clearInterval(timer);
  }, [active, visible, multiple, focused, reduced, resting]);

  function hold(event) {
    dragged.current = false;
    if (!multiple || !event.isPrimary || event.button !== 0 || event.clientX < 24 || event.clientX > innerWidth - 24) return;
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
    settle(swipe ? -Math.sign(dx) : -Math.round(held.start / track.current.clientWidth));
  }

  if (!slide) return null;
  return <section ref={root} className="bl-mobile-home-lead bl-showcase" aria-labelledby="journal-matchday-moment"
    aria-roledescription="carousel" data-no-tab-swipe tabIndex={multiple ? 0 : undefined}
    onPointerDown={hold} onPointerMove={drag} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={event => { if (event.target === root.current) release(event); }}
    onFocus={event => setFocused(event.target.matches(":focus-visible"))} onBlur={() => setFocused(false)}
    onKeyDown={event => {
      if (multiple && ["ArrowLeft", "ArrowRight"].includes(event.key)) {
        event.preventDefault();
        root.current.focus({ preventScroll: true });
        settle(event.key === "ArrowLeft" ? -1 : 1);
      }
    }}
    onClickCapture={event => {
      if ((dragged.current || motion.current) && event.detail) {
        event.preventDefault();
        event.stopPropagation();
      } else onSelect(slide.key);
    }}>
    <div className="bl-showcase-track" ref={track}>
      {(multiple ? [-1, 0, 1] : [0]).map(offset => {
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
  </section>;
}
