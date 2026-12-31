import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import BallersIcon from "../ballers/BallersIcon";
import { HighlightRail } from "../ballers/MobileUI";
import { validWrappedYear, wrappedReleaseAt } from "../../../shared/wrappedRelease";
import { ALL_STARS_BALL_SMALL } from "../companion/allStarsBall";
import { prepareWrappedCompanion } from "../companion/wrappedCompanionBridge";
import { hasSeenWrapped } from "./wrappedSeen";
import useWrappedRelease, { validWrappedRecap, wrappedPath } from "./useWrappedRelease";
import { api } from "../../lib/api";
import "./mobile-wrapped.css";

const homeHistoryKey = "home-wrapped";
const archiveHistoryKey = "you-wrapped-story";
const legacyHistoryKey = "home-wrapped-2026";
let loadDialog;
function preloadDialog() {
  loadDialog ??= import("./WrappedDialog.jsx").catch(error => {
    loadDialog = null;
    throw error;
  });
  return loadDialog;
}
function stripHistory(historyKey) {
  const key = window.history.state?.directory;
  if (key !== historyKey && !(historyKey === homeHistoryKey && key === legacyHistoryKey)) return;
  const state = { ...window.history.state };
  delete state.directory;
  delete state.wrappedYear;
  window.history.replaceState(state, "");
}

