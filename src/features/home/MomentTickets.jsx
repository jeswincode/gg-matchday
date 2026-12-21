import { useRef, useState } from "react";
import { date } from "../../lib/format";
import { matchPlayerId } from "../../../shared/matchPerformers";
import BallersIcon from "../ballers/BallersIcon";
import "./moment-tickets.css";

export default function MomentTickets({ stories, onStory, onMatch }) {
  const [index, select] = useState(0);
  const [all, showAll] = useState(false);
  const [leaving, setLeaving] = useState(null);
  const [direction, turn] = useState(1);
  const gesture = useRef(null);
  const deck = useRef(null);
  const count = stories.length;
  const current = index % count;
  const move = (delta, focus = false) => {
    const next = (current + count + delta) % count;
    setLeaving(current);
    turn(delta);
    select(next);
    if (focus) requestAnimationFrame(() => deck.current?.querySelector("[data-depth='0'] button")?.focus({ preventScroll: true }));
  };
  return <div className="bl-moments" data-no-tab-swipe>
    <ul ref={deck} className="bl-mobile-home-reports" aria-label="Recent match reports"
      data-all={all || undefined} data-direction={direction} onKeyDown={event => {
        if (!all && ["ArrowLeft", "ArrowRight"].includes(event.key)) {
          event.preventDefault();
          move(event.key === "ArrowRight" ? 1 : -1, true);
        }
      }}
      onTouchStart={event => { gesture.current = event.touches.length === 1 ? event.touches[0] : null; }}
      onTouchCancel={() => { gesture.current = null; }}
      onTouchEnd={event => {
        const start = gesture.current;
        gesture.current = null;
        if (!start || all || count < 2) return;
        const end = event.changedTouches[0];
        const dx = end.clientX - start.clientX;
        if (Math.abs(dx) > Math.max(36, Math.abs(end.clientY - start.clientY) * 1.4)) {
          if (event.cancelable) event.preventDefault();
          move(dx < 0 ? 1 : -1);
        }
      }}>
      {stories.map((story, i) => {
        const depth = (i + count - current) % count;
        const action = story.body || story.summary || !story.match;
        return <li key={story._id} data-depth={depth} data-left={leaving === i && depth > 0 || undefined} data-art={i % 3} inert={!all && depth > 0 || undefined}>
          <button type="button" id={"bl-report-" + story._id} data-mobile-home-return onClick={event => {
            event.currentTarget.focus({ preventScroll: true });
            if (action) onStory(story._id);
            else onMatch(matchPlayerId(story.match));
          }}>
            <small>{story.createdAt ? date(story.createdAt) : "Matchday"}</small>
            <strong>{story.headline}</strong>
            <span>{action ? "Read story" : "View match"} <BallersIcon name="right" /></span>
            <b aria-hidden="true">{String(i + 1).padStart(2, "0")}</b>
          </button>
        </li>;
      })}
    </ul>
    {count > 1 && <div className="bl-ticket-controls">
      {!all && <>
        <button aria-label="Previous story" onClick={() => move(-1)}><BallersIcon name="left" /></button>
        <small aria-live="polite">{current + 1} / {count}</small>
        <button aria-label="Next story" onClick={() => move(1)}><BallersIcon name="right" /></button>
      </>}
      <button aria-expanded={all} onClick={() => {
        showAll(!all);
        if (all) deck.current.scrollIntoView({ block: "center" });
      }}>{all ? "Show deck" : "See all"}</button>
    </div>}
  </div>;
}
