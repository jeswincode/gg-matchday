import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { api } from "../../lib/api";
import { foundingCommunityId } from "../../../shared/foundingCommunity";
import BallersIcon from "./BallersIcon";
import { ballersMark } from "./entryAppearance";
import useBallersMobile from "./useBallersMobile";

const pointerQuery = "(any-hover: hover) and (any-pointer: fine)";
const motionQuery = "(prefers-reduced-motion: no-preference)";
const formatTotal = new Intl.NumberFormat();
const statLabels = [["matches", "Games played"], ["goals", "Total goals"], ["players", "Total players"]];

function visibleStart(current, length, width) {
  return Math.max(0, Math.min(current - Math.floor(width / 2), length - width));
}

function useCommunityTotals(visibleIds) {
  const [totals, setTotals] = useState({});
  useEffect(() => {
    if (!visibleIds) return;
    let disposed = false;
    function refresh() {
      if (document.hidden) return;
      for (const id of visibleIds.split(",")) {
        const path = id === foundingCommunityId ? "/stats/overview" : "/workspaces/" + id + "/stats/overview";
        // The workspace overview already scopes the roster and canonical match scores.
        void api(path).then(data => {
          if (!disposed) setTotals(current => current[id] === data ? current : { ...current, [id]: data });
        }, () => {
          if (!disposed) setTotals(current => current[id] ? current : { ...current, [id]: null });
        });
      }
    }
    refresh();
    const timer = window.setInterval(refresh, 45_000);
    window.addEventListener("focus", refresh);
    return () => {
      disposed = true;
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [visibleIds]);
  return totals;
}

export function CommunityTotals({ totals }) {
  return <dl className="bl-picker-totals" aria-label="Community totals">
    {statLabels.map(([key, label]) =>
      <div key={key}><dt>{label}</dt><dd>{Number.isFinite(totals?.[key]) ? formatTotal.format(totals[key]) : "—"}</dd></div>)}
  </dl>;
}

function PlateArtwork({ community, totals, metadata, compact }) {
  return community ? <>
    <span className="bl-plate-crest-slot" aria-hidden="true">
      <span className="bl-plate-crest">{community.brand.monogram}</span>
    </span>
    <span className="bl-plate-caption">
      <strong>{community.brand.name}</strong>
      {compact && <span className="bl-plate-totals" id={metadata && metadata + "-totals"}>
        {statLabels.map(([key, label]) =>
          <span key={key}><b>{Number.isFinite(totals?.[key]) ? formatTotal.format(totals[key]) : "—"}</b><small>{label}</small></span>)}
      </span>}
      <span className="bl-plate-meta" id={metadata}>
        <small>{community.role}</small>
        {!compact && Number.isFinite(totals?.players) && <small>
          <BallersIcon name="players" />{formatTotal.format(totals.players)}<span className="sr-only"> players</span>
        </small>}
      </span>
    </span>
  </> : <span className="bl-plate-add" aria-hidden="true">
    <span className="bl-plate-crest"><BallersIcon name="record" /></span>
    {compact && <strong>Create or join a community</strong>}
  </span>;
}

export default function CommunityPicker({ communities, onEnter, onAdd, onFooter, theme, active, arrival }) {
  const mobile = useBallersMobile();
  const [currentKey, setCurrentKey] = useState(null);
  const [hoverKey, setHoverKey] = useState(null);
  const count = Math.max(5, communities.length + 1);
  const leading = Math.max(0, Math.floor((5 - communities.length) / 2));
  const slots = Array.from({ length: count }, (_, index) => {
    const community = communities[index - leading];
    return { key: community?.id ?? "add-" + index, community };
  });
  const remembered = slots.findIndex(slot => slot.key === currentKey);
  const current = remembered < 0 ? leading : remembered;
  const selectedKey = slots[current].key;
  const wideStart = visibleStart(current, count, 5);
  const compactStart = visibleStart(current, count, 3);
  const visible = slots.slice(wideStart, wideStart + 5);
  const hovered = visible.findIndex(slot => slot.key === hoverKey);
  const selected = slots[current].community;
  const totals = useCommunityTotals(visible.map(slot => slot.community?.id).filter(Boolean).join(","));
  const deck = useRef(null);
  const track = useRef(null);
  const scrollTimer = useRef(0);
  const feature = useRef(null);
  const cards = useRef(new Map());
  const pointer = useRef({ frame: 0, card: null, fine: null, motion: null });
  const hasFocused = useRef(false);
  const focusRequested = useRef(false);
  const heading = useId();
  const instructions = useId();
  const reflectionShift = arrival && (arrival.destination.x + arrival.destination.width / 2 -
    arrival.source.x - arrival.source.width / 2);

  function centerPlate(card) {
    const rail = track.current;
    if (!rail || !card) return;
    rail.scrollTo({ left: card.offsetLeft + (card.offsetWidth - rail.clientWidth) / 2, behavior: "instant" });
  }

  useLayoutEffect(() => {
    if (!mobile) return;
    const rail = track.current;
    function centerCurrent() { centerPlate(rail.querySelector('[aria-current="true"]')); }
    centerCurrent();
    const observer = new ResizeObserver(centerCurrent);
    observer.observe(rail);
    return () => { observer.disconnect(); window.clearTimeout(scrollTimer.current); };
  }, [mobile]);

  function updateSwipedPlate() {
    if (!mobile || !active) return;
    window.clearTimeout(scrollTimer.current);
    scrollTimer.current = window.setTimeout(() => {
      const rail = track.current;
      if (!rail) return;
      const midpoint = rail.scrollLeft + rail.clientWidth / 2;
      let distance = Infinity;
      let closest = selectedKey;
      for (const [key, card] of cards.current) {
        const offset = Math.abs(card.offsetLeft + card.offsetWidth / 2 - midpoint);
        if (offset < distance) { closest = key; distance = offset; }
      }
      setCurrentKey(closest);
    }, 150);
  }

  useLayoutEffect(() => {
    if (!active || (hasFocused.current && !focusRequested.current)) return;
    hasFocused.current = true;
    focusRequested.current = false;
    cards.current.get(selectedKey)?.focus({ preventScroll: true });
  }, [active, selectedKey]);

  function move(index) {
    resetHover();
    if (index === current || index < 0 || index >= count) return;
    focusRequested.current = true;
    setCurrentKey(slots[index].key);
    if (mobile) {
      window.clearTimeout(scrollTimer.current);
      centerPlate(cards.current.get(slots[index].key));
    }
  }

  function moveWithKey(event) {
    const index = { ArrowLeft: current - 1, ArrowRight: current + 1, Home: 0, End: count - 1 }[event.key];
    if (index === undefined) return;
    event.preventDefault();
    move(index);
  }

  useEffect(() => {
    const state = pointer.current;
    state.fine = matchMedia(pointerQuery);
    state.motion = matchMedia(motionQuery);
    return () => cancelAnimationFrame(state.frame);
  }, []);

  function followCard(event, key) {
    const state = pointer.current;
    if (!active || event.pointerType !== "mouse" || !state.fine?.matches) return;
    const card = event.currentTarget;
    const { clientX, clientY } = event;
    if (state.card !== card) {
      setHoverKey(key);
      state.card = card;
    }
    if (!state.motion.matches) return;
    cancelAnimationFrame(state.frame);
    state.frame = requestAnimationFrame(() => {
      const bounds = card.getBoundingClientRect();
      const normalized = (value, origin, length) => Math.max(-1, Math.min(1, 2 * (value - origin) / length - 1)).toFixed(3);
      deck.current?.style.setProperty("--bl-card-x", normalized(clientX, bounds.left, bounds.width));
      deck.current?.style.setProperty("--bl-card-y", normalized(clientY, bounds.top, bounds.height));
    });
  }

  function resetHover() {
    const state = pointer.current;
    cancelAnimationFrame(state.frame);
    state.card = null;
    deck.current?.style.removeProperty("--bl-card-x");
    deck.current?.style.removeProperty("--bl-card-y");
    setHoverKey(null);
  }

  function openPlate(event, community, index) {
    if (!active) return;
    if (!community) return onAdd();
    if (index !== current) return move(index);
    if (mobile) return onEnter(community);
    const source = event.currentTarget.querySelector(".bl-card-face").getBoundingClientRect();
    const destination = feature.current.getBoundingClientRect();
    onEnter(community, { source, destination, trigger: event.currentTarget, totals: totals[community.id] });
  }

  return <section className="bl-community-picker" aria-labelledby={heading} ref={deck}
    data-selected-hover={hoverKey === selectedKey || undefined}
    style={{ "--bl-hover-slot": hovered === -1 ? 0 : hovered - (current - wideStart), "--bl-panel-focus": hovered === -1 ? 0 : 1 }}>
    <div className="bl-picker-feature">
      <h1 id={heading}>{communities.length ? "Choose your community" : "Start with your community"}</h1>
      {!mobile && <div className="bl-picker-highlight" ref={feature} data-empty={selected ? undefined : ""}>
        <div className="bl-feature-glass">
          <span className="bl-feature-sweep" aria-hidden="true" />
          <div className="bl-picker-large-crest" aria-hidden="true">
            {selected ? selected.brand.monogram : <BallersIcon name="record" />}
          </div>
          <div className="bl-feature-content" key={selectedKey}>
            <h2>{selected ? selected.brand.name : "Create or join a community"}</h2>
            {selected && <CommunityTotals totals={totals[selected.id]} />}
          </div>
          <button type="button" className="bl-feature-open" disabled={!active}
            aria-label={selected ? "Enter " + selected.brand.name : "Create or join a community from the featured card"}
            onClick={() => cards.current.get(selectedKey)?.click()} />
        </div>
      </div>}
    </div>
    <p className="sr-only" id={instructions}>{mobile ? "Swipe or use Left and Right to select a community. Tap the selected card or press Enter to open it." : "Use Left and Right to select a community. Click the selected panel or press Enter to open it."}</p>
    <div className="bl-picker-track" ref={track} aria-label="Your communities" role="group" onScroll={updateSwipedPlate}
      onKeyDown={moveWithKey} onPointerLeave={resetHover}
      style={{ "--bl-wide-active": current - wideStart - 2, "--bl-compact-active": current - compactStart - 1 }}>
      {slots.map(({ key, community }, index) => {
        const wide = index - wideStart;
        const compact = index - compactStart;
        const metadata = community && instructions + "-" + key;
        const description = [index === current && instructions, mobile && metadata && metadata + "-totals", metadata].filter(Boolean).join(" ") || undefined;
        return <button key={key} type="button" className="bl-community-plate"
          ref={node => { if (node) cards.current.set(key, node); else cards.current.delete(key); }}
          tabIndex={index === current ? 0 : -1} aria-current={index === current || undefined}
          data-preview={hoverKey === key || undefined}
          data-lifted={arrival?.community.id === key || undefined}
          data-wide={wide >= 0 && wide < 5 ? "" : undefined}
          data-compact={compact >= 0 && compact < 3 ? "" : undefined}
          data-empty={community ? undefined : ""}
          aria-describedby={description}
          aria-label={community ? (index === current ? "Open " : "Select ") + community.brand.name : "Create or join a community, panel " + (index + 1)}
          aria-haspopup={community ? undefined : "dialog"}
          onPointerEnter={event => followCard(event, key)}
          onPointerMove={event => followCard(event, key)}
          onClick={event => openPlate(event, community, index)}
          style={{ "--bl-reflection-shift": arrival?.community.id === key ? reflectionShift + "px" : undefined,
            "--bl-wide-slot": wide - 2, "--bl-wide-depth": Math.abs(wide - 2),
            "--bl-compact-slot": compact - 1, "--bl-compact-depth": Math.abs(compact - 1) }}>
          <span className="bl-card-face">
            <span className="bl-card-surface">
              <span className="bl-card-sweep" aria-hidden="true" />
              <PlateArtwork community={community} totals={totals[key]} metadata={metadata} compact={mobile} />
            </span>
            <span className="bl-card-reflection" aria-hidden="true">
              <span className="bl-card-surface">
                <PlateArtwork community={community} totals={totals[key]} compact={mobile} />
              </span>
            </span>
          </span>
        </button>;
      })}
    </div>
    <div className="bl-picker-toolbar">
      <a className="bl-round-action bl-picker-home" href="/" aria-label="Ballers home">
        <img src={ballersMark(theme)} alt="" width="26" height="26" />
      </a>
      <div className="bl-picker-controls" aria-label="Community navigation" role="group">
        <button type="button" className="bl-round-action" aria-label="Previous community" title="Previous community"
          disabled={current === 0} onClick={() => move(current - 1)}><BallersIcon name="left" /></button>
        <button type="button" className="bl-round-action" aria-label="Next community" title="Next community"
          disabled={current === count - 1} onClick={() => move(current + 1)}><BallersIcon name="right" /></button>
      </div>
      <button type="button" className="bl-round-action bl-picker-footer-link" aria-label="View Ballers app download" onClick={onFooter}>
        <BallersIcon name="down" />
      </button>
    </div>
  </section>;
}