export default function MobileWrapped({ active, scope, communityName, archive = false }) {
  const historyKey = archive ? archiveHistoryKey : homeHistoryKey;
  const { data, kind } = useWrappedRelease(active, scope);
  const years = (Array.isArray(data?.availableYears) ? data.availableYears : data ? [data.year] : []).filter(validWrappedYear);
  const released = years.filter(year => wrappedReleaseAt(year) <= data?.serverNow).sort((a,b) => b-a);
  // Only verified admin metadata can advertise a private unclosed edition.
  // Keep it separate from the released season collection.
  const previewYear = years.find(year => wrappedReleaseAt(year) > data?.serverNow);
  const canOpen = year => archive ? years.includes(year) : year === data?.year;
  const collection = useRef(null);
  const opener = useRef(null);
  const ballImage = useRef(null);
  const pending = useRef(null);
  const closing = useRef(false);
  const returnAllowed = useRef(false);
  const [Dialog, setDialog] = useState(null);
  const [entry, setEntry] = useState(null);
  const [openingYear, setOpeningYear] = useState(null);
  const opening = openingYear !== null;
  const [message, setMessage] = useState("");
  const [ticketLit, setTicketLit] = useState(false);
  const hasData = Boolean(data);
  const previewEnded = Boolean(entry?.data.preview &&
    (!years.includes(entry.data.year) || wrappedReleaseAt(entry.data.year) <= data?.serverNow));

  useEffect(() => {
    if (archive || !active || !hasData || !opener.current) return;
    let intersecting = false;
    const update = () => setTicketLit(intersecting && !document.hidden);
    const observer = new IntersectionObserver(entries => {
      intersecting = Boolean(entries[0]?.isIntersecting);
      update();
    }, { threshold: .15 });
    observer.observe(opener.current);
    document.addEventListener("visibilitychange", update);
    return () => { observer.disconnect(); document.removeEventListener("visibilitychange", update); };
  }, [active, archive, hasData]);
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
  }, [historyKey]);

  async function launch(intro, pushHistory, year = data?.year, target = opener.current) {
    if (!active || !data || !canOpen(year) || entry || pending.current) return;
    const request = { controller: new AbortController() };
    pending.current = request;
    opener.current = target;
    opener.current?.focus({ preventScroll: true });
    setOpeningYear(year);
    setMessage("");
    const timeout = setTimeout(() => request.controller.abort(), 30_000);
    try {
      // Re-read the requested edition every time, so even a later historical
      // correction is reflected without saving a duplicate story or video.
      // Pin the visible ticket's year even if the next edition unlocks
      // while its release metadata is still in flight. Older backends
      // support only the unqualified endpoint during a rolling deployment.
      const path = wrappedPath(data.archiveSupported ? year : null);
      const [module, recap] = await Promise.all([
        preloadDialog(),
        api(path, { cache: "no-store", signal: request.controller.signal }),
      ]);
      if (pending.current !== request) return;
      if (!validWrappedRecap(recap, year) || (archive && released.includes(year) && !recap.revealed))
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
      setEntry({ data: recap, scope, returning: hasSeenWrapped(scope, recap), intro: animated, reduced, run: { origin, session, ballImage: ballImage.current } });
    } catch {
      if (pending.current === request) {
        setMessage("Couldn't open Wrapped. Tap to try again.");
        stripHistory(historyKey);
      }
    } finally {
      clearTimeout(timeout);
      if (pending.current === request) {
        pending.current = null;
        setOpeningYear(null);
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
    stripHistory(historyKey);
    entry?.run.session?.release();
    setOpeningYear(null);
    setEntry(null);
  }

  const onHistory = useEffectEvent(() => {
    closing.current = false;
    const year = window.history.state?.wrappedYear;
    if (window.history.state?.directory === historyKey && canOpen(year) && active && data) {
      const target = archive ? collection.current?.querySelector(`[data-wrapped-year="${year}"]`) : opener.current;
      if (target) launch(false, false, year, target);
    }
    else {
      stripHistory(historyKey);
      pending.current?.controller.abort();
      pending.current = null;
      entry?.run.session?.release();
      setOpeningYear(null);
      setEntry(null);
    }
  });
  const resetInactive = useEffectEvent(() => {
    entry?.run.session?.release();
    setEntry(null);
    setOpeningYear(null);
  });
  useLayoutEffect(() => {
    if (!active || !data || previewEnded) {
      // Close a provisional admin story at the release boundary; the next
      // open must use the authoritative final recap, not the old snapshot.
      // Stale/forged same-URL Forward entries cannot bypass a server gate.
      stripHistory(historyKey);
      pending.current?.controller.abort();
      pending.current = null;
      closing.current = false;
      let cancelled = false;
      queueMicrotask(() => { if (!cancelled) resetInactive(); });
      return () => { cancelled = true; };
    }
  }, [active, data, previewEnded, historyKey]);
  // When authorization or the active Home scope disappears, the dialog
  // unmounts immediately and its lease, canvas and inputs are disposed.
  const cleanup = useEffectEvent(() => {
    pending.current?.controller.abort();
    pending.current = null;
    closing.current = false;
    entry?.run.session?.release();
    stripHistory(historyKey);
  });
  useEffect(() => {
    window.addEventListener("popstate", onHistory);
    return () => {
      window.removeEventListener("popstate", onHistory);
      cleanup();
    };
  }, []);

  const open = active && Boolean(data && entry && Dialog) && !previewEnded && window.history.state?.directory === historyKey;
  if (archive) {
    const card = (year, preview = false) => <button type="button" className="bl-wrapped-archive-card"
      data-wrapped-year={year} aria-label={`Open Ballers Wrapped ${year}${preview ? " admin preview" : ""}`}
      aria-haspopup="dialog" aria-busy={openingYear === year || undefined} aria-disabled={opening || undefined}
      onClick={event => launch(true, true, year, event.currentTarget)}
      onPointerEnter={() => { if (!opening) preloadDialog().catch(() => {}); }}>
      <span className="bl-wrap-edition-kicker">{preview ? "PRIVATE · ADMIN PREVIEW" : "BALLERS · SEASON RECAP"}</span>
      <strong>{year}<span>.</span></strong>
      <span className="bl-wrap-edition-wordmark">WRAPPED.</span>
      <span className="bl-wrap-edition-footer">{openingYear === year ? "Opening your season…" : preview ? "Preview season" : "Revisit your season"}<BallersIcon name="right" /></span>
    </button>;
    return <div className="bl-wrapped-archive" ref={collection}>
      <img ref={ballImage} src={ALL_STARS_BALL_SMALL} alt="" hidden decoding="async" />
      {released.length > 0 ? <>
        <div className="bl-wrap-collection-heading"><span>THE COLLECTION</span><b>{released.length} {released.length === 1 ? "season" : "seasons"}</b></div>
        <HighlightRail label="Wrapped season collection" className="bl-wrap-editions" count={released.length}>
          {released.map(year => <li key={year}>{card(year)}</li>)}
        </HighlightRail>
        {released.length > 1 && <p className="bl-wrap-archive-hint">Swipe through your seasons. Tap a card to revisit.</p>}
      </> : <p role="status" className="bl-wrap-archive-empty">{kind === "loading" ? "Checking your seasons…" : kind === "locked" || previewYear != null ? "Your released season recaps will appear here after New Year." : "No editions are available right now. Reopen the collection to try again."}</p>}
      {message && <p role="alert" className="bl-wrap-archive-hint">{message}</p>}
      {previewYear != null && <section className="bl-wrap-preview-edition" aria-label="Private admin preview"><h2>Admin preview</h2>{card(previewYear, true)}</section>}
      {open && <Dialog entry={entry} communityName={communityName} onClose={close} restoreFocus={restoreFocus} />}
    </div>;
  }
  if (!data) return null;
  return <>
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
        <small>{opening ? "Opening your season…" : message || (data.preview ? "Private · provisional stats" : "Happy New Year!")}</small>
      </span>
      <span className="bl-wrapped-ticket-scene" aria-hidden="true"><i /><b /><em /></span>
      <span className="bl-wrapped-ticket-stub" aria-hidden="true"><BallersIcon name="right" /></span>
    </button>
    {open && <Dialog entry={entry} communityName={communityName} onClose={close} restoreFocus={restoreFocus} />}
  </>;
}
