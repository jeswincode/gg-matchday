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

export const domeTexture = { width: 4500, height: 1500 };

function buildDome() {
  const { width, height } = domeTexture;
  let seed = 1954;
  const random = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const words = [];
  function place(text, x, y, size, shade) {
    const lettering = text.length * size * .48;
    if (x < lettering / 2 || x > width - lettering / 2 || y < size || y > height - size) return false;
    if (words.some(word => Math.min(Math.abs(word.x - x), width - Math.abs(word.x - x)) < (word.width + lettering) / 2 + 8 &&
      Math.abs(word.y - y) < (word.size + size) * .47 + 4)) return false;
    words.push({ text, x, y, size, width: lettering, shade });
    return true;
  }

  const clusters = Array.from({ length: 64 }, (_, index) => [
    (index % 16 + .45 + (random() - .5) * .45) * width / 16,
    (Math.floor(index / 16) + .35 + (random() - .5) * .65) * height / 4,
  ]);
  for (let i = 0; i < 1350; i++) {
    const [cx, cy] = clusters[(i * 17) % clusters.length];
    const text = i % 37 === 9 ? spanish[Math.floor(i / 37) % spanish.length]
      : football[(i * 13 + Math.floor(i / 7)) % football.length];
    const size = i < 84 ? 31 + random() * 13 : i < 450 ? 17 + random() * 16 : 11 + random() * 12;
    for (let attempt = 0; attempt < 20; attempt++) {
      const angle = random() * 2 * Math.PI;
      const radius = Math.sqrt(random());
      const x = cx + Math.cos(angle) * 205 * radius;
      const y = cy + Math.sin(angle) * 275 * radius;
      if (place(text, x, y, size, i < 84 ? 3 : i % 4)) break;
    }
  }
  return words;
}

export const stadiumWords = buildDome();
