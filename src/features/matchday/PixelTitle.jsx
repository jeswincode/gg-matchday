import { useId } from "react";

// Five-by-seven glyphs. The BALLERS glyphs use the same pixels as the loader mark.
const glyphs = {
  A: [14, 27, 27, 31, 27, 27, 27], B: [30, 27, 27, 30, 27, 27, 30], C: [15, 24, 24, 24, 24, 24, 15],
  D: [30, 27, 27, 27, 27, 27, 30], E: [31, 24, 24, 30, 24, 24, 31], F: [31, 24, 24, 30, 24, 24, 24],
  G: [15, 24, 24, 27, 27, 27, 15], H: [27, 27, 27, 31, 27, 27, 27], I: [31, 14, 14, 14, 14, 14, 31],
  J: [7, 3, 3, 3, 27, 27, 14], K: [27, 27, 30, 28, 30, 27, 27], L: [24, 24, 24, 24, 24, 24, 31],
  M: [27, 31, 31, 21, 21, 17, 17], N: [19, 27, 31, 31, 27, 19, 19], O: [14, 27, 27, 27, 27, 27, 14],
  P: [30, 27, 27, 30, 24, 24, 24], Q: [14, 27, 27, 27, 29, 30, 15], R: [30, 27, 27, 30, 28, 26, 27],
  S: [15, 24, 24, 14, 3, 3, 30], T: [31, 14, 14, 14, 14, 14, 14], U: [27, 27, 27, 27, 27, 27, 14],
  V: [27, 27, 27, 27, 27, 14, 4], W: [17, 17, 21, 21, 31, 31, 27], X: [27, 27, 14, 4, 14, 27, 27],
  Y: [27, 27, 27, 14, 4, 4, 4], Z: [31, 3, 6, 12, 24, 24, 31],
  0: [14, 27, 27, 27, 27, 27, 14], 1: [4, 12, 4, 4, 4, 4, 14], 2: [30, 3, 3, 14, 24, 24, 31],
  3: [30, 3, 3, 14, 3, 3, 30], 4: [27, 27, 27, 31, 3, 3, 3], 5: [31, 24, 24, 30, 3, 3, 30],
  6: [15, 24, 24, 30, 27, 27, 14], 7: [31, 3, 6, 6, 12, 12, 12], 8: [14, 27, 27, 14, 27, 27, 14],
  9: [14, 27, 27, 15, 3, 3, 30], "-": [0, 0, 0, 31, 0, 0, 0], ".": [0, 0, 0, 0, 0, 12, 12],
  "'": [12, 12, 8, 0, 0, 0, 0], "&": [12, 18, 20, 8, 21, 18, 13],
};

function layout(text, maxLetters) {
  const lines = [];
  let line = "";
  for (const word of text.split(/\s+/).flatMap(word => word.match(new RegExp(".{1," + maxLetters + "}", "g")) || [])) {
    if (line && line.length + word.length + 1 > maxLetters) {
      lines.push(line);
      line = "";
    }
    line = line ? line + " " + word : word;
  }
  if (line) lines.push(line);
  return lines;
}

function pixelPath(lines) {
  const width = Math.max(...lines.map(line => line.length * 6 - 1));
  let path = "";
  for (const [lineIndex, line] of lines.entries()) {
    const left = Math.floor((width - (line.length * 6 - 1)) / 2);
    for (const [index, character] of [...line].entries()) {
      const rows = glyphs[character];
      if (!rows) continue;
      for (const [row, mask] of rows.entries()) {
        for (let col = 0; col < 5; col++) {
          if (mask & (1 << (4 - col))) path += "M" + (left + index * 6 + col) + " " + (lineIndex * 9 + row) + "h1v1h-1z";
        }
      }
    }
  }
  return { width, height: lines.length * 9 - 2, path };
}

function PixelArt({ name, limit, id, stacked }) {
  const { width, height, path } = pixelPath(layout(name, limit));
  return <svg className={stacked ? "bl-pixel-art bl-pixel-art--stacked" : "bl-pixel-art"} viewBox={"0 0 " + width + " " + height}
    width={width} height={height} shapeRendering="crispEdges" aria-hidden="true">
    <defs>
      <linearGradient id={id + "-bands"} x2="0%" y2="100%">
        <stop offset="0%" stopColor="var(--bl-ink)" />
        <stop offset="20%" stopColor="var(--bl-ink)" />
        <stop offset="20%" stopColor="var(--bl-accent)" />
        <stop offset="80%" stopColor="var(--bl-accent)" />
        <stop offset="80%" stopColor="var(--bl-signal)" />
      </linearGradient>
      <radialGradient id={id + "-light"} className="bl-pixel-gradient" r="55%">
        <stop offset="0%" stopColor="var(--bl-ink)" />
        <stop offset="40%" stopColor="var(--bl-signal)" />
        <stop offset="100%" stopColor="var(--bl-signal)" stopOpacity="0" />
      </radialGradient>
      <path id={id + "-letters"} d={path} />
    </defs>
    <use href={"#" + id + "-letters"} fill={"url(#" + id + "-bands)"} />
    <use className="bl-pixel-light" href={"#" + id + "-letters"} fill={"url(#" + id + "-light)"} />
  </svg>;
}

export default function PixelTitle({ name }) {
  const id = useId();
  const text = name.normalize("NFD").replace(/\p{M}/gu, "").toUpperCase().replaceAll("’", "'").trim();
  if (!text || [...text].some(char => char !== " " && !Object.hasOwn(glyphs, char))) {
    return <span className="bl-pixel-title bl-pixel-title--fallback" aria-hidden="true">{name}</span>;
  }
  return <span className="bl-pixel-title" aria-hidden="true">
    <PixelArt name={text} limit={20} id={id + "-wide"} />
    <PixelArt name={text} limit={9} id={id + "-compact"} stacked />
  </span>;
}
