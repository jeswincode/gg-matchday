import { useRef } from "react";
import { useArcadeLease } from "./useArcadeLease";
import { createPortal } from "react-dom";
import { isGoldArena } from "./arenaTransition";
import "./flick-football.css";

export default function ArcadeChooser({ onSelect, onClose }) {
  const root=useRef(null);
  useArcadeLease(root,onClose);
  return createPortal(<div className="gg-arcade-picker" data-gold={isGoldArena()} ref={root} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Companion games">
    <div className="gg-arcade-picker-inner">
      <span className="gg-flick-kicker">BALLERS ARCADE</span><h1>GAMES</h1>
      <button type="button" onClick={()=>onSelect("inferno")}><span aria-hidden="true" className="gg-arcade-icon">♨</span><span><strong>INFERNO KEEP-UP</strong><small>Keep the ball alive.</small></span><span aria-hidden="true">›</span></button>
      <button type="button" onClick={()=>onSelect("flick")}><span aria-hidden="true" className="gg-arcade-icon">⚽</span><span><strong>FLICK FOOTBALL</strong><small>Flick. Aim. Score.</small></span><span aria-hidden="true">›</span></button>
      <button type="button" className="gg-arcade-cancel" onClick={onClose}>RETURN TO BALLERS</button>
    </div>
  </div>,document.body);
}
