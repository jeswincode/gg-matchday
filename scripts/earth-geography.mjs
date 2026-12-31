// Offline terrain renderer. Height samples are displaced towards the horizon
// in scan-line order, with independently shaded strata and shoreline foam.
import { random } from "../src/features/earth/paint.js";
import { tree, boat, lamppost } from "../src/features/earth/scenery.js";

function noise(seed) {
  const rand = random(seed);
  const table = Float32Array.from({ length: 65536 }, () => rand() - 0.5);
  const sample = (x, y) => table[(x & 255) + ((y & 255) << 8)];
  function layer(x, y) {
    const a = Math.floor(x),
      b = Math.floor(y);
    let u = x - a,
      v = y - b;
    u *= u * (3 - 2 * u);
    v *= v * (3 - 2 * v);
    return (
      (sample(a, b) * (1 - u) + sample(a + 1, b) * u) * (1 - v) +
      (sample(a, b + 1) * (1 - u) + sample(a + 1, b + 1) * u) * v
    );
  }
  return (x, y) =>
    layer(x, y) +
    layer(2 * x, 2 * y) * 0.5 +
    layer(x * 4, y * 4) * 0.24 +
    layer(x * 8, y * 8) * 0.11 +
    layer(x * 16, y * 16) * 0.055;
}

