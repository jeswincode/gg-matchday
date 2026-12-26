import { useEffect, useEffectEvent, useRef, useState } from "react";
import { createPortal } from "react-dom";
import CompanionPlayer from "../companion/CompanionPlayer";
import { api } from "../../lib/api";
import { InfernoGame, InputTape, INFERNO_VERSION, WORLD_WIDTH, WORLD_HEIGHT, STEP, formatGameTime } from "../../../shared/companionGame.js";
import { arenaGeometry, installDockTiles, animateDock, isGoldArena, createWall, dockContact, dockPoint, DOCK_LIFT_DURATION } from "./arenaTransition";
import { createArenaEffects, bonusLabels } from "./arenaEffects";
import { TapControl } from "./tapControl";
import "./companion-game.css";

const wallDuration = 1330;
const entryDuration = 1750;
const exitWalkDuration = 210;
const clamp01 = value => Math.max(0, Math.min(1, value));
const ease = q => q * q * (3 - 2 * q);
const mix = (a, b, q) => a + (b - a) * q;
const baseView = { phase: "entering", ticks: 0, hearts: 3, notice: null, practice: false, accountPractice: false, board: null, saving: false, error: "" };

function packedTape(tape) {
  const bytes = tape.packed();
  let result = "";
  for (let i = 0; i < bytes.length; i += 8192) result += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(result);
}
function Hearts({ count }) {
  return <div className="gg-inferno-hearts" aria-label={count + " of 3 hearts"}>{[0, 1, 2].map(i =>
    <svg key={i} viewBox="0 0 24 24" aria-hidden="true" data-lost={i >= count || undefined}>
      <path fill="currentColor" d="M3 4h6v2h6V4h6v3h2v7h-3v3h-3v3h-3v2h-4v-2H7v-3H4v-3H1V7h2z" />
    </svg>)}</div>;
}
function GameResults({ view, command }) {
  const board = view.board;
  return <section className="gg-inferno-overlay gg-inferno-results" aria-label="Run results">
    <div className="gg-inferno-result-wrap">
      <span className="gg-inferno-kicker">RUN COMPLETE</span>
      <span className="gg-inferno-muted">TIME SURVIVED</span>
      <strong className="gg-inferno-final-time">{formatGameTime(view.ticks)}
        <small>.{formatGameTime(view.ticks, true).split(".")[1]}</small>
      </strong>
      {view.practice ? <span className="gg-inferno-muted">Practice run · not ranked</span> :
        board?.ownRank ? <span className="gg-inferno-rank">BEST RANK #{board.ownRank}{board.ownBest > view.ticks ? " · " + formatGameTime(board.ownBest, true) : ""}</span> :
          <span className="gg-inferno-muted">{view.saving ? "Verifying your run…" : "Ranked run"}</span>}
      <h2>COMMUNITY LEADERBOARD</h2>
      {board?.entries?.length ? <div className="gg-inferno-leaderboard" role="table" aria-label="Community high scores">
        <div className="gg-inferno-score-row head" role="row"><span role="columnheader">Rank</span><span role="columnheader">Player</span><span role="columnheader">Time</span></div>
        {board.entries.map((entry, i) => <div className="gg-inferno-score-row" role="row" data-current={entry.isYou || undefined} key={i}>
          <span role="cell">{String(entry.rank).padStart(2, "0")}</span><span role="cell" title={entry.name}>{entry.name}</span>
          <span role="cell">{formatGameTime(entry.ticks, true)}</span></div>)}
      </div> : !view.saving && <p className="gg-inferno-muted" role="status">
        {board?.standingsPending ? "Run saved. Refreshing standings…" :
          view.practice && !view.accountPractice ? "Play a ranked run to join the community standings." : "No scores to display yet."}
      </p>}
      {view.error && <p role="alert" className="gg-inferno-error">{view.error}</p>}
      {view.error && !view.practice && <button type="button" className="gg-inferno-action" onClick={() => command("retry-save")}>RETRY SCORE</button>}
      <button type="button" className="gg-inferno-action" disabled={view.saving} onClick={() => command("restart")}>PLAY AGAIN ›</button>
      <button type="button" className="gg-inferno-secondary" onClick={() => command("exit")}>RETURN TO BALLERS</button>
    </div>
  </section>;
}

