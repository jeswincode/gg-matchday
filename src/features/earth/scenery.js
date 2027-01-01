// Orthographic voxel clusters, rendered once per species and size.
import { random } from "./paint.js";
const leaves = [
  ["#142126", "#1d3328", "#2e4527", "#455d2a", "#637a32", "#91a540", "#b5bb53"],
  ["#0f2026", "#182e2d", "#254034", "#32543b", "#4e713d", "#728a42", "#adb861"],
  ["#322239", "#50314d", "#6c3a62", "#955178", "#bb689c", "#df89b7", "#ffbdd7"],
  ["#162424", "#20382d", "#354a2a", "#556538", "#7f8c42", "#acaa4c", "#d1c168"],
];
const cache = new Map();
function treeSprite(seed) {
  if (cache.has(seed)) return cache.get(seed);
  const canvas = document.createElement("canvas");
  canvas.width = 144;
  canvas.height = 184;
  const c = canvas.getContext("2d");
  const rand = random(3292 + seed * 631),
    colors = leaves[seed % 4];
  const wide = seed % 3 !== 1;
  c.translate(72, 172);
  function box(x, y, w, h, t, front, side, top) {
    c.fillStyle = front;
    c.fillRect(x, y - h, w, h);
    c.fillStyle = side;
    c.beginPath();
    c.moveTo(x + w, y - h);
    c.lineTo(x + w + t, y - h - t * 0.7);
    c.lineTo(x + w + t, y - t * 0.7);
    c.lineTo(x + w, y);
    c.fill();
    c.fillStyle = top;
    c.beginPath();
    c.moveTo(x, y - h);
    c.lineTo(x + t, y - h - t * 0.7);
    c.lineTo(x + w + t, y - h - t * 0.7);
    c.lineTo(x + w, y - h);
    c.fill();
  }
  box(-8, 0, 12, 111, 5, "#53352c", "#291e26", "#926448");
  box(-9, 0, 3, 66, 1, "#906347", "#412927", "#ab7751");
  for (const s of [-1, 1])
    for (let i = 0; i < 7; i++) box(s * i * 4 - 4, -42 - i * 6, 8, 9, 3, "#54342a", "#331e20", "#905744");
  const clusters = [];
  for (let i = 0; i < 21; i++) {
    const a = i * 2.4,
      r = (wide ? 37 : 26) * Math.sqrt(i / 21);
    clusters.push([
      Math.cos(a) * r,
      Math.sin(a) * r,
      123 - i * (wide ? 2.35 : 2.9) + rand() * 18,
      18 + rand() * 9,
    ]);
  }
  const cubes = [];
  for (const [cx, cy, cz, r] of clusters) {
    for (let x = -r; x <= r; x += 6)
      for (let y = -r; y <= r; y += 6) {
        const z2 = r * r - x * x - y * y;
        if (z2 < 0) continue;
        const z = Math.sqrt(z2);
        for (const altitude of [0, z * 0.6, z]) {
          const X = cx + x,
            Y = cy + y,
            Z = cz + altitude + rand() * 5;
          const light = 2 + (altitude - x * 0.8) / r + (Z - 109) / 29 - X / 32 + rand() * 1.9;
          cubes.push([X, Y, Z, Math.max(1, Math.min(5, Math.floor(light)))]);
        }
      }
  }
  cubes.sort((a, b) => a[1] - b[1] + (a[2] - b[2]) * 0.4);
  for (const [x, y, z, i] of cubes)
    box(
      Math.round(x - 4),
      Math.round(y * 0.54 - z * 0.94),
      7,
      7,
      3,
      colors[i - 1],
      colors[Math.max(0, i - 2)],
      colors[i],
    );
  cache.set(seed, canvas);
  return canvas;
}
export function tree(c, x, y, h, seed) {
  c.save();
  c.translate(x, y);
  const glow = c.createRadialGradient(0, 0, 0, 0, 0, h * 0.46);
  glow.addColorStop(0, "#171325bc");
  glow.addColorStop(1, "#17132500");
  c.save();
  c.scale(1.32, 0.41);
  c.fillStyle = glow;
  c.fillRect(-h, -h, 2 * h, 2 * h);
  c.restore();
  c.drawImage(treeSprite(seed % 16), -h * 0.42, -h, h * 0.84, h * 1.07);
  c.restore();
}

export function boat(c, x, y, s, flag) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  c.rotate(-0.17);
  function hull(offset, color, length) {
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(0, offset, length, length * 0.28, 0, 0, Math.PI * 2);
    c.fill();
  }
  hull(4, "#141829", 19);
  hull(1, "#805338", 18);
  hull(-1, "#d39d67", 17);
  hull(-1, "#312137", 14);
  c.fillStyle = "#b0784d";
  for (let j = -9; j <= 10; j += 6) c.fillRect(j, -4, 2, 7);
  if (flag) {
    c.fillRect(-3, -24, 1, 22);
    c.fillStyle = flag;
    c.fillRect(-2, -22, 11, 8);
    c.fillStyle = "#c191d6";
    c.fillRect(-2, -22, 11, 1);
  }
  c.restore();
}
export function lamppost(c, x, y, scale = 1, gold = false, banner = false) {
  c.save();
  c.translate(x, y);
  c.scale(scale, scale);
  const r = (x, y, w, h, col) => {
    c.fillStyle = col;
    c.fillRect(x, y, w, h);
  };
  const glow = (y, size, col) => {
    const g = c.createRadialGradient(0, y, 0, 0, y, size);
    g.addColorStop(0, col);
    g.addColorStop(1, "#ff803200");
    r(-size, y - size, 2 * size, 2 * size, g);
  };
  c.save();
  c.scale(1, 0.45);
  glow(0, 24, "#ffb14896");
  c.restore();
  r(-3, -5, 6, 6, "#302335");
  r(-2, -6, 4, 6, "#61433c");
  r(-1, -32, 2, 26, "#221929");
  r(-1, -30, 0.6, 24, "#915947");
  for (const j of [5, 7, 24, 27, 29]) r(-2, -j, 4, 0.85, "#ce8f56");
  if (banner) {
    r(0, -26, 12, 1, "#342437");
    r(3, -25, 8, 15, gold ? "#9b6627" : "#652b82");
    r(3, -25, 1, 15, gold ? "#d49c54" : "#ae5abc");
    c.fillStyle = "#e7c2e7";
    c.beginPath();
    c.arc(7, -20, 1.7, 0, Math.PI * 2);
    c.fill();
  }
  r(-3.8, -38, 7.6, 9, "#352331");
  r(-3, -37, 6, 7, "#ffad36");
  r(-2.4, -36.6, 4.8, 5.8, "#fff5ba");
  r(0.7, -37, 0.75, 7, "#a85024");
  r(-4.4, -39, 8.8, 1.5, "#39232e");
  r(-2.6, -40.5, 5.2, 1.7, "#614137");
  r(-0.65, -42, 1.3, 2, "#252031");
  glow(-34, 16, "#ffb23a82");
  c.restore();
}
