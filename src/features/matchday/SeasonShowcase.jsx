import { useLayoutEffect, useRef, useState } from "react";
import { awardName } from "../../lib/awards";
import { rating } from "../../lib/format";
import BallersIcon from "../ballers/BallersIcon";
import "./season-showcase.css";

const monthFormat = new Intl.DateTimeFormat(undefined, { month: "long", timeZone: "UTC" });

function TrophyRoom({ year, awards, close }) {
  const dialog = useRef(null);
  const rail = useRef(null);
  const [index, setIndex] = useState(0);
  const current = Math.min(index, awards.length - 1);
  useLayoutEffect(() => {
    const panel = dialog.current;
    panel.showModal();
    return () => panel.close();
  }, []);

  function step(direction) {
    if (current + direction < 0 || current + direction >= awards.length) return;
    const node = rail.current;
    node.scrollTo({ left: (current + direction) * node.clientWidth,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }

  return <dialog ref={dialog} className="bl-trophy-room" aria-label={year + " trophy showcase"}
    onCancel={close} onKeyDown={event => {
      if (["ArrowLeft", "ArrowRight"].includes(event.key)) {
        event.preventDefault();
        step(event.key === "ArrowLeft" ? -1 : 1);
      }
    }}>
    <header><strong>{year} season</strong><button type="button" onClick={close}>Close <BallersIcon name="close" /></button></header>
    <div className="bl-trophy-stage" aria-hidden="true" />
    <div className="bl-trophy-slides" data-no-tab-swipe ref={rail} onScroll={({ currentTarget }) => {
      if (currentTarget.clientWidth) setIndex(Math.round(currentTarget.scrollLeft / currentTarget.clientWidth));
    }}>
      {awards.map((award, i) => <article key={award._id} aria-hidden={i !== current}>
        <small>{award.month ? monthFormat.format(Date.UTC(award.year, award.month - 1, 1)) + " " : ""}{award.year}</small>
        <h2>{awardName(award.type, award.month)}</h2>
        <strong>{award.playerName}</strong>
        {Number.isFinite(award.value) && <p>{Number.isInteger(award.value) ? award.value : rating(award.value)} {award.metric}</p>}
      </article>)}
    </div>
    <footer>
      {awards.length > 1 && <button type="button" aria-label="Previous honour" aria-disabled={!current}
        onClick={() => step(-1)}><BallersIcon name="left" /></button>}
      <span aria-live="polite">{current + 1} / {awards.length}
        <span className="sr-only"> {awardName(awards[current].type, awards[current].month)} · {awards[current].playerName}</span>
      </span>
      {awards.length > 1 && <button type="button" aria-label="Next honour" aria-disabled={current === awards.length - 1}
        onClick={() => step(1)}><BallersIcon name="right" /></button>}
    </footer>
  </dialog>;
}

export default function SeasonShowcase({ year, awards }) {
  const [open, setOpen] = useState(false);
  if (!awards?.length) return null;
  const winners = new Set(awards.map(award => award.player?._id || award.player || award.playerName).filter(Boolean)).size;
  return <>
    <button className="bl-trophy-ticket" type="button" aria-haspopup="dialog" onClick={() => setOpen(true)}>
      <span><strong>{year} trophy showcase</strong>
        <small>{awards.length} {awards.length === 1 ? "honour" : "honours"} · {winners} {winners === 1 ? "player" : "players"}</small>
      </span>
      <BallersIcon name="right" />
    </button>
    {open && <TrophyRoom year={year} awards={awards} close={() => setOpen(false)} />}
  </>;
}