export default function CompanionGame({ entry, look, onClose }) {
  const rootRef = useRef(null), wallRef = useRef(null), fieldRef = useRef(null), tilesRef = useRef(null), actorRef = useRef(null);
  const controlRef = useRef(null);
  const closeGame = useEffectEvent(onClose);
  const [view, setView] = useState(baseView);
  const [pose, setPose] = useState({ facing: "right", action: undefined, key: 0 });
  const command = (action, event) => controlRef.current?.(action, event);

  useEffect(() => {
    const arenaEntry = { ...entry, tiles: entry.tiles.map(tile => ({ ...tile, clone: tile.clone.cloneNode(true) })) };
    const root = rootRef.current;
    const gold = isGoldArena();
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const tiles = tilesRef.current;
    const restoreTiles = installDockTiles(arenaEntry, tiles);
    const wall = createWall(wallRef.current, gold);
    const effects = createArenaEffects(fieldRef.current, gold, reduced);
    const control = new TapControl();
    const app = document.getElementById("root");
    const previousInert = app?.inert;
    const oldOverflow = document.body.style.overflow;
    if (app) app.inert = true;
    document.body.style.overflow = "hidden";
    let geom = arenaGeometry(arenaEntry);
    let phase = "entering", ticks = 0, practice = false, game = null, tape = null, session = null;
    let pending = null, board = null, saving = false, error = "", notice = null;
    let failedStart = false, startRequested = false, finishing = false, closed = false;
    let lastEffectPhase = "", effectsDirty = true;
    let frame = 0, lastFrame = 0, accum = 0, openedAt = performance.now(), exitAt = 0, lastWall = -1, lastWallReady = false, lastHud = "";
    let poseKey = 0, lastPose = "", lastNoticeUntil = 0, lastBoardPoll = performance.now();
    let boardRequest = 0, lastSubmit = null;
    let previousPlayerX = WORLD_WIDTH / 2, lastFeetX = geom.left + geom.width / 2;
    let exitContact = null, exitFromX = 0, exitDockStarted = false, liftSettled = false;
    let keyboardDirection = 0; const savedFocus = document.activeElement;
    const escController = new AbortController();
    const { signal } = escController;

    function publish(force = false) {
      const liveTicks = game?.ticks ?? ticks;
      const visibleNotice = notice && performance.now() < lastNoticeUntil ? notice :
        game?.slow > 0 ? { text: bonusLabels.slow[0], color: bonusLabels.slow[1] } : null;
      const key = [phase, Math.floor(liveTicks / 120), game?.hearts ?? 3, visibleNotice?.text, saving,
        error, board, practice, session?.practice].join("|");
      if (!force && key === lastHud) return;
      lastHud = key;
      setView({ phase, ticks: liveTicks, hearts: game?.hearts ?? 3, practice, accountPractice: session?.practice === true, board, saving,
        error, notice: visibleNotice });
    }

    function resize(initial = false) {
      const old = geom;
      if (!initial) {
        // Address-bar/viewport changes retain the real dock's measured sizes
        // and the identical logical arena for the ranked replay.
        for (const tile of arenaEntry.tiles) {
          const rect = tile.node.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) {
            Object.assign(tile, { x: rect.x, y: rect.y, width: rect.width, height: rect.height });
            Object.assign(tile.clone.style, { left: rect.x + "px", top: rect.y + "px", width: rect.width + "px", height: rect.height + "px" });
          }
        }
        geom = arenaGeometry(arenaEntry);
      }
      Object.assign(fieldRef.current.style, { left: geom.left + "px", top: geom.top + "px",
        width: geom.width + "px", height: geom.height + "px" });
      root.style.setProperty("--inferno-floor", geom.floor + "px");
      effects.resize(geom.width, geom.height);
      effectsDirty = true;
      wall.size(root.clientWidth, root.clientHeight);
      lastWall = -1; lastWallReady = false;
      if (!initial && phase !== "exit" && (phase !== "entering" || liftSettled)) {
        for (const tile of arenaEntry.tiles) tile.clone.style.transform = `translateY(${-geom.lift}px)`;
      }
      if (!initial && phase === "playing" && Math.abs(old.width - geom.width) > 30) pause();
    }

    function displayActor(now = performance.now()) {
      const current = game?.player;
      const gameWidth = Math.max(56, Math.min(75, geom.width * .19));
      const originalWidth = arenaEntry.actor?.width ?? gameWidth;
      const midpoint = geom.left + geom.width / 2;
      const speed = Math.abs(current?.v || 0) * geom.width / WORLD_WIDTH;
      const renderX = phase === "playing" && current
        ? mix(previousPlayerX, current.x, clamp01(accum / STEP)) : current?.x ?? WORLD_WIDTH / 2;
      let x = geom.left + renderX * geom.width / WORLD_WIDTH;
      // The artwork's boots end at y=60 of its 64-unit viewport. Pin the
      // actual boot baseline to the tile top rather than the transparent SVG edge.
      let y = geom.floor, width = gameWidth;
      let facing = current?.dir < 0 ? "left" : "right";
      let action = game?.kickFx > 0 ? "volley" : undefined;
      let stride = Math.max(240, Math.min(540, 80_000 / Math.max(speed, 1)));
      if (phase === "entering") {
        const elapsed = now - openedAt;
        const anchor = dockPoint(arenaEntry, arenaEntry.contact);
        const approach = reduced ? 1 : ease(clamp01(elapsed / 360));
        // If opened from a content ledge, land on the nearest tile first.
        // A docked Companion stays on that exact tile for its entire lift.
        const from = arenaEntry.actor;
        const walk = reduced ? 1 : ease(clamp01((elapsed - DOCK_LIFT_DURATION) / (entryDuration - DOCK_LIFT_DURATION)));
        const feetX = from && !from.docked ? mix(from.x, anchor.x, approach) : anchor.x;
        const feetY = from && !from.docked ? mix(from.y, anchor.y, approach) : anchor.y;
        x = mix(feetX, midpoint, walk); y = mix(feetY, geom.floor, walk);
        width = mix(originalWidth, gameWidth, walk);
        facing = midpoint < anchor.x ? "left" : "right";
        action = walk > 0 && walk < 1 && Math.abs(midpoint - anchor.x) > 4 ? "run" : undefined;
        stride = 340;
      } else if (phase === "exit" && exitContact) {
        const anchor = dockPoint(arenaEntry, exitContact);
        const q = reduced ? 1 : ease(clamp01((now - exitAt) / exitWalkDuration));
        x = mix(exitFromX, anchor.x, q); y = anchor.y;
        width = mix(gameWidth, originalWidth, q);
        facing = anchor.x < exitFromX ? "left" : "right";
        action = q < 1 && Math.abs(exitFromX - anchor.x) > 4 ? "walk" : undefined;
        stride = 400;
      } else if (phase === "playing" && current) {
        const near = game.balls.some(b => b.vy > 0 && b.y > WORLD_HEIGHT - 78 && Math.abs(b.x - current.x) < 35);
        if (!action) {
          if (speed > 14) {
            facing = current.v < 0 ? "left" : "right";
            action = speed > 115 ? "run" : "walk";
          } else if (near) action = "plant";
        }
      } else if (phase !== "intro") action = undefined;
      lastFeetX = x;
      const height = width * 64 / 54;
      const actor = actorRef.current;
      const styles = { width: width + "px", height: height + "px",
        transform: `translate3d(${x - width / 2}px,${y - height * 60 / 64}px,0)`,
        visibility: phase === "over" || phase === "start-error" ? "hidden" : "visible",
        opacity: game?.invincible > 0 && phase === "playing" && Math.floor(game.invincible * 10) % 2 === 0 ? "0.55" : "1" };
      for (const [property, value] of Object.entries(styles)) if (actor.style[property] !== value) actor.style[property] = value;
      actor.style.setProperty("--inferno-stride", Math.round(stride / 15) * 15 + "ms");
      const shieldActive = Boolean(game?.shield && (phase === "playing" || phase === "paused"));
      if (actor.hasAttribute("data-shield") !== shieldActive) actor.toggleAttribute("data-shield", shieldActive);
      const key = facing + ":" + action + ":" + poseKey;
      if (key !== lastPose) { lastPose = key; setPose({ facing, action, key: poseKey }); }
    }

    function effectsFor(eventList) {
      effects.events(eventList);
      for (const event of eventList) {
        if (event.type === "kick" || event.type === "serve") {
          poseKey++;
          if (!reduced && phase === "playing" && "vibrate" in navigator) navigator.vibrate(9);
        }
        const label = bonusLabels[event.type];
        if (event.type === "slow") notice = null; // Show the activation immediately, even after a previous bonus.
        if (label && event.type !== "serve" && event.type !== "slow") {
          notice = { text: label[0], color: label[1] };
          lastNoticeUntil = performance.now() + 1400;
          if (event.type === "hurt" && !reduced && "vibrate" in navigator) navigator.vibrate([15, 25, 15]);
        }
        if (event.type === "hurt") root.animate?.([{ boxShadow: "inset 0 0 0 4px #ff8356aa" }, { boxShadow: "inset 0 0 0 0 transparent" }],
          { duration: reduced ? 1 : 220 });
      }
    }

    function activate(data, isPractice) {
      if (closed || phase === "exit") return;
      session = data;
      practice = isPractice;
      game = new InfernoGame(data.seed);
      previousPlayerX = game.player.x;
      tape = isPractice ? null : new InputTape();
      ticks = 0; board = null; error = ""; saving = false; failedStart = false;
      notice = null; finishing = false; lastSubmit = null;
      effects.reset(); control.cancel(); keyboardDirection = 0; accum = 0;
      phase = "intro"; effectsFor(game.drain()); publish(true);
    }
    async function requestRanked() {
      if (startRequested || closed) return;
      startRequested = true;
      failedStart = false;
      try {
        const data = await api("/companion-game/start", { method: "POST", body: {}, signal });
        if (closed || phase === "exit") return;
        if (data.version !== INFERNO_VERSION || !Number.isInteger(data.seed) || (!data.practice && !data.runId)) throw new Error("Game version has changed. Reload Ballers.");
        pending = data;
        if (phase !== "entering") activate(pending, pending.practice === true);
      } catch (failure) {
        if (closed || failure.name === "AbortError" || phase === "exit") return;
        failedStart = true;
        error = failure.message || "Could not start a ranked run.";
        if (phase !== "entering") { phase = "start-error"; publish(true); }
      } finally { startRequested = false; }
    }
    function restart() {
      if (saving || phase === "exit") return;
      pending = null; game = null; board = null; error = ""; practice = false; notice = null;
      phase = "connecting"; publish(true);
      void requestRanked();
    }
    async function saveRun() {
      if (!lastSubmit || saving || closed) return;
      saving = true; error = ""; publish(true);
      try {
        const result = await api("/companion-game/finish", { method: "POST", body: lastSubmit, signal });
        if (closed || phase !== "over") return;
        if (!Array.isArray(result.entries)) throw new Error("Score confirmation was incomplete. Retry your score.");
        board = result; lastSubmit = null; lastBoardPoll = performance.now();
      } catch (failure) {
        if (!closed && failure.name !== "AbortError") error = failure.message || "Unable to save your score.";
      } finally {
        saving = false;
        if (!closed && phase === "over") publish(true);
      }
    }
    function finish() {
      if (finishing) return;
      finishing = true; phase = "over"; control.cancel(); keyboardDirection = 0; notice = null;
      ticks = game.ticks;
      if (!practice) lastSubmit = { runId: session.runId, ticks, tape: packedTape(tape) };
      publish(true);
      if (lastSubmit) void saveRun();
      else if (session?.practice) void readBoard();
    }
    async function readBoard() {
      if ((practice && !session?.practice) || phase !== "over" || saving || lastSubmit) return;
      const request = ++boardRequest;
      try {
        const data = await api("/companion-game/leaderboard", { cache: "no-store", signal });
        if (!closed && phase === "over" && boardRequest === request && Array.isArray(data.entries)) { board = data; publish(true); }
      } catch { /* Current verified standings stay visible. */ }
    }
    function startPlay() {
      if (phase !== "tutorial" && phase !== "paused") return;
      document.getSelection()?.removeAllRanges();
      previousPlayerX = game.player.x;
      phase = "playing"; lastFrame = 0; accum = 0; control.cancel(); keyboardDirection = 0;
      publish(true);
    }
    function pause() {
      if (phase !== "playing") return;
      phase = "paused"; control.cancel(); keyboardDirection = 0; accum = 0; publish(true);
    }
    function exit() {
      if (phase === "exit") return;
      exitFromX = lastFeetX;
      exitContact = dockContact(arenaEntry.tiles, exitFromX);
      exitDockStarted = false;
      phase = "exit"; exitAt = performance.now(); control.cancel(); publish(true);
    }

    controlRef.current = (action) => {
      if (action === "start" || action === "resume") startPlay();
      else if (action === "pause") pause();
      else if (action === "restart" || action === "retry") restart();
      else if (action === "exit") exit();
      else if (action === "retry-save") void saveRun();
      else if (action === "practice" && phase === "start-error") activate({ seed: (Date.now() >>> 0) }, true);
    };

    function draw(now) {
      if (closed) return;
      const elapsed = lastFrame ? Math.min(.10, Math.max(0, (now - lastFrame) / 1000)) : 0;
      lastFrame = now;
      const closingTime = reduced ? 0 : exitWalkDuration;
      if (phase === "exit" && !exitDockStarted && now - exitAt >= closingTime) {
        exitDockStarted = true;
        root.dataset.floor = "false";
        animateDock(arenaEntry, geom, false, reduced);
      }
      let wallProgress = phase === "entering" ? clamp01((now - openedAt) / (reduced ? 1 : wallDuration)) :
        phase === "exit" ? clamp01(1 - (now - exitAt - closingTime) / (reduced ? 1 : 760)) : 1;
      const wallReady = wall.ready();
      if (wallProgress !== lastWall || wallReady !== lastWallReady) { wall.draw(wallProgress); lastWall = wallProgress; lastWallReady = wallReady; }
      if (phase === "entering") {
        if (!liftSettled && (reduced || now - openedAt >= DOCK_LIFT_DURATION)) {
          liftSettled = true;
          for (const tile of arenaEntry.tiles) {
            tile.clone.getAnimations().forEach(animation => animation.cancel());
            tile.clone.style.transform = `translateY(${-geom.lift}px)`;
          }
        }
        root.style.setProperty("--inferno-blur", (Math.round(wallProgress * 15)) + "px");
        if (wallProgress > .62) root.dataset.floor = "true";
        displayActor(now);
        if (now - openedAt >= (reduced ? 1 : entryDuration)) {
          if (pending) activate(pending, pending.practice === true);
          else { phase = failedStart ? "start-error" : "connecting"; publish(true); }
          root.style.setProperty("--inferno-blur", "0px");
        }
      } else if (phase === "exit") {
        root.style.setProperty("--inferno-blur", (Math.round(wallProgress * 15)) + "px");
        displayActor(now);
        if (wallProgress <= 0) { closeGame(exitContact); return; }
      } else if (game && (phase === "intro" || phase === "playing")) {
        accum += elapsed;
        // Only live fixed steps count. A slow frame or suspended app cannot
        // retrospectively earn time or skip collisions.
        while (accum >= STEP && (phase === "intro" || phase === "playing")) {
          if (phase === "intro") {
            if (game.introStep()) {
              phase = "tutorial"; accum = 0; publish(true); break;
            }
          } else {
            const direction = keyboardDirection || control.input(game.time);
            previousPlayerX = game.player.x;
            tape?.push(direction); game.step(direction);
            if (game.over) { effectsFor(game.drain()); finish(); break; }
          }
          effectsFor(game.drain());
          accum -= STEP;
        }
        displayActor(now);
      } else {
        accum = 0;
        displayActor(now);
      }
      const advancing = phase === "playing" || phase === "intro";
      if (advancing || effectsDirty || phase !== lastEffectPhase) {
        effects.draw(phase === "over" || phase === "exit" ? null : game, game?.time ?? 0, elapsed, advancing);
        effectsDirty = false; lastEffectPhase = phase;
      }
      if (notice && now >= lastNoticeUntil) { notice = null; publish(true); }
      if (phase === "playing") publish();
      if (phase === "over" && !document.hidden && now - lastBoardPoll > 12_000 && !lastSubmit && board) {
        lastBoardPoll = now;
        void readBoard();
      }
      frame = requestAnimationFrame(draw);
    }

    function pointerDown(event) {
      if (phase === "tutorial" && !event.target.closest("button")) { startPlay(); return; }
      if (phase !== "playing" || event.target.closest("button") || event.button !== 0 || !event.isPrimary) return;
      event.preventDefault();
      document.getSelection()?.removeAllRanges();
      root.setPointerCapture?.(event.pointerId);
      control.press(event.clientX, root.clientWidth, game.time, event.pointerId);
    }
    // Mobile browsers can still initiate selection/callouts on a held touch
    // even under a portal. Cancel only arcade gestures; results remain scrollable.
    const suppressSelection = event => event.preventDefault();
    function suppressPlayTouch(event) {
      if (phase === "playing" && !event.target.closest("button")) event.preventDefault();
    }
    function pointerMove(event) { if (phase === "playing") control.move(event.clientX, root.clientWidth, event.pointerId); }
    function pointerUp(event) {
      if (event.type !== "pointerup") { if (control.id === event.pointerId) control.cancel(); return; }
      if (game) control.release(game.time, event.pointerId);
    }
    function keyDown(event) {
      if (event.key === "Escape") { event.preventDefault(); if (phase === "playing") pause(); else exit(); }
      if (phase !== "playing") return;
      if (["ArrowLeft", "a", "A", "ArrowRight", "d", "D"].includes(event.key)) {
        event.preventDefault(); keyboardDirection = ["ArrowLeft", "a", "A"].includes(event.key) ? -1 : 1;
      }
    }
    function keyUp(event) {
      if (["ArrowLeft", "a", "A", "ArrowRight", "d", "D"].includes(event.key)) keyboardDirection = 0;
    }
    function visibility() {
      control.cancel(); keyboardDirection = 0; lastFrame = 0; accum = 0;
      if (document.hidden) pause();
      else if (phase === "over") void readBoard();
    }
    const onResize = () => resize();
    resize(true);
    root.dataset.gold = String(gold);
    root.dataset.floor = "false";
    animateDock(arenaEntry, geom, true, reduced);
    root.focus({ preventScroll: true });
    document.getSelection()?.removeAllRanges();
    root.addEventListener("pointerdown", pointerDown, { passive: false });
    for (const kind of ["contextmenu", "selectstart", "dragstart"]) root.addEventListener(kind, suppressSelection, true);
    for (const kind of ["touchstart", "touchmove"]) root.addEventListener(kind, suppressPlayTouch, { passive: false });
    root.addEventListener("pointermove", pointerMove);
    for (const event of ["pointerup", "pointercancel", "lostpointercapture"]) root.addEventListener(event, pointerUp);
    window.addEventListener("keydown", keyDown); window.addEventListener("keyup", keyUp);
    window.addEventListener("resize", onResize);
    window.visualViewport?.addEventListener("resize", onResize);
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("blur", pause);
    window.addEventListener("popstate", exit);
    // No UI is shown until the user's existing Games action has been chosen.
    frame = requestAnimationFrame(draw);
    void requestRanked();
    return () => {
      closed = true; escController.abort(); cancelAnimationFrame(frame);
      restoreTiles();
      if (app) app.inert = previousInert;
      document.body.style.overflow = oldOverflow;
      root.removeEventListener("pointerdown", pointerDown);
      for (const kind of ["contextmenu", "selectstart", "dragstart"]) root.removeEventListener(kind, suppressSelection, true);
      for (const kind of ["touchstart", "touchmove"]) root.removeEventListener(kind, suppressPlayTouch);
      root.removeEventListener("pointermove", pointerMove);
      for (const event of ["pointerup", "pointercancel", "lostpointercapture"]) root.removeEventListener(event, pointerUp);
      window.removeEventListener("keydown", keyDown); window.removeEventListener("keyup", keyUp);
      window.removeEventListener("resize", onResize); window.visualViewport?.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", visibility); window.removeEventListener("blur", pause);
      window.removeEventListener("popstate", exit);
      controlRef.current = null;
      if (savedFocus?.isConnected) savedFocus.focus?.({ preventScroll: true });
    };
  }, [entry]);

  return createPortal(<div className="gg-inferno" ref={rootRef} role="dialog" aria-modal="true"
    aria-label="Inferno Keep-Up" tabIndex={-1} data-phase={view.phase} data-no-tab-swipe>
    <canvas ref={wallRef} className="gg-inferno-wall" aria-hidden="true" />
    <canvas ref={fieldRef} className="gg-inferno-field" aria-hidden="true" />
    <div ref={tilesRef} className="gg-inferno-dock" aria-hidden="true" />
    <div ref={actorRef} className="gg-inferno-actor" aria-hidden="true">
      <CompanionPlayer key={pose.key} look={look} facing={pose.facing} action={pose.action} />
    </div>
    {view.phase !== "over" && view.phase !== "exit" && <header className="gg-inferno-hud">
      <Hearts count={view.hearts} />
      <button type="button" className="gg-inferno-name" onClick={() => command("pause")}
        disabled={view.phase !== "playing"} aria-label="Pause Inferno Keep-Up">INFERNO KEEP-UP</button>
      <time className="gg-inferno-timer">{formatGameTime(view.ticks)}</time>
    </header>}
    {view.notice && view.phase === "playing" && <div className="gg-inferno-notice" style={{ color: view.notice.color }} aria-live="polite">{view.notice.text}</div>}
    {view.phase === "tutorial" && <section className="gg-inferno-overlay gg-inferno-rules" aria-label="How to play">
      <div><h1>KEEP THE BALL ALIVE.</h1>
        <p>Tap either side to move. Dodge fireballs and hit bonus runes with the football.</p>
        <button type="button" className="gg-inferno-action" onClick={() => command("start")}>TAP TO START</button>
        {view.practice && <small>Practice run · no ranked score</small>}
      </div>
    </section>}
    {view.phase === "paused" && <section className="gg-inferno-overlay gg-inferno-rules" aria-label="Paused">
      <div><h1>GAME PAUSED.</h1><p>Your survival time is frozen.</p>
        <button type="button" className="gg-inferno-action" onClick={() => command("resume")}>RESUME ›</button>
        <button type="button" className="gg-inferno-secondary" onClick={() => command("exit")}>RETURN TO BALLERS</button>
      </div>
    </section>}
    {["connecting", "start-error"].includes(view.phase) && <section className="gg-inferno-overlay gg-inferno-rules" aria-label="Ranked session">
      <div><h1>{view.phase === "connecting" ? "ENTERING ARENA…" : "RANKED UNAVAILABLE"}</h1>
        {view.phase === "start-error" && <><p role="alert">{view.error}</p>
          <button type="button" className="gg-inferno-action" onClick={() => command("retry")}>RETRY RANKED</button>
          <button type="button" className="gg-inferno-secondary" onClick={() => command("practice")}>PLAY PRACTICE</button></>}
        <button type="button" className="gg-inferno-secondary" onClick={() => command("exit")}>RETURN TO BALLERS</button>
      </div>
    </section>}
    {view.phase === "over" && <GameResults view={view} command={command} />}
  </div>, document.body);
}
