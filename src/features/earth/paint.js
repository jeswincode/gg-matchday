// The painter works in half-size pixels. Each prop is a separate transparent
// sprite, with its origin at the centre of its footprint's near edge.

export const project = (x, y) => [14 * x - 3 * y, 9 * y];
export const unproject = (u, v) => ({ x: Math.round((u + v / 3) / 14), y: Math.round(v / 9) });
export function random(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}

export function painter(c, gold, seed = 8) {
  const rand = random(seed);
  const pick = (a) => a[Math.floor(rand() * a.length)];
  const ink = "#211b30",
    trim = gold ? "#dea245" : "#a667cc",
    flag = gold ? "#985f2a" : "#693582",
    cream = "#ffe3ad";
  function r(x, y, w, h, color) {
    c.fillStyle = color;
    c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }
  function poly(color, ...a) {
    c.fillStyle = color;
    c.beginPath();
    for (let i = 0; i < a.length; i += 2) c.lineTo(a[i], a[i + 1]);
    c.closePath();
    c.fill();
  }
  function oval(x, y, w, h, color) {
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
    c.fill();
  }
  function glow(x, y, size, color = "#ffac45") {
    const g = c.createRadialGradient(x, y, 0, x, y, size);
    g.addColorStop(0, color + "9c");
    g.addColorStop(1, color + "00");
    r(x - size, y - size, size * 2, size * 2, g);
  }
  function slab(x, y, w, d, h, front = "#705661", top = "#ad8380", side = "#493948") {
    const b = d / 3;
    r(x, y - h, w, h, front);
    poly(side, x + w, y, x + w + b, y - d, x + w + b, y - d - h, x + w, y - h);
    poly(top, x, y - h, x + b, y - h - d, x + w + b, y - h - d, x + w, y - h);
    r(x, y - h, w, 1, "#ffdba84d");
    r(x, y - 1, w, 1, "#160f2566");
  }
  function sign(x, y, label, w = 70) {
    r(x - w / 2 - 2, y - 7, w + 4, 14, ink);
    r(x - w / 2 - 1, y - 6, w + 2, 12, "#bd9271");
    r(x - w / 2, y - 5, w, 10, "#302337");
    c.font = "bold 8px sans-serif";
    c.textAlign = "center";
    c.fillStyle = "#ffe6ba";
    c.fillText(label.toUpperCase(), x, y + 3, w - 5);
  }
  function ball(x, y, s = 1) {
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    oval(0, 0, 8, 8, ink);
    oval(0, -0.6, 7, 7, "#fff0cf");
    poly(ink, -3, -1, 0, -3, 3, -1, 2, 2, -2, 2);
    for (let i = 0; i < 5; i++) {
      c.rotate((Math.PI * 2) / 5);
      poly(ink, -3, 7, -2, 5, 1, 4, 3, 7);
    }
    c.restore();
  }
  function cup(x, y) {
    r(x - 5, y - 2, 10, 2, "#eb9329");
    r(x - 1, y - 7, 3, 6, "#ffd054");
    for (const side of [-1, 1]) {
      oval(x + side * 5, y - 11, 4, 4, "#e89733");
      oval(x + side * 5, y - 11, 2, 2, ink);
    }
    poly("#ec8e14", x - 6, y - 16, x + 6, y - 16, x + 4, y - 7, x, y - 5, x - 4, y - 7);
    r(x - 5, y - 16, 9, 2, "#ffe983");
    r(x - 4, y - 14, 3, 5, cream);
    glow(x, y - 9, 13);
  }
  function lamp(x, y, flood = false) {
    const h = flood ? 48 : 29;
    slab(x - 3, y, 6, 3, 4, "#413244", "#9d7c74");
    r(x - 1, y - h, 2, h - 3, ink);
    r(x, y - h, 1, h - 4, "#70504c");
    if (flood) {
      r(x - 13, y - h - 8, 26, 13, ink);
      for (let i = -2; i <= 2; i++)
        for (let j = 0; j < 2; j++) r(x + i * 5 - 2, y - h - 6 + j * 5, 4, 4, "#fff1ce");
      glow(x, y - h, 24, "#ffce95");
    } else {
      r(x - 4, y - h, 8, 10, ink);
      poly("#463043", x - 5, y - h, x, y - h - 5, x + 5, y - h);
      r(x - 2, y - h + 1, 5, 6, "#ffba49");
      r(x - 1, y - h + 1, 3, 5, "#fffae3");
      glow(x, y - h + 3, 16);
      glow(x, y, 12, "#ce7942");
    }
  }
  function leaves(x, y, size, pink = false) {
    const colors = pink
      ? ["#55314d", "#86466a", "#b76896", "#dc8fbc", "#ffb9d1"]
      : pick([
          ["#182931", "#263b32", "#415337", "#67733a", "#9b9d4d"],
          ["#142836", "#1e3739", "#304e40", "#487049", "#76884c"],
        ]);
    for (let j = 0; j < 38; j++) {
      const dx = rand() * 2 - 1,
        dy = (rand() * 2 - 1) * Math.sqrt(1 - dx * dx);
      const k = Math.min(3, Math.max(0, Math.floor(1.2 - dy - dx + rand())));
      const w = size * (0.3 + rand() * 0.34);
      const u = x + dx * size - w / 2,
        v = y + dy * size * 0.85 - w / 2;
      r(u + 1, v + 2, w, w, colors[0]);
      r(u, v, w, w, colors[k]);
      r(u, v, w, Math.max(1, w * 0.3), colors[k + 1]);
    }
  }
  function tree(x, y, size = 1, pink = false) {
    oval(x + 2, y, 15 * size, 5 * size, "#211b3066");
    r(x - 2, y - 24 * size, 5, 24 * size, "#342333");
    r(x - 1, y - 19 * size, 2, 19 * size, "#714337");
    for (const [a, b] of [
      [-9, -20],
      [9, -22],
      [0, -33],
    ])
      leaves(x + a * size, y + b * size, 10 * size, pink);
  }
  function windowPane(x, y, w, h) {
    r(x - 2, y - 2, w + 4, h + 5, ink);
    r(x, y, w, h, pick(["#fa9c37", "#dc7140", "#ffc263"]));
    r(x + 1, y + 1, w - 3, h * 0.45, "#ffe69a");
    r(x + w / 2, y, 1, h, "#512e32");
    r(x, y + h / 2, w, 1, "#482a36");
    r(x - 2, y + h + 2, w + 4, 2, "#ab8071");
    glow(x + w / 2, y + h / 2, w * 1.3);
  }
  function bunting(x, y) {
    r(x - 5, y, 10, 22, flag);
    r(x - 5, y, 2, 22, trim);
    poly(flag, x - 5, y + 21, x + 5, y + 21, x + 5, y + 27, x, y + 23, x - 5, y + 27);
    r(x - 6, y, 12, 1, cream);
    ball(x, y + 10, 0.47);
  }
  function pitch(x, y, w, h) {
    c.save();
    c.translate(x, y);
    c.transform(1, 0, -1 / 3, 1, 0, 0);
    for (let i = 0; i < 12; i++) r((i * w) / 12, 0, w / 12 + 1, h, i % 2 ? "#55703b" : "#688143");
    c.strokeStyle = "#f0dfaf";
    c.lineWidth = 0.9;
    c.strokeRect(3, 3, w - 6, h - 6);
    r(w / 2, 3, 1, h - 6, "#f0dfaf");
    c.beginPath();
    c.arc(w / 2, h / 2, h * 0.185, 0, 2 * Math.PI);
    c.stroke();
    for (const left of [true, false]) {
      c.strokeRect(left ? 3 : w * 0.8 - 3, h * 0.23, w * 0.2, h * 0.54);
      c.strokeRect(left ? 3 : w * 0.92 - 3, h * 0.35, w * 0.08, h * 0.3);
      c.strokeRect(left ? 0 : w - 5, h * 0.39 - 4, 5, h * 0.22 + 4);
    }
    c.restore();
  }
  return {
    r,
    slab,
    poly,
    oval,
    ball,
    glow,
    tree,
    leaves,
    lamp,
    pitch,
    windowPane,
    cup,
    sign,
    rand,
    pick,
    trim,
    flag,
    ink,
    cream,
    bunting,
  };
}

