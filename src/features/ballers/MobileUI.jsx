import { useEffectEvent, useId, useLayoutEffect, useState } from "react";
import Modal from "../../components/Modal";
import BallersIcon from "./BallersIcon";

export function BackBar({ children, onBack, className = "", ...props }) {
  return <button type="button" className={`bl-back-bar ${className}`} onClick={onBack} data-no-tab-swipe {...props}>
    <BallersIcon name="left" /> {children}
  </button>;
}

export function SectionHeader({ children, action, ...props }) {
  return <div className="bl-section-head"><h2 {...props}>{children}</h2>{action}</div>;
}

export function ActionGroup({ children, className = "" }) {
  return <div className={`bl-actions ${className}`}>{children}</div>;
}

export function ActionRow({ children, icon, className = "", ...props }) {
  return <button type="button" className={`bl-action-row ${className}`} {...props}>
    {icon && <BallersIcon name={icon} />}<span>{children}</span><BallersIcon name="right" />
  </button>;
}

export function StateCard({ children, error, loading, className = "" }) {
  return <div role={error ? "alert" : "status"} className={`bl-state-card ${className}`}>
    {loading && <span aria-hidden="true" className="bl-skeleton" />}
    {children}
  </div>;
}

export function ConfirmationSheet({ sheet, labelledBy, busy, onClose, className, children }) {
  return <dialog className={className} ref={sheet} aria-labelledby={labelledBy} onCancel={event => {
    event.preventDefault();
    if (!busy) onClose();
  }}>{children}</dialog>;
}

export function HighlightRail({ children, label, className, count }) {
  return <ul className={className} aria-label={label} data-ballers-rail={count > 1 ? "" : undefined} data-no-tab-swipe
    onKeyDown={event => {
      if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
      const item = event.target.closest("li");
      const next = event.key === "ArrowRight" ? item?.nextElementSibling : item?.previousElementSibling;
      if (!next) return;
      event.preventDefault();
      next.querySelector("button, a")?.focus({ preventScroll: true });
      next.scrollIntoView({ block: "nearest", inline: "start" });
    }}>{children}</ul>;
}

// Quick choices own one transient entry. Choosing a result replaces it in App.go.
function useChoiceSheet(id, onRestore) {
  const [open, setOpen] = useState(false);
  const reset = useEffectEvent(() => onRestore?.());
  useLayoutEffect(() => {
    function restore() {
      setOpen(window.history.state?.directory === id);
      reset();
    }
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, [id]);

  function show(event) {
    event.currentTarget.focus({ preventScroll: true });
    if (window.history.state?.directory !== id) window.history.pushState({ directory: id }, "");
    setOpen(true);
  }

  function close() {
    if (window.history.state?.directory === id) window.history.back();
    else setOpen(false);
  }
  return { open, show, close, hide: () => setOpen(false) };
}

export function FilterSheet({ id, active, children }) {
  const { open, show, close } = useChoiceSheet(id);
  return <>
    <button type="button" className="bl-ranking-options" aria-haspopup="dialog" aria-expanded={open}
      onClick={show}>
      <BallersIcon name="down" />Filters{active && " · active"}
    </button>
    {open && <Modal title="Filters" bottomSheet showBrand={false} onClose={close} className="bl-filter-sheet">
      {children}
      <button type="button" className="bl-filter-done" onClick={close}>Done</button>
    </Modal>}
  </>;
}

// Only filter the parent's authorized rows. Closing discards the query without resetting its route or filters.
export function DirectorySearch({ label, items, onOpen, id, ...props }) {

  const input = useId();
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(12);
  const [alphabetical, setAlphabetical] = useState(false);
  const { open, show, close, hide } = useChoiceSheet(id, () => {
    setLimit(12);
    setQuery("");
    setAlphabetical(false);
  });
  const active = open && items.length > 0;
  useLayoutEffect(() => {
    const viewport = window.visualViewport;
    const backdrop = active && document.getElementById(input)?.closest(".mc-sheet-backdrop");
    if (!viewport || !backdrop) return;
    function fitKeyboard() {
      backdrop.style.setProperty("--bl-visible-height", viewport.height + "px");
      backdrop.style.setProperty("--bl-visible-top", viewport.offsetTop + "px");
    }
    fitKeyboard();
    const trigger = document.getElementById(id).getBoundingClientRect();
    const sheet = backdrop.querySelector(".bl-directory");
    const box = sheet.getBoundingClientRect();
    sheet.style.setProperty("--bl-from", `translate(${trigger.left - box.left}px, ${trigger.top - box.top}px) scale(${trigger.width / box.width}, ${trigger.height / box.height})`);
    viewport.addEventListener("resize", fitKeyboard);
    viewport.addEventListener("scroll", fitKeyboard);
    return () => {
      viewport.removeEventListener("resize", fitKeyboard);
      viewport.removeEventListener("scroll", fitKeyboard);
    };
  }, [active, id, input]);
  if (!items.length) return null;
  const term = query.trim().toLocaleLowerCase();
  const matches = open ? items.filter(item => item.name?.toLocaleLowerCase().includes(term)) : [];
  if (alphabetical) matches.sort((a, b) => a.name.localeCompare(b.name));
  function choose(item) {
    hide();
    document.getElementById(id)?.focus({ preventScroll: true });
    onOpen(item.id);
  }
  return <>
    <button type="button" id={id} className="bl-search-trigger" aria-haspopup="dialog"
      onClick={show} {...props}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <circle cx="10" cy="10" r="7" /><path d="m15 15 6 6" />
      </svg>{label}
    </button>
    {open && <Modal title={label} bottomSheet showBrand={false} onClose={close} className="bl-directory" initialFocusId={input}>
      <input id={input} aria-label={label} type="search" placeholder="Type a name" autoComplete="off"
        value={query} enterKeyHint="search" onChange={event => { setQuery(event.target.value); setLimit(12); }}
        onKeyDown={event => {
          if (event.key === "Enter" && !event.nativeEvent.isComposing && term && matches.length === 1) {
            event.preventDefault();
            choose(matches[0]);
          }
        }} />
      <SectionHeader action={<button type="button" aria-pressed={alphabetical} onClick={() => setAlphabetical(!alphabetical)}>A–Z</button>}>
        {term ? `Results (${matches.length})` : alphabetical ? "All names" : "Suggestions"}
      </SectionHeader>
      {!matches.length && <StateCard>No matches. Try a shorter name.</StateCard>}
      {matches.slice(0, limit).map(item => <ActionRow key={item.id} onClick={() => choose(item)}>
        {item.name}{item.note && <small>{item.note}</small>}
      </ActionRow>)}
      {matches.length > limit && <button type="button" className="bl-show-results" onClick={() => setLimit(limit + 12)}>
        Show more · {matches.length - limit} remaining
      </button>}
    </Modal>}
  </>;
}
