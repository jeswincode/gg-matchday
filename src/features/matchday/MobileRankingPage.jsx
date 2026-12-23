import { BackBar } from "../ballers/MobileUI";
import { useLayoutEffect, useRef } from "react";
import BallersIcon from "../ballers/BallersIcon";
import "./mobile-ranking-features.css";

export function HonourRow({ title, player, note, value, onPlayer, rowId, icon = "trophy", illustration, featured = false }) {
  const playerId = player?.playerId || player?._id;
  const name = player?.name || player?.playerName;
  const contents = <>
    <span className="bl-honour-icon">{illustration || <BallersIcon name={icon} />}</span>
    <span className="bl-honour-copy">
      <strong>{title}</strong>
      {name && <span>{name}</span>}
      {note && <small>{note}</small>}
    </span>
    {value != null && <b className="bl-honour-value">{value}</b>}
    {playerId && <BallersIcon name="right" />}
  </>;

  return <li data-featured-honour={featured || undefined}>
    {playerId ? <button type="button" className="bl-ranking-feature-row bl-honour-row" id={rowId}
      data-mobile-ranking-return data-no-tab-swipe onClick={event => {
        event.currentTarget.focus({ preventScroll: true });
        onPlayer(playerId);
      }}>{contents}</button> : <div className="bl-ranking-feature-row bl-honour-row">{contents}</div>}
  </li>;
}

export default function MobileRankingPage({ title, headingId, community, onBack, backLabel, children }) {
  const heading = useRef(null);
  useLayoutEffect(() => { heading.current.focus({ preventScroll: true }); }, [headingId]);
  return <section className="bl-ranking-feature" aria-labelledby={headingId}>
    <BackBar className="bl-ranking-back" onBack={onBack}>Back to {backLabel}</BackBar>
    <h1 id={headingId} ref={heading} tabIndex={-1}>{title}</h1>
    {community && <p className="bl-ranking-context">{community}</p>}
    <div className="bl-ranking-feature-content">{children}</div>
  </section>;
}