export function ground(c, map, gold) {
  const { r, slab, glow, tree, lamp, windowPane, pitch, rand, pick, flag, trim, bunting, ball } = painter(
    c,
    gold,
  );
  {
    const w = map.width * 14,
      h = map.height * 9;
    r(-600, -500, 1800, 1100, "#15232c");
    for (let i = 0; i < 420; i++) tree(rand() * 1100 - 385, rand() * 650 - 225, 0.6 + rand() * 1.4);
    slab(-h / 3 - 7, h, w + 6, h + 6, 10, "#483447", "#715258");
    for (let y = 0; y < h - 6; y += 6)
      for (let x = 0; x < w - 12; x += 12) {
        const u = x - y / 3;
        r(u, y, 12, 5, pick(["#90665a", "#996f60", "#895f56", "#a57861"]));
      }
    if (map.field) {
      if (map.zone === "stadium")
        for (let j = 0; j < 6; j++) slab(-j * 3, j * 9, w - 12, 9, 6, "#403144", j % 2 ? flag : trim);
      pitch(58, 62, w - 150, h - 108);
    } else {
      slab(-6, 0, w - 10, 7, 49, "#503846", "#84665c");
      for (let i = 0; i < w - 20; i += 12)
        for (let j = 0; j < 6; j++) r(i, -47 + j * 7, 11, 6, pick(["#704d45", "#604349", "#624446"]));
      for (let i = 30; i < w - 28; i += 51) {
        windowPane(i, -35, 16, 20);
        bunting(i + 28, -42);
        glow(i, -22, 24);
      }
      if (map.zone.startsWith("club:")) {
        for (const x of [1, 2, 5, 20, 23, 24]) slab(x * 14 - 18, 41, 6, 7, 32, "#71504a", "#c7977b");
        r(28, 47, w - 95, 14, flag);
        r(29, 48, w - 98, 1, trim);
        r(29, 59, w - 98, 1, trim);
      }
      for (const i of [-5, w - 14]) slab(i - h / 3, h, 8, h, 23, "#523944", "#987775", "#503442");
      const u = w / 2 - 50;
      r(u - 58, 89, 116, 48, flag);
      r(u - 55, 92, 110, 42, "#b28669");
      r(u - 53, 94, 106, 38, flag);
      ball(u, 113, 1.5);
      for (const i of [-4, w - 14]) lamp(i - h / 3, h);
    }
  }
}
