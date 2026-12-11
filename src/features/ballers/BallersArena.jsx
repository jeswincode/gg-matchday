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

export default function BallersArena() {
  return <div className="bl-arena" aria-hidden="true">
    <div className="bl-arena-world">
      {Array.from({ length: 11 }, (_, column) => <div className="bl-word-column" key={column} style={{ "--column": column - 5 }}>
        {Array.from({ length: 18 }, (_, row) => <span key={row} data-weight={(row * 3 + column * 2) % 5}>
          {lines[(column * 11 + row * 7) % lines.length]}
        </span>)}
      </div>)}
      <div className="bl-arena-floor" />
    </div>
  </div>;
}
