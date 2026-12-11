import { useEffect, useRef } from "react";

const lines = [
  "MATCH CENTRE", "OFF THE BAR", "FIRST TOUCH", "PLAYER OF THE MATCH", "THE FLAGS STAY DOWN", "CLUBS",
  "UNDER THE LIGHTS", "HALF-TIME", "HE’S THROUGH", "FROM THE SPOT", "A KICK TO REMEMBER", "SHARED RESULTS",
  "ONE TOUCH AND IN", "LINEUPS", "STAY ON YOUR FEET", "LAST-DITCH BLOCK", "MATCHDAY", "FIXTURES", "THE AWAY END",
  "HE’S PICKED HIS SPOT", "RANKINGS", "ROSTER", "RIGHT INTO THE CORNER", "GG RATING", "THE KEEPER GOT A HAND TO IT",
  "FULL-TIME", "CLUB CAPTAINS", "ON THE VOLLEY", "NEXT KICKOFF", "FORM TABLE", "HAT-TRICK", "THE TOUCHLINE",
  "COMPANION", "CLEAN SHEET", "PLAY IT WIDE", "HISTORY", "THAT’S SOME HIT", "SET PIECE", "KEEP IT MOVING",
  "WHAT A SAVE", "AWARDS", "SEASON RECORD", "INTO STOPPAGE TIME", "TOP CORNER", "SECOND BALL", "CAPTAIN’S CALL",
  "PASS AND MOVE", "THE FINAL WHISTLE", "HOME AND AWAY", "COMMUNITIES", "GOLDEN BOOT", "BALLERS",
  "PLAY ADVANTAGE", "COUNTERPRESS", "BACK POST", "LOW BLOCK", "FALSE NINE", "OFFSIDE TRAP",
  "93:20", "AGÜEROOOO", "THEY THINK IT’S ALL OVER", "IT IS NOW", "SOME PEOPLE ARE ON THE PITCH",
  "HALF SPACE", "SWITCH PLAY", "BOX TO BOX", "FIRST-TIME FINISH", "DUMMY RUN", "PRESSING TRIGGER",
  "INVERTED WINGER", "CHIP SHOT", "OPEN PLAY", "HIGH LINE", "QUICK THROW", "GOAL KICK", "PASSING LANE",
  "FINESSE SHOT", "THROUGH BALL", "MAN ON", "DROP DEEP", "STAY WIDE", "PENALTY SHOOTOUT", "FIVE-A-SIDE",
  "¡GOLAZO!", "LA CANCHA", "TIQUI-TACA", "FUERA DE JUEGO", "TIRO LIBRE", "A LA ESCUADRA", "DOBLETE",
  "EL CLÁSICO", "PASE FILTRADO", "PORTERÍA A CERO", "EL DERBI", "CONTRAGOLPE", "FÚTBOL TOTAL",
  "JUEGO DE POSICIÓN", "SOMBRERO", "LA AFICIÓN", "TIEMPO AÑADIDO", "CAÑO", "ZURDA", "PARED",
];

const shorts = lines.filter(phrase => phrase.length <= 11);
const weights = [1.42, .8, .94, 1.16, .88, 1.04];
const columns = Array.from({ length: 11 }, (_, column) =>
  Array.from({ length: 25 }, (_, row) => {
    const phrase = lines[(column * 23 + row * 11) % lines.length];
    const pairs = [phrase, shorts[(column * 7 + row * 3 + 8) % shorts.length]];
    if (row % 4 !== 1 && phrase.length < 15) pairs.push(shorts[(column * 3 + row + 5) % shorts.length]);
    const words = pairs.map((text, index) => ({ text, weight: weights[(row + column + index * 2) % weights.length] }));
    return { words, width: words.reduce((sum, word) => sum + word.text.length * word.weight, 0) };
  }));

const desktopMotion = "(any-hover: hover) and (any-pointer: fine) and (prefers-reduced-motion: no-preference)";

function edgeOffset(ratio) {
  const edge = Math.sign(ratio) * Math.max(0, (Math.abs(ratio) - .42) / .58);
  return Math.min(1, Math.max(-1, edge));
}

function WordRows({ rows }) {
  return rows.map(({ words, width }, row) => <div className="bl-word-row" key={row} style={{ "--bl-word-width": width }}>
    {words.map(({ text, weight }, index) => <span key={index} style={{ "--bl-word-weight": weight }}>{text}</span>)}
  </div>);
}

export default function BallersArena({ interactive = false }) {
  const arena = useRef(null);
  useEffect(() => {
    if (!interactive) return;
    const stage = arena.current.parentElement;
    const motion = matchMedia(desktopMotion);
    let frame = 0;
    let priorX;
    let priorY;

    function reset() {
      cancelAnimationFrame(frame);
      frame = 0;
      priorX = priorY = undefined;
      stage.style.removeProperty("--bl-look-x");
      stage.style.removeProperty("--bl-look-y");
    }

    function look(event) {
      if (event.pointerType !== "mouse" || !motion.matches) return;
      cancelAnimationFrame(frame);
      const { clientX, clientY } = event;
      frame = requestAnimationFrame(() => {
        const { left, top, width, height } = stage.getBoundingClientRect();
        const x = edgeOffset((clientX - left) / width * 2 - 1).toFixed(3);
        const y = edgeOffset((clientY - top) / height * 2 - 1).toFixed(3);
        if (x !== priorX) stage.style.setProperty("--bl-look-x", priorX = x);
        if (y !== priorY) stage.style.setProperty("--bl-look-y", priorY = y);
      });
    }

    stage.addEventListener("pointermove", look, { passive: true });
    stage.addEventListener("pointerleave", reset);
    motion.addEventListener("change", reset);
    return () => {
      reset();
      stage.removeEventListener("pointermove", look);
      stage.removeEventListener("pointerleave", reset);
      motion.removeEventListener("change", reset);
    };
  }, [interactive]);

  return <div className="bl-arena" ref={arena} data-interactive={interactive || undefined} aria-hidden="true">
    <div className="bl-arena-world">
      {columns.map((rows, column) => <div className="bl-word-column" key={column} style={{ "--column": column - 5 }}>
        <div className="bl-wall-type"><WordRows rows={rows} /></div>
        <div className="bl-glass-reflection"><WordRows rows={rows.slice(-10).reverse()} /></div>
      </div>)}
      <div className="bl-arena-floor" />
    </div>
  </div>;
}
