import { painter, random } from "./paint.js";
import { tree, lamppost, boat } from "./scenery.js";
import { selectSprite, sprite, parts } from "./sprites.js";

// The quay bends away from the plaza. Beyond the promenade the bridge
// follows the same logical tile column on a diagonal deck.
export function cityPoint(x, y) {
  // Both decks run diagonally. Spread the turn over unwalkable water
  // between them so the inverse stays one-to-one at the far abutments.
  const right = Math.max(0, y - 31) * Math.max(0, Math.min(1, (x - 24) / 18));
  const left = Math.max(0, y - 34) * Math.max(0, Math.min(1, (24 - x) / 11));
  return [
    14 * x + (x - 27) * (y - 20) * 0.061 - right * 11 - left * 12,
    y * 10 + Math.max(0, x - 32) * Math.min(1, y / 30) * -1.15 - right * 3 - left * 2,
  ];
}
export function cityTile(u, v) {
  let x = u / 14,
    y = v / 10;
  for (let j = 0; j < 28; j++) {
    const [a, b] = cityPoint(x, y);
    x += (u - a) / 14;
    y += (v - b) / 10;
  }
  return { x: Math.round(x), y: Math.round(y) };
}

function shadow(c, x, y, w, h, opacity = 0.72) {
  c.save();
  c.translate(x, y);
  c.scale(w, h);
  c.globalAlpha *= opacity;
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, "#1b1528");
  g.addColorStop(0.66, "#1b1528b3");
  g.addColorStop(1, "#1b152800");
  c.fillStyle = g;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
}
function planter(c, x, y, w, h, seed) {
  const rand = random(seed);
  function oval(offset, a, b, col) {
    c.fillStyle = col;
    c.beginPath();
    c.ellipse(x, y + offset, a, b, 0, 0, Math.PI * 2);
    c.fill();
  }
  shadow(c, x, y, w + 6, h + 5);
  oval(0, w, h, "#544052");
  oval(-2, w, h, "#bd9788");
  oval(-2, w - 2, h - 1, "#41402f");
  for (let i = 0; i < w * 8; i++) {
    const dx = rand() * 2 - 1,
      dy = (rand() * 2 - 1) * Math.sqrt(1 - dx * dx);
    c.fillStyle = [
      "#233525",
      "#34412a",
      "#595d30",
      "#788343",
      "#495128",
      "#596832",
      "#9a6082",
      "#dc85bc",
      "#eac3b0",
    ][Math.floor(rand() * 9)];
    c.fillRect(x + dx * (w - 3), y - 5 + dy * (h - 1), 1.4, 1.7);
  }
}
function bench(c) {
  const { slab } = painter(c, false);
  shadow(c, 0, 0, 22, 5);
  for (const x of [-14, 14]) slab(x, -1, 2, 4, 6, "#362232", "#77525a");
  for (let i = 0; i < 4; i++) slab(-16, -5 - i * 1.2, 32, 1.1, 1, "#4a2926", "#cf8956");
  for (const x of [-14, 13]) slab(x, -7, 1.5, 1, 8, "#221828", "#915858");
  for (let i = 0; i < 2; i++) slab(-16, -10 - i * 2.5, 32, 1, 2, "#844432", "#d48b55");
}
export function furniture(c, o, gold, kit) {
  const kind = selectSprite(o);
  if (kind) {
    const width = parts[kind][7];
    shadow(c, 0, -3, width * 0.56, width * 0.122);
    if (!sprite(c, kit, kind, 0, 0, o.label, width, gold)) {
      c.fillStyle = "#16171f";
      c.fillRect(-42, -22, 84, 22);
      c.fillStyle = "white";
      c.font = '800 10px "Ballers Display"';
      c.textAlign = "center";
      c.fillText(o.label, 0, -8, 80);
    }
    return;
  }
  if (o.kind === "tree") {
    const seed = o.x * 127 + o.y;
    planter(c, 0, 0, 13, 6, seed);
    tree(c, 0, -3, 36 + (seed % 21), seed % 16);
  }
  if (o.kind === "lamp") lamppost(c, 0, 0, 0.89, gold, (o.x + o.y) % 3 === 0);
  if (o.kind === "flowers") planter(c, 0, 0, 25, 6, o.x);
  if (o.kind === "bench") bench(c);
  if (o.kind === "club") planter(c, 0, -25, 50, 24, o.x);
  if (o.kind === "board" || o.kind === "sign") {
    const { slab, ball, r } = painter(c, gold);
    for (const i of [-1, 1]) slab(i * 19, 0, 2, 2, 34, "#543435", "#a17a5e");
    slab(-24, -4, 48, 3, 31, "#866457", "#c49c79");
    r(-22, -33, 44, 27, "#282333");
    c.font = '800 7px "Ballers Display"';
    c.textAlign = "center";
    c.fillStyle = "#fff1df";
    c.fillText(o.kind === "board" ? "MATCHDAY" : "CLUBS", 0, -25);
    for (let j = 0; j < 3; j++) {
      ball(-15, -20 + 5 * j, 0.24);
      r(-10, -21 + 5 * j, 21 - j * 3, 1, "#dcaa72");
    }
  }
}

