// Anchor coordinates are measured in source pixels, at the front threshold.
// The same source sheet supplies both the miniature settlement and street scale.
const sheets = ["landmarks", "quayside"];
export const parts = {
  stadium: [0, 0, 0, 768, 493, 449, 463, 274],
  hq: [0, 768, 0, 768, 494, 1177, 445, 221, [1177, 226, 181, -0.04]],
  hall: [0, 0, 510, 760, 504, 400, 957, 151, [405, 663, 198, -0.022]],
  lounge: [0, 774, 516, 762, 495, 1191, 948, 158, [1234, 756, 248, -0.08]],
  north: [1, 0, 0, 510, 498, 294, 454, 122, [298, 221, 126, -0.15]],
  south: [1, 517, 0, 504, 498, 846, 460, 126, [853, 226, 120, -0.16]],
  arena: [1, 1030, 0, 506, 500, 1230, 451, 106, [1237, 251, 157, 0.11]],
  fountain: [1, 0, 525, 510, 490, 259, 942, 100],
  training: [1, 516, 524, 504, 493, 786, 946, 119],
  bridge: [1, 1031, 520, 505, 495, 1109, 850, 168],
};
const loading = new Map();
function load(name) {
  if (!loading.has(name)) {
    const img = new Image();
    img.src = "/earth/" + name + ".webp";
    loading.set(
      name,
      img
        .decode()
        .then(() => img)
        .catch(() => {
          loading.delete(name);
          return null;
        }),
    );
  }
  return loading.get(name);
}
// Restrict the palette shift to saturated violet cloth, banners and trim.
// Neutral slate, shadow colours, amber lights and alpha remain intact.
function goldTrim(source) {
  const canvas = document.createElement("canvas");
  canvas.width = source.width;
  canvas.height = source.height;
  const c = canvas.getContext("2d");
  c.drawImage(source, 0, 0);
  const frame = c.getImageData(0, 0, canvas.width, canvas.height);
  const pixels = frame.data;
  for (let i = 0; i < pixels.length; i += 4) {
    const r = pixels[i],
      g = pixels[i + 1],
      b = pixels[i + 2];
    if (r < g + 11 || b < g + 27 || b < r * 0.81) continue;
    const weight = Math.min(1, (b - g - 27) / 32, (r - g - 11) / 27);
    pixels[i] = r + weight * (b * 1.24 - r);
    pixels[i + 1] = g + weight * (b - g) * 0.72;
    pixels[i + 2] = b - weight * (b - g) * 0.96;
  }
  c.putImageData(frame, 0, 0);
  return canvas;
}
export async function loadKit(gold) {
  const kit = await Promise.all(sheets.map(load));
  if (!gold) return kit;
  return kit.map((image, i) => {
    if (!image) return null;
    const key = sheets[i] + "-gold";
    if (!loading.has(key)) loading.set(key, goldTrim(image));
    return loading.get(key);
  });
}
export function sprite(c, kit, kind, x, y, label = "", width = parts[kind][7], gold = false) {
  const [sheet, u, v, w, h, a, b, , sign] = parts[kind];
  if (!kit[sheet]) return false;
  c.save();
  c.translate(x, y);
  c.scale(width / w, width / w);
  c.imageSmoothingEnabled = true;
  c.imageSmoothingQuality = "high";
  c.drawImage(kit[sheet], u, v, w, h, u - a, v - b, w, h);
  if (sign && label) {
    const [cx, cy, length, angle] = sign;
    c.translate(cx - a, cy - b);
    c.rotate(angle);
    c.fillStyle = gold ? "#ffd789" : "#fff4d8";
    c.shadowColor = "#241129";
    c.shadowBlur = 1;
    c.textBaseline = "middle";
    c.textAlign = "center";
    c.font =
      "800 " +
      (kind === "lounge" ? 31 : kind === "hall" ? 33 : kind === "hq" ? 29 : 32) +
      'px "Ballers Display",sans-serif';
    const letters = Array.from(label.toUpperCase());
    const limit = kind === "north" || kind === "south" ? 11 : 24;
    c.fillText(
      letters.length > limit ? letters.slice(0, limit - 1).join("") + "…" : letters.join(""),
      0,
      0,
      length,
    );
  }
  c.restore();
  return true;
}

export function selectSprite(o) {
  if (o.kind === "club") return o.club ? (o.club.plot % 2 ? "south" : "north") : null;
  return Object.hasOwn(parts, o.kind) ? o.kind : null;
}
