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
];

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
      {Array.from({ length: 11 }, (_, column) => <div className="bl-word-column" key={column} style={{ "--column": column - 5 }}>
        {Array.from({ length: 13 }, (_, row) => {
          const phrase = lines[(column * 11 + row * 7) % lines.length];
          return <span key={row} data-weight={(row * 3 + column * 2) % 5}
            style={{ "--bl-letters": phrase.length }}>{phrase}</span>;
        })}
      </div>)}
      <div className="bl-arena-floor" />
    </div>
  </div>;
}
