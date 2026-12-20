import { useId, useLayoutEffect, useState } from "react";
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

// Only filter the parent's authorized rows. Closing discards the query without resetting its route or filters.
export function DirectorySearch({ label, items, onOpen, id, ...props }) {
  const [open, setOpen] = useState(false);
  const input = useId();
  const [query, setQuery] = useState("");
  const [alphabetical, setAlphabetical] = useState(false);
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
    viewport.addEventListener("resize", fitKeyboard);
    viewport.addEventListener("scroll", fitKeyboard);
    return () => {
      viewport.removeEventListener("resize", fitKeyboard);
      viewport.removeEventListener("scroll", fitKeyboard);
    };
  }, [active, input]);
  if (!items.length) return null;
  const term = query.trim().toLocaleLowerCase();
  const matches = open ? items.filter(item => item.name?.toLocaleLowerCase().includes(term)) : [];
  if (alphabetical) matches.sort((a, b) => a.name.localeCompare(b.name));
  function close() {
    setOpen(false);
    setQuery("");
    setAlphabetical(false);
  }
  return <>
    <button type="button" id={id} className="bl-search-trigger" aria-haspopup="dialog" data-no-tab-swipe
      onClick={event => { event.currentTarget.focus({ preventScroll: true }); setOpen(true); }} {...props}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <circle cx="10" cy="10" r="7" /><path d="m15 15 6 6" />
      </svg>{label}
    </button>
    {open && <Modal title={label} bottomSheet showBrand={false} onClose={close} className="bl-directory" initialFocusId={input}>
      <input id={input} aria-label={label} type="search" placeholder="Type a name" autoComplete="off"
        value={query} onChange={event => setQuery(event.target.value)} />
      <SectionHeader action={<button type="button" aria-pressed={alphabetical} onClick={() => setAlphabetical(!alphabetical)}>A–Z</button>}>
        {term ? `Results (${matches.length})` : alphabetical ? "All names" : "Suggestions"}
      </SectionHeader>
      {!matches.length && <StateCard>No matches. Try a shorter name.</StateCard>}
      {matches.map(item => <ActionRow key={item.id} onClick={() => {
        close();
        document.getElementById(id)?.focus({ preventScroll: true });
        onOpen(item.id);
      }}>{item.name}{item.note && <small>{item.note}</small>}</ActionRow>)}
    </Modal>}
  </>;
}