export function renderAtlas(c, regional) {
  const seed = regional ? 642 : 183;
  const rand = random(seed),
    n = noise(seed);
  const w = c.canvas.width,
    h = c.canvas.height;
  const image = c.createImageData(w, h),
    pixels = image.data;
  const trees = [];
  function plot(x, y, r, g, b) {
    const i = (y * w + x) * 4;
    pixels[i] = r;
    pixels[i + 1] = g;
    pixels[i + 2] = b;
    pixels[i + 3] = 255;
  }
  const river = (x) => 0.45 + 0.13 * Math.sin(x * 7.5) + 0.035 * Math.cos(x * 30);
  const ridge = (x, y, a, b, s) => Math.max(0, 1 - Math.hypot(x - a, y - b) * s);
  function height(x, y) {
    const coarse = n(x * 4 + 31, y * 4);
    if (regional) {
      const bank = Math.abs(y - river(x) - 0.057 * n(x * 16, y * 4)) - 0.018;
      const shore = 0.83 - y * 0.19 + 0.17 * Math.sin(y * 7) + 0.27 * coarse - x;
      const inlet = Math.abs(x - 0.48 - 0.08 * Math.sin(y * 12) - 0.08 * coarse) - 0.019;
      const elevation = Math.min(
        Math.max(shore, 0.18 - Math.hypot(x - 0.57, y - 0.6)),
        Math.max(bank, x - 0.61),
        Math.max(inlet, 0.47 - y, y - 0.86),
      );
      return elevation + 0.018 * n(x * 35, y * 35);
    }
    const coves = Math.min(
      Math.abs(y - 0.3 - 0.14 * Math.sin(6 * x) - 0.23 * coarse) - 0.032,
      Math.abs(x - 0.57 - 0.13 * Math.sin(y * 8) - 0.26 * coarse) - 0.042,
      Math.abs(y - 0.7 + 0.13 * Math.sin(x * 6) - 0.22 * coarse) - 0.044,
    );
    return Math.max(Math.min(coves, 0.35 * coarse + 0.08), 0.1 - Math.hypot(x - 0.79, y - 0.55));
  }
  const light = (p, k) => [p[0] * k, p[1] * k, p[2] * k];
  const hills = new Float32Array(w);
  const step = 2;
  for (let j = 0; j < h + 120; j += step) {
    const v = j / h;
    for (let i = 0; i < w; i += step) {
      const u = i / w;
      const x = regional ? (u - 0.5) * (1.5 - 0.72 * v) + 0.5 : u;
      const y = regional ? v - 0.06 * (u - 0.5) : v;
      const e = height(x, y);
      const high = regional
        ? Math.max(
            ridge(x, y, 0.03, 0.32, 5.1),
            ridge(x, y, 0.82, 0.19, 4),
            ridge(x, y, 0.34, 0.08, 4),
            ridge(x, y, 0.89, 0.79, 7),
          )
        : Math.max(
            ...[
              [0.3, 0.19],
              [0.13, 0.55],
              [0.45, 0.45],
              [0.85, 0.19],
              [0.76, 0.76],
              [0.29, 0.8],
            ].map(([a, b]) => ridge(x, y, a, b, 8)),
          );
      const rough = n(x * 16, y * 17);
      const f = n(x * 85, y * 80);
      const mountain = Math.max(0, high + 0.34 * rough) * Math.min(1, Math.max(0, e * 19));
      const z =
        e <= 0
          ? 0
          : Math.max(
              4,
              Math.floor(
                6 + Math.min(e * 360, 13) + Math.min(e * 55, 8) + mountain ** 1.65 * 102 + rough * 13 + f * 2,
              ),
            );
      const dx = z - hills[i],
        dy = z - (i > 0 ? hills[i - 2] : z);
      hills[i] = z;
      const top = Math.floor(j - z),
        slope = Math.min(1.35, Math.max(0.52, 1 + dy * 0.048 + dx * 0.016));
      let color;
      if (e <= 0) {
        const ripple = n(x * 34, y * 260);
        const foam = e > -0.002 && rand() > 0.35;
        color = foam
          ? [161, 176, 175]
          : light(
              e > -0.009 ? [48, 90, 117] : [31, 58, 93],
              1 + rough * 0.18 + ripple * 0.56 + rand() * 0.09,
            );
      } else {
        const grass = [117 + rough * 49, 123 + rough * 40, 49 + rough * 17];
        const rock = z > 98 ? [198, 184, 181] : [103, 87, 103];
        color = light(
          mountain + f * 0.18 > 0.36 ? rock : e < 0.003 ? [167, 141, 95] : grass,
          slope * (0.96 + f * 0.18 + rand() * 0.07),
        );
      }
      for (let t = 0; t < step && i + t < w; t++) {
        const last = Math.min(j + step, h);
        for (let k = Math.max(top, 0); k < last; k++) {
          let [r, g, b] = color;
          if (k > top + step && z && mountain < 0.35) {
            const stripe = 0.7 + rand() * 0.08 + f * 0.23 + Math.cos(i * 0.5) * 0.06;
            [r, g, b] = light(mountain > 0.35 ? [89, 75, 92] : [134, 103, 82], stripe);
          }
          if (regional && v < 0.33) {
            const fog = Math.max(0, 0.65 - v * 2);
            r = r * (1 - fog) + 146 * fog;
            g = g * (1 - fog) + 119 * fog;
            b = b * (1 - fog) + 149 * fog;
          }
          plot(i + t, k, r, g, b);
        }
      }
      if (
        e > 0.016 &&
        mountain < 0.46 &&
        n(x * 10 + 17, y * 13) > 0.12 &&
        rand() < 0.035 &&
        (regional ? top > h * 0.19 : true)
      ) {
        trees.push([i, top, regional ? (0.45 + v) * (0.55 + rand() * 0.65) : 0.65 + rand() * 0.6]);
      }
    }
  }
  c.putImageData(image, 0, 0);
  if (regional) {
    const g = c.createLinearGradient(0, 0, 0, h * 0.094);
    g.addColorStop(0, "#5b4977");
    g.addColorStop(0.6, "#e59688");
    g.addColorStop(1, "#ffcc93");
    c.fillStyle = g;
    c.fillRect(0, 0, w, h * 0.094);
    for (let i = 0; i < 112; i++) {
      c.fillStyle = "#f7b7a253";
      c.fillRect(rand() * w, rand() * h * 0.09, rand() * 120, rand() * 4);
    }
    for (let j = 0; j < 3; j++)
      for (let x = 0; x < w; x += 3) {
        const y = h * (0.052 + j * 0.036 + 0.057 * n(x / 220, j + 14) + 0.012 * n(x / 43, 6 + j));
        c.fillStyle = ["#705572", "#48435b", "#2c373d"][j];
        c.fillRect(x, y, 4, h * 0.18 - y);
      }
    for (let i = 0; i < 700; i++) {
      const x = rand() * w,
        y = h * (0.157 + rand() * 0.065);
      if (x < w * 0.68) tree(c, x, y, 8 + rand() * 17, i % 2);
      else if (rand() > 0.6) {
        c.fillStyle = "#f0c8a038";
        c.fillRect(x, y - 8, 15, 1);
      }
    }
    // Terraced fields and hedgerows along the inland road.
    for (const [x, y, angle] of [
      [375, 311, -0.2],
      [255, 745, 0.26],
      [870, 300, -0.35],
    ]) {
      c.save();
      c.translate(x, y);
      c.scale(1, 0.54);
      c.rotate(angle);
      for (let row = 0; row < 15; row++) {
        c.fillStyle = row % 2 ? "#716532" : "#b49446";
        c.fillRect(-76, row * 6, 156, 6);
        for (let j = 0; j < 58; j++) {
          c.fillStyle = rand() > 0.5 ? "#deb956" : "#584b2b";
          c.fillRect(rand() * 151 - 76, row * 6, 3, rand() * 4);
        }
      }
      c.restore();
      for (let i = 0; i < 10; i++) tree(c, x - 74 + i * 16, y + 47 + i * angle * 7, 10 + rand() * 12, i % 2);
    }
    for (let j = 0; j < 3; j++) {
      c.beginPath();
      for (let t = 0; t < 1; t += 0.002) {
        const y = (0.18 + 0.84 * t) * h;
        const x = (0.54 - j * 0.18 + 0.074 * Math.sin(9 * t + j * 2) + 0.055 * Math.sin(17 * t)) * w;
        if (
          y < h * 0.19 ||
          pixels[4 * (Math.floor(x) + Math.floor(y) * w) + 2] >
            pixels[4 * (Math.floor(x) + Math.floor(y) * w) + 1]
        )
          c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      for (const [width, col] of [
        [10, "#39313b"],
        [8, "#af947a"],
        [5, "#635650"],
      ]) {
        c.strokeStyle = col;
        c.lineWidth = width;
        c.stroke();
      }
    }
  }
  for (const [x, y, s] of trees) tree(c, x, y, 31 * s, Math.floor(rand() * 4) * 4 + (rand() > 0.5 ? 1 : 0));
  if (regional) {
    const bx = w * 0.745,
      by = h * 0.776;
    c.fillStyle = "#534354";
    c.beginPath();
    c.ellipse(bx, by, 56, 21, 0, 0, Math.PI * 2);
    c.fill();
    for (let i = 0; i < 95; i++) {
      c.fillStyle = ["#594654", "#725b61", "#867172", "#a48977"][i % 4];
      c.fillRect(bx + rand() * 80 - 44, by + rand() * 21 - 16, 12, 7);
    }
    c.save();
    c.translate(bx, by - 9);
    for (let j = 0; j < 64; j++) {
      const size = 14 - j * 0.082;
      c.fillStyle = j % 30 < 16 ? "#d8bfa1" : "#703342";
      c.fillRect(-size, -j, size * 2, 1.5);
      c.fillStyle = "#130f305c";
      c.fillRect(-size, -j, 9, 1.5);
    }
    c.fillStyle = "#291b31";
    c.fillRect(-14, -68, 28, 6);
    lamppost(c, 0, 11, 2.8);
    c.restore();
    boat(c, w * 0.882, h * 0.69, 1.6, "#a457b5");
    boat(c, w * 0.94, h * 0.485, 0.86, "#9e5db1");
    for (const [x, y] of [
      [1184, 675],
      [1224, 625],
      [1327, 801],
      [1377, 787],
      [1570, 549],
      [1360, 245],
    ]) {
      for (let j = 0; j < 11; j++) {
        const u = x + rand() * 34,
          v = y + rand() * 14;
        c.fillStyle = "#b9bbbc";
        c.fillRect(u - 3, v, 15, 2);
        c.fillStyle = "#423947";
        c.fillRect(u, v - 8, 10, 8);
        c.fillStyle = "#937d78";
        c.fillRect(u, v - 10, 10, 3);
      }
    }
  } else {
    boat(c, 201, 525, 1.18, "#8746b5");
    boat(c, 541, 745, 1.27, "#8746b5");
    c.setLineDash([6, 7]);
    c.lineWidth = 2;
    c.strokeStyle = "#f2cc8b";
    c.beginPath();
    c.moveTo(236, 430);
    c.bezierCurveTo(180, 479, 259, 485, 204, 520);
    c.quadraticCurveTo(151, 566, 137, 605);
    c.stroke();
    c.beginPath();
    c.moveTo(483, 713);
    c.quadraticCurveTo(543, 734, 601, 773);
    c.stroke();
    const shade = c.createRadialGradient(w * 0.41, h * 0.31, w * 0.14, w * 0.5, h * 0.5, w * 0.5);
    shade.addColorStop(0, "#ffb46a08");
    shade.addColorStop(0.78, "#080d3021");
    shade.addColorStop(0.97, "#0c113f90");
    shade.addColorStop(1, "#6673a5c9");
    c.fillStyle = shade;
    c.fillRect(0, 0, w, h);
  }
}
