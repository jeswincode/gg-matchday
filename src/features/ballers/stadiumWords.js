export const wallSize = { width: 1680, height: 420 };

const football = [
  "FIRST TOUCH", "MATCHDAY", "OFF THE BAR", "UNDER THE LIGHTS", "PLAY IT WIDE", "PLAYER OF THE MATCH",
  "FIRST ELEVEN", "STAY ON YOUR FEET", "FULL-TIME", "GOAL KICK", "THE AWAY END", "FROM THE SPOT",
  "LAST-DITCH BLOCK", "LINEUPS", "THE FLAGS STAY DOWN", "FIXTURES", "IT IS NOW", "GG RATING",
  "THE KEEPER GOT A HAND TO IT", "ON THE VOLLEY", "CLUB CAPTAINS", "HE’S PICKED HIS SPOT", "RANKINGS",
  "RIGHT INTO THE CORNER", "CLEAN SHEET", "THE TOUCHLINE", "HALF-TIME", "WHAT A SAVE", "ROSTER",
  "FORM TABLE", "AGÜEROOOO", "NEXT KICKOFF", "PASS AND MOVE", "LAST MINUTE", "CROSSBAR", "SET PIECE",
  "THEY THINK IT’S ALL OVER", "AWARDS", "GOLDEN BOOT", "MAN ON", "HE’S THROUGH", "SHARED RESULTS",
  "HOME AND AWAY", "BALLERS", "CLUBS", "COMMUNITIES", "INTO STOPPAGE TIME", "WING BACK", "FIVE-A-SIDE",
  "HIGH LINE", "BACK POST", "PASSING LANE", "TOP CORNER", "FALSE NINE", "COUNTERPRESS", "SECOND BALL",
  "KEEP IT MOVING", "BOX TO BOX", "PENALTY SHOOTOUT", "DUMMY RUN", "SWITCH PLAY", "CHIP SHOT",
  "THROUGH BALL", "DROP DEEP", "OPEN PLAY", "93:20", "OH, WHAT A FINISH", "ONE TOUCH AND IN",
  "THE FINAL WHISTLE", "COMPANION", "WIN THE SECOND BALL", "PRESSING TRIGGER", "A KICK TO REMEMBER",
];
const spanish = ["¡GOLAZO!", "TIQUI-TACA", "TIRO LIBRE", "EL CLÁSICO", "PASE FILTRADO"];

const clusters = [
  [120, 194, 176, 165], [342, 229, 165, 173], [590, 162, 187, 152],
  [846, 203, 206, 186], [1100, 167, 179, 151], [1322, 234, 175, 170], [1550, 183, 169, 163],
];
const anchors = ["HAT-TRICK", "FIRST TOUCH", "TOP CORNER", "MATCHDAY", "CLEAN SHEET", "ONE TOUCH", "FINAL WHISTLE"];

function buildWall() {
  let seed = 1954;
  function next() {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const words = [];
  function place(text, x, y, size, shade) {
    const width = text.length * size * .48;
    const halfWidth = width / 2;
    const halfHeight = size * .43;
    if (x - halfWidth < 8 || x + halfWidth > wallSize.width - 8 || y - halfHeight < 8 || y + halfHeight > 396) return false;
    if (words.some(word => Math.abs(word.x - x) < (word.width + width) / 2 + 4 &&
      Math.abs(word.y - y) < (word.size + size) * .43 + 2)) return false;
    words.push({ text, x, y, size, width, shade });
    return true;
  }
  clusters.forEach(([x, y], i) => place(anchors[i], x, y - (i % 3 - 1) * 30, 31 + (i % 3) * 5, 3));
  for (let i = 0; i < 334; i++) {
    const text = i % 24 === 9 ? spanish[Math.floor(i / 24) % spanish.length] : football[(i * 13 + Math.floor(i / 7)) % football.length];
    const [cx, cy, rx, ry] = clusters[(i * 3) % clusters.length];
    const size = i < 110 ? 12 + next() * 13 : 8 + next() * 8;
    const shade = i < 55 ? 1 + i % 3 : i % 4;
    for (let attempt = 0; attempt < 38; attempt++) {
      const angle = next() * 2 * Math.PI;
      const radius = Math.sqrt(next());
      const x = cx + Math.cos(angle) * rx * radius;
      const y = cy + Math.sin(angle) * ry * radius + Math.sin(x / 61) * 7;
      if (place(text, x, y, size, shade)) break;
    }
  }
  return words.map(word => {
    const edge = (word.x - wallSize.width / 2) / (wallSize.width / 2);
    return { ...word, y: 205 + (word.y - 205) * (1 + edge ** 2 * .105), slope: -edge * .075 };
  });
}

export const stadiumWords = buildWall();
