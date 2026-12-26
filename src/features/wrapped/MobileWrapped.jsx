import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import BallersIcon from "../ballers/BallersIcon";
import { ALL_STARS_BALL_SMALL } from "../companion/allStarsBall";
import { prepareWrappedCompanion } from "../companion/wrappedCompanionBridge";
import useWrappedRelease, { validWrappedRecap, wrappedPath } from "./useWrappedRelease";
import { api } from "../../lib/api";
import "./mobile-wrapped.css";

const historyKey = "home-wrapped";
const legacyHistoryKey = "home-wrapped-2026";
let loadDialog;
function preloadDialog() {
  loadDialog ??= import("./WrappedDialog.jsx").catch(error => {
    loadDialog = null;
    throw error;
  });
  return loadDialog;
}
function stripHistory() {
  if (![historyKey, legacyHistoryKey].includes(window.history.state?.directory)) return;
  const state = { ...window.history.state };
  delete state.directory;
  delete state.wrappedYear;
  window.history.replaceState(state, "");
}

export default function MobileWrapped({ active, scope, communityName }) {
  const latest = useWrappedRelease(active, scope);
  const [selectedYear, setSelectedYear] = useState(null);
  const archived = useWrappedRelease(active && selectedYear !== null, scope, selectedYear);
  const data = latest ? (selectedYear === null ? latest : archived) : null;
  const years = latest?.availableYears || (latest ? [latest.year] : []);
  const opener = useRef(null);
  const ballImage = useRef(null);
  const pending = useRef(null);
  const closing = useRef(false);
  const returnAllowed = useRef(false);
  const [Dialog, setDialog] = useState(null);
  const [entry, setEntry] = useState(null);
  const [opening, setOpening] = useState(false);
  const [message, setMessage] = useState("");
  const [ticketLit, setTicketLit] = useState(false);
  const hasData = Boolean(data);

  useEffect(() => {
    if (!active || !hasData || !opener.current) return;
    let intersecting = false;
    const update = () => setTicketLit(intersecting && !document.hidden);
    const observer = new IntersectionObserver(entries => {
      intersecting = Boolean(entries[0]?.isIntersecting);
      update();
    }, { threshold: .15 });
    observer.observe(opener.current);
    document.addEventListener("visibilitychange", update);
    return () => { observer.disconnect(); document.removeEventListener("visibilitychange", update); };
  }, [active, hasData]);
  const getOrigin = () => opener.current?.getBoundingClientRect();

  useLayoutEffect(() => {
    returnAllowed.current = Boolean(active && data);
    return () => { returnAllowed.current = false; };
  }, [active, data]);

  const restoreFocus = useCallback(() => {
    const button = opener.current;
    const canReturn = () => returnAllowed.current && opener.current === button &&
      button?.isConnected && !button.disabled && !button.closest("[inert], [hidden]") &&
      button.getClientRects().length > 0 && window.history.state?.directory !== historyKey;
    if (!canReturn()) return;
    button.focus({ preventScroll: true });
    // Same-document history traversal can restore browser focus after the
    // popstate callback. Retry once on the next paint, but never override a
    // different control that the user has already focused.
    requestAnimationFrame(() => {
      if (canReturn() && [document.body, document.documentElement, button].includes(document.activeElement)) {
        button.focus({ preventScroll: true });
      }
    });
  }, []);

  async function launch(intro, pushHistory) {
    if (!active || !data || entry || pending.current) return;
    const request = { controller: new AbortController() };
    pending.current = request;
    opener.current?.focus({ preventScroll: true });
    setOpening(true);
    setMessage("");
    const timeout = setTimeout(() => request.controller.abort(), 30_000);
    try {
      // Re-read the requested edition every time, so even a later historical
      // correction is reflected without saving a duplicate story or video.
      // Pin the visible ticket's year even if the next edition unlocks
      // while its release metadata is still in flight. Older backends
      // support only the unqualified endpoint during a rolling deployment.
      const year = data.year;
      const path = wrappedPath(data.archiveSupported ? year : selectedYear);
      const [module, recap] = await Promise.all([
        preloadDialog(),
        api(path, { cache: "no-store", signal: request.controller.signal }),
      ]);
      if (pending.current !== request) return;
      if (!validWrappedRecap(recap, year))
        throw new Error("Wrapped edition is unavailable.");
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const origin = getOrigin();
      const animated = intro && !reduced && Boolean(origin);
      // Prepare the actual dock actor before the dialog makes the app inert.
      const session = animated ? prepareWrappedCompanion() : null;
      if (pushHistory && window.history.state?.directory !== historyKey) {
        window.history.pushState({ ...window.history.state, directory: historyKey, wrappedYear: recap.year }, "");
      }
      setDialog(() => module.default);
      setEntry({ data: recap, intro: animated, reduced, run: { origin, session, ballImage: ballImage.current } });
    } catch {
      if (pending.current === request) {
        setMessage("Couldn't open Wrapped. Tap to try again.");
        stripHistory();
      }
    } finally {
      clearTimeout(timeout);
      if (pending.current === request) {
        pending.current = null;
        setOpening(false);
      }
    }
  }

  function close() {
    if (closing.current) return;
    pending.current?.controller.abort();
    pending.current = null;
    if (window.history.state?.directory === historyKey && window.history.length > 1) {
      // Let same-URL Back finish before unmounting; restoring focus before
      // that traversal can be undone by the browser's restored history state.
      closing.current = true;
      window.history.back();
      return;
    }
    stripHistory();
    entry?.run.session?.release();
    setOpening(false);
    setEntry(null);
  }

  const onHistory = useEffectEvent(() => {
    closing.current = false;
    if (window.history.state?.directory === historyKey && window.history.state?.wrappedYear === data?.year && active && data) launch(false, false);
    else {
      stripHistory();
      pending.current?.controller.abort();
      pending.current = null;
      entry?.run.session?.release();
      setOpening(false);
      setEntry(null);
    }
  });
  const resetInactive = useEffectEvent(() => {
    entry?.run.session?.release();
    setEntry(null);
    setOpening(false);
  });
  useLayoutEffect(() => {
    if (!active || !data || (entry?.data.preview && data.revealed && !data.preview)) {
      // Close a provisional admin story at the release boundary; the next
      // open must use the authoritative final recap, not the old snapshot.
      // Stale/forged same-URL Forward entries cannot bypass a server gate.
      stripHistory();
      pending.current?.controller.abort();
      pending.current = null;
      closing.current = false;
      let cancelled = false;
      queueMicrotask(() => { if (!cancelled) resetInactive(); });
      return () => { cancelled = true; };
    }
  }, [active, data, entry?.data.preview]);
  // When authorization or the active Home scope disappears, the dialog
  // unmounts immediately and its lease, canvas and inputs are disposed.
  const cleanup = useEffectEvent(() => {
    pending.current?.controller.abort();
    pending.current = null;
    closing.current = false;
    entry?.run.session?.release();
    stripHistory();
  });
  useEffect(() => {
    window.addEventListener("popstate", onHistory);
    return () => {
      window.removeEventListener("popstate", onHistory);
      cleanup();
    };
  }, []);

  const open = active && Boolean(data && entry && Dialog) && !(entry?.data.preview && data?.revealed && !data?.preview) && window.history.state?.directory === historyKey;
  if (!latest) return null;
  const chooser = years.length > 1 && <label className="bl-wrapped-year-picker">
    <span>Wrapped archive</span>
    <select aria-label="Wrapped season" value={selectedYear ?? latest.year} disabled={opening || open}
      onChange={event => setSelectedYear(Number(event.target.value) === latest.year ? null : Number(event.target.value))}>
      {years.map(year => <option key={year} value={year}>{year}{year === latest.year ? " · Latest" : year > latest.year ? " · Preview" : ""}</option>)}
    </select>
  </label>;
  if (!data) return <>{chooser}<p className="bl-wrapped-year-loading" role="status">Preparing season recap…</p></>;
  return <>
    {chooser}
    {/* Decode the same lightweight skill ball before a reveal; no ball art on
        the ticket itself. The intro can draw it before the large asset loads. */}
    <img ref={ballImage} src={ALL_STARS_BALL_SMALL} alt="" hidden decoding="async" />
    <button ref={opener} type="button" className="bl-wrapped-ticket" aria-label={`Open Ballers Wrapped ${data.year}`}
      aria-haspopup="dialog" aria-expanded={Boolean(open)} aria-busy={opening || undefined}
      data-wrap-lit={active && ticketLit && !open && !opening || undefined}
      disabled={!active} aria-disabled={opening || undefined} onClick={() => launch(true, true)}
      onPointerEnter={() => { if (!opening) preloadDialog().catch(() => {}); }}>
      <span className="bl-wrapped-ticket-copy">
        <span className="bl-wrapped-ticket-kicker"><i aria-hidden="true" /> {data.preview ? "ADMIN PREVIEW" : "SEASON RECAP"} · {data.year}</span>
        <strong>WRAPPED.</strong>
        <small>{opening ? "Opening your season…" : message || (data.preview ? "Private · provisional stats" : data.year === latest.year ? "Happy New Year!" : "Revisit your season")}</small>
      </span>
      <span className="bl-wrapped-ticket-scene" aria-hidden="true"><i /><b /><em /></span>
      <span className="bl-wrapped-ticket-stub" aria-hidden="true"><BallersIcon name="right" /></span>
    </button>
    {open && <Dialog entry={entry} communityName={communityName} onClose={close} restoreFocus={restoreFocus} />}
  </>;
}
