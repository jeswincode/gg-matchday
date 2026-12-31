import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import BallersIcon from "../ballers/BallersIcon";
import WrappedIntro from "./WrappedIntro";
import WrappedRecap from "./WrappedRecap";
import WrappedKeepsake from "./WrappedKeepsake";
import WrappedCinematic from "./WrappedCinematic";
import WrappedShareCard from "./WrappedShareCard.jsx";
import { markWrappedSeen } from "./wrappedSeen";
import { isCinematicWrapped, isEditorialWrapped } from "./wrappedCinematicData";
import "./wrapped-dialog.css";

const tabbable = "button:not(:disabled),a[href],input:not(:disabled),[tabindex='0']";

function StoryDialog({ entry, communityName, onClose, restoreFocus }) {
  const dialog = useRef(null);
  const closeButton = useRef(null);
  const lease = useRef(entry.run.session);
  const lifetime = useRef({ generation: 0 });
  const run = entry.run;
  const editorial = isEditorialWrapped(entry.data);
  const cinematic = editorial || isCinematicWrapped(entry.data);
  const cinematicData = editorial ? entry.data.editorial : entry.data;
  const story = editorial ? {model:cinematicData.model,community:entry.data.community,personal:entry.data.personal} : undefined;
  const returning = cinematic && Boolean(entry.returning);
  const [phase, setPhase] = useState(entry.intro ? "intro" : returning ? "keepsake" : cinematic ? "opening" : "story");
  const [chapterIndex, setChapterIndex] = useState(0);
  const [startAtEnd, setStartAtEnd] = useState(false);
  const [keepsakeZoom, setKeepsakeZoom] = useState(returning ? 1 : 0);
  const [keepsakeFace, setKeepsakeFace] = useState(returning ? 0 : 19);
  const [replay, setReplay] = useState(false);
  const [replayBeat, setReplayBeat] = useState(0);
  const [openingReplay, setOpeningReplay] = useState(false);
  const [arriveAtKeepsake, setArriveAtKeepsake] = useState(false);
  const [reduced, setReduced] = useState(entry.reduced);

  function completeIntro() {
    lease.current?.release();
    lease.current = null;
    setPhase(returning ? "keepsake" : cinematic ? "opening" : "story");
  }

  function finishOpening() {
    if (openingReplay) { setOpeningReplay(false);setArriveAtKeepsake(true);setPhase("keepsake"); }
    else { setReplay(false);setChapterIndex(0);setStartAtEnd(false);setPhase("story"); }
  }
  function finalViewed() {
    markWrappedSeen(entry.scope, entry.data);
  }
  function replayFull() {
    setOpeningReplay(false);setReplay(false);setChapterIndex(0);setReplayBeat(0);setStartAtEnd(false);setArriveAtKeepsake(false);setPhase("opening");
  }
  function showShareCard() {
    if (!entry.data.preview && entry.data.revealed) setPhase("share");
  }
  function closeShareCard() {
    setStartAtEnd(true);setPhase("story");
  }
  function finishStory() {
    finalViewed();
    setReplay(false);setKeepsakeFace(19);setKeepsakeZoom(0);setArriveAtKeepsake(true);setPhase("keepsake");
  }
  function nextChapter() {
    if (replay) { returnToKeepsake();return; }
    if (chapterIndex >= cinematicData.chapters.length - 1) { finishStory();return; }
    setStartAtEnd(false);setChapterIndex(index => index + 1);
  }
  function previousChapter() {
    if (replay) { returnToKeepsake();return; }
    if (chapterIndex === 0) { setOpeningReplay(false);setPhase("opening");return; }
    setStartAtEnd(true);setChapterIndex(index => index - 1);
  }
  function selectChapter(index) {
    if (replay || index < 0 || index >= cinematicData.chapters.length) return;
    setStartAtEnd(false);setChapterIndex(index);
  }
  function returnToKeepsake() {
    setReplay(false);setOpeningReplay(false);setArriveAtKeepsake(true);setPhase("keepsake");
  }
  function openHighlight(face) {
    setKeepsakeFace(face.faceIndex);setArriveAtKeepsake(false);
    if (face.chapterId === "opening") { setOpeningReplay(true);setPhase("opening");return; }
    const index = cinematicData.chapters.findIndex(chapter => chapter.id === face.chapterId);
    if (index >= 0) { setStartAtEnd(false);setChapterIndex(index);setReplayBeat(face.beatIndex ?? 0);setReplay(true);setPhase("story"); }
  }

  const dismiss = useEffectEvent(() => { if (phase === "share") closeShareCard(); else onClose(); });
  const finish = useEffectEvent(completeIntro);
  useLayoutEffect(() => {
    const root = document.getElementById("root");
    const body = document.body;
    const previousInert = root?.inert;
    const overflow = body.style.overflow;
    const lifecycle = lifetime.current;
    const generation = ++lifecycle.generation;
    if (root) root.inert = true;
    // The You archive is portalled outside #root. Suspend its modal focus
    // trap and controls while the story owns the viewport.
    const parents = [...body.querySelectorAll(":scope > .gg-backdrop")].map(node => [node, node.inert]);
    parents.forEach(([node]) => { node.inert = true; });
    body.style.overflow = "hidden";
    (closeButton.current || dialog.current)?.focus({ preventScroll: true });
    function keys(event) {
      if (event.key === "Escape") {
        event.preventDefault();
        dismiss();
        return;
      }
      if (event.key !== "Tab") return;
      const controls = [...(dialog.current?.querySelectorAll(tabbable) || [])].filter(node => node.getClientRects().length > 0);
      const first = controls[0];
      const last = controls.at(-1);
      if (!first || !last) return;
      if (!dialog.current?.contains(document.activeElement)) {
        event.preventDefault();
        first.focus();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", keys);
    return () => {
      document.removeEventListener("keydown", keys);
      body.style.overflow = overflow;
      if (root) root.inert = Boolean(previousInert);
      parents.forEach(([node, prior]) => { node.inert = prior; });
      // Dev StrictMode repeats mount/cleanup. Release the live actor only
      // after a genuine unmount and leave the lease intact on the probe.
      queueMicrotask(() => {
        if (lifecycle.generation !== generation) return;
        lease.current?.release();
        lease.current = null;
        // Restore the actual ticket after inert and overflow have been
        // removed, not whichever element had focus during async opening.
        restoreFocus();
      });
    };
  }, [restoreFocus]);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const change = () => {
      setReduced(media.matches);
      if (media.matches && phase === "intro") finish();
    };
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, [phase]);
  useLayoutEffect(() => {
    if (document.activeElement === dialog.current || !dialog.current?.contains(document.activeElement)) (closeButton.current || dialog.current)?.focus({ preventScroll: true });
  }, [phase]);

  return <section className="bl-wrapped-overlay" data-phase={phase} data-no-tab-swipe role="dialog" aria-modal="true"
    aria-label={`Ballers Wrapped ${entry.data.year}`} ref={dialog} tabIndex={-1}>
    {phase !== "intro" && <header className="bl-wrapped-dialog-head">
      <button ref={closeButton} type="button" className="bl-wrapped-close" onClick={phase === "share" ? closeShareCard : onClose} aria-label={phase === "share" ? "Back to highlight" : "Close Ballers Wrapped"}><BallersIcon name="close" /></button>
      <strong>BALLERS<span>.</span> <small>{entry.data.preview ? "PREVIEW" : "WRAPPED"}</small></strong>
    </header>}
    {phase === "intro" ? <>
      <button type="button" className="bl-wrapped-intro-access" onClick={completeIntro}>Skip reveal</button>
      <WrappedIntro run={run} onComplete={completeIntro} />
    </> : phase === "share" ? <WrappedShareCard data={entry.data} communityName={communityName} onBack={closeShareCard} /> : !cinematic ? <WrappedRecap data={entry.data} communityName={communityName} reduced={reduced} /> :
      phase === "opening" ? <WrappedKeepsake key="opening" faces={cinematicData.keepsake} mode="opening" initialFace={0} reduced={reduced}
        communityName={communityName} year={entry.data.year} preview={entry.data.preview} openingReplay={openingReplay} onContinue={finishOpening} /> :
      phase === "keepsake" ? <WrappedKeepsake key="keepsake" faces={cinematicData.keepsake} initialFace={keepsakeFace} reduced={reduced}
        communityName={communityName} year={entry.data.year} preview={entry.data.preview} arrival={arriveAtKeepsake} initialZoom={keepsakeZoom} onZoom={setKeepsakeZoom} onSelected={setKeepsakeFace} onOpen={openHighlight} onReplayFull={replayFull} /> :
      <WrappedCinematic year={entry.data.year} story={story} chapters={cinematicData.chapters} index={chapterIndex} onNext={nextChapter} onPrevious={previousChapter} onSelectChapter={selectChapter} startAtEnd={startAtEnd}
        reduced={reduced} preview={entry.data.preview} communityName={communityName} replay={replay} startBeat={replay ? replayBeat : 0} onReturn={returnToKeepsake} onFinalViewed={finalViewed} onShare={!entry.data.preview && entry.data.revealed ? showShareCard : undefined} />}
  </section>;
}

export default function WrappedDialog(props) {
  return createPortal(<StoryDialog {...props} />, document.body);
}
