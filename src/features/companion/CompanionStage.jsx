import { requestEarth } from "../earth/entrance";
import { lazy, Suspense, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import CompanionPlayer from "./CompanionPlayer";
import CompanionGame from "../companion-game/CompanionGame";
import ArcadeChooser from "../companion-game/ArcadeChooser";
import { captureGameEntry } from "../companion-game/arenaTransition";
import CompanionDesktopMenu from "./CompanionDesktopMenu.jsx";
import CompanionTouchMenu from "./CompanionTouchMenu.jsx";
import runCompanion from "./runCompanion";
import { ALL_STARS_BALL_DOM_FILTER, ALL_STARS_BALL_SMALL } from "./allStarsBall";
import { useWorkspaceBrand } from "../communities/WorkspaceBrand.jsx";
import { useCompanionGuide } from "./useCompanionGuide";

const FlickFootball = lazy(() => import("../companion-game/FlickFootball"));
const arenaHistoryKey = "companion-inferno";

export default function CompanionStage({ account, look, celebration, legacy, mobile, guide, onVote, onFixture, inFlow }) {
  const brand = useWorkspaceBrand();
  const stage = useRef(null);
  const origin = useRef(null);
  const viewport = useRef(null);
  const [host] = useState(() => {
    const element = document.createElement("div");
    element.className = "gg-companion-host";
    return element;
  });
  const sharedDock = mobile && !inFlow;
  const token = useRef(null);
  const bubble = useRef(null);
  const menu = useRef(null);
  const [menuMode, setMenuMode] = useState(null);
  const [gameEntry, setGameEntry] = useState(null);
  const [selectedGame, setSelectedGame] = useState(null);
  const gameReturnDock = useRef(null);
  const gameActive = gameEntry !== null;
  const open = menuMode !== null;
  const desktopMenu = menuMode?.type === "desktop";
  const currentAccount = useEffectEvent(() => account);
  const currentCelebration = useEffectEvent(() => celebration);
  const brief = useCompanionGuide(legacy ? null : account, guide, onVote, onFixture);
  const currentGuide = useEffectEvent(() => brief);

  function selectAction(action) {
    setMenuMode(null);
    token.current?.focus({ preventScroll: true });
    if(action==="world" && !legacy && account) requestEarth();
    // Keep the existing hold/drag menu and its gesture controller intact.
    // Games leases only this signed-in mobile Companion and the real dock.
    if (action === "games" && mobile && !legacy && account && !gameActive) {
      const entry = captureGameEntry(token.current);
      if (entry) {
        // Give the arena its own same-URL entry, like the other mobile overlays.
        // Back should exit the run without also navigating away from its tab.
        if (window.history.state?.directory !== arenaHistoryKey) {
          window.history.pushState({ ...window.history.state, directory: arenaHistoryKey }, "");
        }
        setSelectedGame(null);
        setGameEntry(entry);
      }
    }
    const detail = { type: action === "emote" ? "skill" : action === "celebration" ? "emote" : "dismiss", quiet: true };
    window.dispatchEvent(new CustomEvent("gg:companion", { detail }));
  }
  const selectFromGesture = useEffectEvent(selectAction);

  useLayoutEffect(() => {
    if (!sharedDock) return;
    origin.current.append(host);
    return () => host.remove();
  }, [sharedDock, host]);

  useEffect(() => {
    // Release the ordinary controller (including the Wrapped lease) while
    // the same account/appearance is in the arcade. Restore on exit.
    if (gameActive) return;
    const resumeDock = gameReturnDock.current;
    gameReturnDock.current = null;
    return runCompanion(stage.current, token.current, bubble.current,
      document.querySelectorAll(".gg-companion-rail"), {
        legacy, mobile, resumeDock, host: sharedDock ? host : null, origin: sharedDock ? origin.current : null, viewport: sharedDock ? viewport.current : null, account: currentAccount, celebration: currentCelebration, guide: currentGuide,
        showMenu: setMenuMode,
        hideMenu: () => setMenuMode(null),
        selectMenu: selectFromGesture,
      });
  }, [legacy, mobile, sharedDock, host, gameActive]);

  useEffect(() => {
    if (!desktopMenu) return;
    if (menuMode.keyboard) menu.current?.querySelector("button")?.focus({ preventScroll: true });
    function dismiss(event) {
      if (event.type === "keydown" && event.key !== "Escape") return;
      if (event.type === "pointerdown" && (menu.current?.contains(event.target) || token.current?.contains(event.target))) return;
      setMenuMode(null);
      if (event.type === "keydown") token.current?.focus();
    }
    window.addEventListener("pointerdown", dismiss);
    window.addEventListener("keydown", dismiss);
    return () => {
      window.removeEventListener("pointerdown", dismiss);
      window.removeEventListener("keydown", dismiss);
    };
  }, [desktopMenu, menuMode]);

  const content = (
    <div className="gg-companion-stage" data-legacy={legacy || undefined} data-in-flow={inFlow || undefined}
      ref={stage} data-no-tab-swipe style={gameActive ? { visibility: "hidden" } : undefined}>
      {inFlow && <span className="gg-companion-home-perch" aria-hidden="true" />}
      <button type="button" className="gg-companion-token" ref={token}
        aria-label={legacy ? brand.companion + " preview" : brand.companion}
        aria-expanded={legacy ? undefined : open} aria-keyshortcuts={legacy ? undefined : "Shift+F10 ArrowDown"}
        title={legacy ? undefined : "Tap for a tip. Hold for 0.8 seconds and drag to choose an action, or right-click."} hidden>
        <CompanionPlayer look={look} />
      </button>
      <svg className="gg-companion-ball" viewBox="0 0 24 24" shapeRendering="crispEdges" aria-hidden="true">
        <image href={ALL_STARS_BALL_SMALL} x="0" y="0" width="24" height="24"
          preserveAspectRatio="xMidYMid meet" style={{ filter: ALL_STARS_BALL_DOM_FILTER }} />
      </svg>
      <svg className="gg-companion-sparks" viewBox="0 0 44 44" shapeRendering="crispEdges" aria-hidden="true">
        <path className="gg-spark-wave" d="M10 12h3v-3h4V7h12v2h4v3h3v8h-2v-7h-3v-2H15v2h-3v5h-2Zm3 16h3v3h4v2h10v2H19v-2h-5v-3h-1Z" />
        <path className="gg-spark-fire" d="M7 8h3v3H7Zm26-4h4v4h-4ZM4 23h5v2H4Zm31-1h3v4h-3Zm-12 16h3v3h-3Z" />
      </svg>
      <div className="gg-companion-speech" ref={bubble} hidden />
      {open && (desktopMenu
        ? <CompanionDesktopMenu menuRef={menu} layout={menuMode} onSelect={selectAction} />
        : <CompanionTouchMenu layout={menuMode} />)}
    </div>
  );
  function closeArcade(contact = gameEntry?.contact) {
    gameReturnDock.current = contact;
    setGameEntry(null);
    setSelectedGame(null);
    if (window.history.state?.directory === arenaHistoryKey) window.history.back();
  }
  const game = gameEntry && (selectedGame === "inferno"
    ? <CompanionGame entry={gameEntry} look={look} onClose={closeArcade} />
    : selectedGame === "flick"
      ? <Suspense fallback={<ArcadeChooser onSelect={setSelectedGame} onClose={() => closeArcade()} />}><FlickFootball onClose={() => closeArcade()} /></Suspense>
      : <ArcadeChooser onSelect={setSelectedGame} onClose={() => closeArcade()} />);
  return sharedDock ? <>
    <div className="gg-companion-host" ref={origin}><div className="gg-companion-origin" ref={viewport} /></div>
    {createPortal(content, host)}
    {game}
  </> : <>{content}{game}</>;
}
