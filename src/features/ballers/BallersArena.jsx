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
];

const shorts = lines.filter(phrase => phrase.length <= 11);
const columns = Array.from({ length: 11 }, (_, column) =>
  Array.from({ length: 25 }, (_, row) => {
    const phrase = lines[(column * 23 + row * 7) % lines.length];
    const pairs = [phrase, shorts[(column * 7 + row * 3 + 8) % shorts.length]];
    if (row % 3 === 0 && phrase.length < 15) pairs.push(shorts[(column * 3 + row + 5) % shorts.length]);
    const weights = [1.2, .9, 1, 1.46, .83];
    const words = pairs.map((text, index) => ({ text, weight: weights[(row + column + index * 2) % weights.length] }));
    return { words, width: words.reduce((sum, word) => sum + word.text.length * word.weight, 0) };
  }));

const desktopMotion = "(any-hover: hover) and (any-pointer: fine) and (prefers-reduced-motion: no-preference)";

function edgeOffset(ratio) {
  const edge = Math.sign(ratio) * Math.max(0, (Math.abs(ratio) - .42) / .58);
  return Math.min(1, Math.max(-1, edge));
}

export default function BallersArena({ interactive = false }) {
  const arena = useRef(null);
  useEffect(() => {
    if (!interactive) return;
    const stage = arena.current.parentElement;
    const motion = matchMedia(desktopMotion);
    let frame;

    function reset() {
      cancelAnimationFrame(frame);
      stage.style.removeProperty("--bl-look-x");
      stage.style.removeProperty("--bl-look-y");
    }

    function look(event) {
      if (event.pointerType !== "mouse" || !motion.matches) return;
      cancelAnimationFrame(frame);
      const { clientX, clientY } = event;
      frame = requestAnimationFrame(() => {
        const { left, top, width, height } = stage.getBoundingClientRect();
        stage.style.setProperty("--bl-look-x", edgeOffset((clientX - left) / width * 2 - 1).toFixed(3));
        stage.style.setProperty("--bl-look-y", edgeOffset((clientY - top) / height * 2 - 1).toFixed(3));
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
        {rows.map(({ words, width }, row) => <div className="bl-word-row" key={row} style={{ "--bl-word-width": width }}>
          {words.map(({ text, weight }, index) => <span key={index} style={{ "--bl-word-weight": weight }}>{text}</span>)}
        </div>)}
      </div>)}
      <div className="bl-arena-floor" />
    </div>
  </div>;
}
