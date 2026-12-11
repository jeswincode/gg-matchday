import { useId, useLayoutEffect, useRef, useState } from "react";

export default function CommunityPicker({ communities, onEnter, active }) {
  const [currentId, setCurrentId] = useState(null);
  const current = Math.max(0, communities.findIndex(community => community.id === currentId));
  const selected = communities[current];
  const cards = useRef(new Map());
  const hasFocused = useRef(false);
  const heading = useId();
  const entryCount = communities.length;

  useLayoutEffect(() => {
    if (!active || hasFocused.current || !selected) return;
    hasFocused.current = true;
    cards.current.get(selected.id)?.focus({ preventScroll: true });
  }, [active, selected]);

  function move(index) {
    const next = communities[(index + entryCount) % entryCount];
    setCurrentId(next.id);
    cards.current.get(next.id)?.focus({ preventScroll: true });
  }

  function moveWithKey(event) {
    const index = { ArrowLeft: current - 1, ArrowRight: current + 1, Home: 0, End: entryCount - 1 }[event.key];
    if (index === undefined) return;
    event.preventDefault();
    move(index);
  }

  return <section className="bl-community-picker" aria-labelledby={heading}>
    <div className="bl-picker-feature">
      <h1 id={heading}>{selected ? "Choose your community" : "Start with your community"}</h1>
      {selected ? <div className="bl-picker-highlight" key={selected.id}>
        <span aria-hidden="true">{selected.brand.monogram}</span>
        <h2>{selected.brand.name}</h2>
      </div> : <p>Create a community for your group or join one with an invitation.</p>}
    </div>
    {selected && <>
      <div className="bl-picker-track" aria-label="Your communities" role="group" onKeyDown={moveWithKey}>
        {communities.map((community, index) => {
          const difference = index - current;
          const distance = Math.abs(difference) > entryCount / 2
            ? difference - Math.sign(difference) * entryCount : difference;
          const depth = Math.abs(distance);
          return <button key={community.id} type="button" className="bl-community-plate"
            ref={node => { if (node) cards.current.set(community.id, node); else cards.current.delete(community.id); }}
            tabIndex={distance === 0 ? 0 : -1} aria-current={distance === 0 || undefined} hidden={depth > 3}
            aria-label={"Open " + community.brand.name} onClick={() => onEnter(community)}
            style={{ "--bl-distance": distance, "--bl-depth": depth }}>
            <span className="bl-plate-crest" aria-hidden="true">{community.brand.monogram}</span>
            <strong>{community.brand.name}</strong>
            <small>{community.role}</small>
          </button>;
        })}
      </div>
      {entryCount > 1 && <div className="bl-picker-controls">
        <button type="button" aria-label="Previous community" onClick={() => move(current - 1)}>←</button>
        <span>{current + 1} / {entryCount}</span>
        <button type="button" aria-label="Next community" onClick={() => move(current + 1)}>→</button>
      </div>}
      <p className="bl-picker-instructions">{entryCount > 1 ? "Use ← and → to browse. Press Enter or select a plate to open." : "Press Enter or select the plate to open."}</p>
    </>}
  </section>;
}
