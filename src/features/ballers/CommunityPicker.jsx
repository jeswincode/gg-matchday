import { useId, useLayoutEffect, useRef, useState } from "react";
import BallersIcon from "./BallersIcon";

function visibleStart(current, length, width) {
  return Math.max(0, Math.min(current - Math.floor(width / 2), length - width));
}

export default function CommunityPicker({ communities, onEnter, onAdd, active }) {
  const [currentKey, setCurrentKey] = useState(null);
  const count = Math.max(5, communities.length + 1);
  const leading = Math.max(0, Math.floor((5 - communities.length) / 2));
  const slots = Array.from({ length: count }, (_, index) => {
    const community = communities[index - leading];
    return { key: community?.id ?? "add-" + index, community };
  });
  const remembered = slots.findIndex(slot => slot.key === currentKey);
  const current = remembered < 0 ? leading : remembered;
  const selected = slots[current].community;
  const selectedKey = slots[current].key;
  const wideStart = visibleStart(current, count, 5);
  const compactStart = visibleStart(current, count, 3);
  const cards = useRef(new Map());
  const hasFocused = useRef(false);
  const focusRequested = useRef(false);
  const heading = useId();
  const instructions = useId();

  useLayoutEffect(() => {
    if (!active || (hasFocused.current && !focusRequested.current)) return;
    hasFocused.current = true;
    focusRequested.current = false;
    cards.current.get(selectedKey)?.focus({ preventScroll: true });
  }, [active, selectedKey]);

  function move(index) {
    if (index === current || index < 0 || index >= count) return;
    focusRequested.current = true;
    setCurrentKey(slots[index].key);
  }

  function moveWithKey(event) {
    const index = { ArrowLeft: current - 1, ArrowRight: current + 1, Home: 0, End: count - 1 }[event.key];
    if (index === undefined) return;
    event.preventDefault();
    move(index);
  }

  return <section className="bl-community-picker" aria-labelledby={heading}>
    <div className="bl-picker-feature">
      <h1 id={heading}>{communities.length ? "Choose your community" : "Start with your community"}</h1>
      <div className="bl-picker-highlight" key={selectedKey} data-empty={selected ? undefined : ""}>
        <div className="bl-picker-large-crest" aria-hidden="true">
          {selected ? selected.brand.monogram : <BallersIcon name="record" />}
        </div>
        <h2>{selected ? selected.brand.name : "Create or join a community"}</h2>
      </div>
    </div>
    <p className="sr-only" id={instructions}>Use Left and Right to browse. Press Enter to open the current panel.</p>
    <div className="bl-picker-track" aria-label="Your communities" role="group" onKeyDown={moveWithKey}
      style={{ "--bl-wide-active": current - wideStart - 2, "--bl-compact-active": current - compactStart - 1 }}>
      {slots.map(({ key, community }, index) => {
        const wide = index - wideStart;
        const compact = index - compactStart;
        return <button key={key} type="button" className="bl-community-plate"
          ref={node => { if (node) cards.current.set(key, node); else cards.current.delete(key); }}
          tabIndex={index === current ? 0 : -1} aria-current={index === current || undefined}
          data-wide={wide >= 0 && wide < 5 ? "" : undefined}
          data-compact={compact >= 0 && compact < 3 ? "" : undefined}
          data-empty={community ? undefined : ""}
          aria-describedby={index === current ? instructions : undefined}
          aria-label={community ? "Open " + community.brand.name : "Create or join a community, panel " + (index + 1)}
          aria-haspopup={community ? undefined : "dialog"}
          onFocus={() => { if (index === current && currentKey !== key) setCurrentKey(key); }}
          onClick={() => community ? onEnter(community) : onAdd()}
          style={{ "--bl-wide-slot": wide - 2, "--bl-wide-depth": Math.abs(wide - 2),
            "--bl-compact-slot": compact - 1, "--bl-compact-depth": Math.abs(compact - 1) }}>
          <span className="bl-card-face">
            {community ? <>
              <span className="bl-plate-crest" aria-hidden="true">{community.brand.monogram}</span>
              <span className="bl-plate-caption"><strong>{community.brand.name}</strong><small>{community.role}</small></span>
            </> : <span className="bl-plate-crest" aria-hidden="true"><BallersIcon name="record" /></span>}
          </span>
        </button>;
      })}
    </div>
    <div className="bl-picker-controls">
      <button type="button" className="bl-round-action" aria-label="Previous community" title="Previous community"
        disabled={current === 0} onClick={() => move(current - 1)}><BallersIcon name="left" /></button>
      <span role="status" aria-label="Community panel position">{current + 1} / {count}</span>
      <button type="button" className="bl-round-action" aria-label="Next community" title="Next community"
        disabled={current === count - 1} onClick={() => move(current + 1)}><BallersIcon name="right" /></button>
    </div>
  </section>;
}