export function waterfront(c, map, kit, gold) {
  const rand = random(49441);
  const { r, oval, slab, poly } = painter(c, gold);
  const sky = c.createLinearGradient(0, -103, 0, -19);
  sky.addColorStop(0, "#37284f");
  sky.addColorStop(0.5, "#8f6287");
  sky.addColorStop(0.8, "#ffa48a");
  sky.addColorStop(1, "#ffdbac");
  r(-300, -400, 1500, 500, sky);
  for (let i = 0; i < 400; i++)
    r(rand() * 1260 - 240, -40 - rand() * 110, rand() * 40, 1 + rand() * 1.8, "#ffceb646");
  for (let j = 0; j < 3; j++)
    for (let x = -300; x < 1100; x += 2) {
      const h = 33 - j * 17 + Math.sin(x / 71 + j) * 17 + Math.cos(x / 31 + j) * 4 + rand() * 4;
      r(x, -h, 3, h + 55, ["#75546b", "#52435e", "#28283e"][j]);
    }
  // Distant townhouses sit outside the walkable district.
  for (let j = 0; j < 3; j++) {
    for (let x = -260; x < 1030; ) {
      const w = 14 + rand() * 14 + j * 13;
      const y = -5 + j * 18 + Math.sin(x * 0.022) * 12 + rand() * 11;
      const h = 10 + rand() * 15 + j * 9;
      const col = ["#705161", "#745251", "#745961", "#675165", "#9e776d"][Math.floor(rand() * 5)];
      slab(x, y, w, 7, h, col, "#4b3c52", "#483442");
      const roof = rand() < 0.22 ? 2 : 5 + rand() * 11;
      for (let k = 0; k < roof; k += 1.5)
        slab(x - 2 + k * 0.68, y - h - k, w + 4 - k * 1.28, 8, 1.5, "#322d42", "#554860", "#272238");
      if (rand() > 0.35) slab(x + w * 0.65, y - h - roof, 3, 4, 6, "#695057", "#ab8777");
      for (let i = 4; i < w - 3; i += 6)
        for (let k = 6; k < h - 2; k += 9) {
          r(x + i - 1, y - k - 1, 4, 6, "#2c2235");
          r(x + i, y - k, 2, 4, rand() > 0.5 ? "#f6aa5b" : "#8a6359");
          r(x + i, y - k + 1, 2, 1, "#613834");
        }
      if (roof > 8 && w > 26) {
        const u = x + 5 + w * 0.3;
        slab(u - 4, y - h + 2, 9, 5, 6, col, "#48334b");
        for (let k = 0; k < 5; k++) slab(u - 5 + k, y - h - 4 - k, 11 - 2 * k, 5, 1.1, "#976965", "#675061");
        r(u - 1, y - h - 3, 3, 4, "#ffd283");
      }
      if (j === 2 && rand() > 0.55) tree(c, x, y, rand() * 31 + 23, Math.floor(rand() * 8));
      x += w + rand() * 5;
    }
    for (let x = -260; x < 1020; x += 8 + rand() * 18)
      tree(c, x, j * 18 + rand() * 25 - 9, 20 + rand() * 29, Math.floor(rand() * 9));
    r(-300, -240, 1500, 299, j === 2 ? "#30244441" : "#754e7238");
  }
  // Clock tower above the old town and an offset, stepped cupola.
  for (const [x, y, s] of [
    [167, -18, 0.73],
    [583, -6, 1.14],
  ]) {
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    slab(-12, 0, 24, 8, 36, "#755059", "#b67869");
    for (let k = -8; k <= 8; k += 4) {
      r(k, -31, 2, 17, "#402844");
      r(k, -30, 1, 14, "#ffb36e");
    }
    slab(-14, -33, 28, 8, 3, "#493346", "#e0a379");
    for (let i = 0; i < 15; i++) {
      const a = Math.sqrt(225 - i * i);
      slab(-a, -37 - i, 2 * a, 4, 1.5, "#423044", "#64516a");
      r(-a * 0.66, -39 - i, 1, 1.3, "#c68771");
    }
    r(-1, -67, 2, 13, "#34273b");
    r(-1, -66, 1, 2, "#ffcc8b");
    c.restore();
  }
  // Cobblestones and circular inlay. The same low-frequency lighting spans
  // the seams between individual bricks.
  r(-300, 48, 1500, 375, "#765e64");
  for (let j = 0; j < 94; j++) {
    const y = 48 + j * 3.5;
    for (let x = -300 + (j % 2) * 4; x < 1100; x += 8) {
      const k = Math.floor(rand() * 9 + 5 * Math.sin(x * 0.018) + 5 * Math.cos(y * 0.03));
      c.fillStyle = "rgb(" + (151 + k) + "," + (119 + k) + "," + (115 + k) + ")";
      c.fillRect(x, y, 7.7, 3.26);
      c.fillStyle = "#ffd9b425";
      c.fillRect(x, y, 7.5, 0.48);
    }
  }
  // Curved stone borders lead from the upper streets to the promenade.
  for (const pts of [
    [182, 63, 223, 140, 132, 186, 164, 302],
    [516, 88, 424, 136, 482, 234, 466, 296],
    [684, 68, 560, 155, 666, 229, 598, 289],
  ]) {
    for (const delta of [-13, 13]) {
      c.save();
      c.translate(delta, 0);
      c.beginPath();
      c.moveTo(...pts.slice(0, 2));
      c.bezierCurveTo(...pts.slice(2));
      for (const [width, tone] of [
        [5, "#3d2d4444"],
        [3, "#ffdbab61"],
        [1, "#75586d91"],
      ]) {
        c.lineWidth = width;
        c.strokeStyle = tone;
        c.stroke();
      }
      c.restore();
    }
  }
  const [fx, fy] = cityPoint(26, 28);
  for (const i of [4, 3, 2, 1, 0]) {
    c.beginPath();
    c.ellipse(fx, fy, 80 + i * 6, 39 + i * 3, 0, 0, Math.PI * 2);
    c.strokeStyle = i % 2 ? "#614f5b" : "#ebc29d";
    c.lineWidth = i === 3 ? 3 : 1;
    c.stroke();
  }
  for (let i = 0; i < 25; i++) planter(c, rand() * 930 - 100, 52 + rand() * 14, 22 + rand() * 40, 8, i);
  for (const o of map.objects) {
    const [x, y] = cityPoint(o.x, o.y);
    if (o.w > 4) shadow(c, x + 4, y - o.d * 4, o.w * 9, o.d * 7, 0.68);
  }
  for (const [x, y] of [
    [178, 148],
    [530, 160],
  ])
    for (let i = 0; i < 8; i++) r(x - i * 0.5, y + i * 2.7, 18, 1.3, "#f8d3b091");
  for (let j = 0; j < 2; j++) {
    const x = j ? 552 : 118,
      y = j ? 167 : 171;
    oval(x, y, 58, 17, "#cfac89");
    oval(x, y, 56, 16, "#555f33");
    for (let i = 0; i < 1150; i++) {
      const a = rand() * Math.PI * 2,
        l = Math.sqrt(rand());
      r(x + Math.cos(a) * 54 * l, y + Math.sin(a) * 15 * l, 1.4, 1.3, rand() > 0.5 ? "#747738" : "#454f34");
    }
  }
  for (const [x, y, w] of [
    [62, 176, 31],
    [124, 185, 21],
    [232, 82, 39],
    [471, 198, 23],
    [555, 158, 32],
    [665, 154, 46],
    [213, 262, 20],
    [417, 253, 16],
    [97, 306, 26],
    [285, 328, 18],
    [439, 323, 15],
  ])
    planter(c, x, y, w, 6, Math.round(x + y));
  const edge = (x) =>
    351 -
    Math.max(0, x - 333) * 0.092 -
    Math.min(28, Math.max(0, x - 530) * 0.33) +
    Math.sin((x - 260) / 90) * 3;
  c.save();
  c.beginPath();
  c.moveTo(-300, 700);
  for (let x = -300; x < 1100; x += 5) c.lineTo(x, edge(x));
  c.lineTo(1100, 700);
  c.clip();
  const water = c.createLinearGradient(0, 285, 0, 490);
  water.addColorStop(0, "#111c35");
  water.addColorStop(1, "#344360");
  r(-300, 240, 1500, 500, water);
  for (let i = 0; i < 52000; i++) {
    const x = rand() * 1280 - 240,
      y = rand() * 370 + 280;
    const light = Math.sin(x * 0.074 + rand() * 0.48) > 0.92 && y - edge(x) < 100 && rand() > 0.46;
    c.fillStyle = light
      ? rand() > 0.55
        ? "#ffaf5980"
        : "#ffce8775"
      : rand() > 0.45
        ? "#737da233"
        : "#12193365";
    c.fillRect(x, y, rand() * 7 + 1, rand() * 1.5 + 0.35);
  }
  c.restore();
  for (let x = -300; x < 1100; x += 2) {
    const y = edge(x);
    for (let j = 0; j < 4; j++)
      r(x, y + j * 4, 2.3, 4, j === 0 ? "#986c64" : j === 3 ? "#392e43" : "#604958");
    r(x, y - 2, 2, 3, "#d0a089");
    r(x, y + 16, 2, 3, "#10132bba");
  }
  for (let x = -300; x < 1100; x += 8) {
    const y = edge(x);
    for (let j = 1; j < 4; j++) r(x + (j % 2) * 4, y + j * 4, 7, 3, rand() > 0.5 ? "#231e3445" : "#f1b09126");
    if (Math.abs(x - 623) < 41 || Math.abs(x - 145) < 40) continue;
    slab(x, y - 1, 1.6, 1.2, 6, "#231c30", "#baa093");
    for (let k = 0; k < 8; k++) r(x + k, edge(x + k) - 6 + Math.sin(k * 0.392) * 1.5, 1, 1, "#211926");
    if ((x + 300) % 96 === 0) lamppost(c, x, y - 2, 0.76, gold, true);
  }
  // Opposite bank and the stone abutments under each bridge.
  for (let x = -300; x < 1100; x += 3) {
    const y = 429 + Math.cos(x / 67) * 11 - 33 * Math.exp(-((x - 498) ** 2) / 2900);
    r(x, y, 4, 704 - y, "#34422f");
    r(x, y, 4, 5, "#8c655a");
    r(x, y - 2, 4, 3, "#b89075");
  }
  for (const [x, y] of [
    [512, 374],
    [75, 407],
  ]) {
    shadow(c, x, y + 18, 67, 11);
    for (let j = 0; j < 6; j++) slab(x - 39 - j * 2, y + 23 - j * 4, 80 + j * 2, 11, 5, "#574455", "#9a7470");
    slab(x - 39, y, 78, 18, 4, "#705363", "#b88c79");
    for (let j = 0; j < 14; j++)
      tree(c, x + (j % 2 ? 1 : -1) * (37 + rand() * 24), y + rand() * 25, 20 + rand() * 18, j % 6);
  }
  // Independent bridge modules, separated from the walkability data.
  sprite(c, kit, "bridge", 513, 373, "", 188, gold);
  sprite(c, kit, "bridge", 63, 404, "", 151, gold);
  boat(c, 435, 389, 1.34);
  boat(c, 717, 355, 1.12);
  for (let i = 0; i < 3; i++) {
    for (const side of [-1, 1]) {
      for (let y = 74; y < 350; y += 27) {
        const x = 375 + side * (378 + i * 33 + rand() * 17);
        tree(c, x, y, 49 + rand() * 38, Math.floor(rand() * 12));
      }
    }
  }
  for (const [x, y, w] of [
    [-18, 203, 102],
    [787, 190, 90],
    [6, 305, 110],
    [759, 297, 76],
    [18, 423, 166],
    [776, 456, 182],
  ]) {
    sprite(c, kit, x > 370 ? "south" : "north", x, y, "", w, gold);
    tree(c, x - 5, y, 55, 5);
  }
  for (let i = 0; i < 65; i++) {
    const x = rand() * 980 - 120;
    tree(c, x, 440 + rand() * 38, 38 + rand() * 26, i % 12);
  }
  r(-300, -200, 1500, 920, "#31214b25");
  poly("#110f250d", -250, -40, 120, 350, -250, 380);
}
