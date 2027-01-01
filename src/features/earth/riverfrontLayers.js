import { frame, streetPoint, streetTile } from "../../../shared/riverfront";
import surfaces from "./surfaces.json";
// Foot heights in the ID pass. Static scenery remains in the underlay to
// avoid seams at fractional camera scales. Each foreground cut can hide
// multiple players independently, using the same z units as their feet.
export const depth = {
  6: 224,
  7: 300,
  8: 284,
  9: 337,
  10: 350,
  11: 201,
  12: 201,
  13: 138,
  14: 138,
  15: 138,
  16: 342,
  17: 294,
  18: 389,
  19: 427,
  20: 612,
  21: 568,
  22: 629,
  23: 559,
  24: 702,
  25: 687,
  26: 834,
  30: 662,
  32: 941,
  33: 941,
  34: 441,
  35: 633,
  36: 749,
  37: 867,
  38: 810,
  39: 669,
  40: 697,
  41: 417,
  42: 426,
  43: 357,
  44: 441,
  45: 633,
  46: 749,
  47: 867,
  48: 810,
  49: 669,
  50: 697,
  51: 745,
  52: 572,
  53: 691,
  54: 755,
  55: 742,
  56: 488,
};
const { width, height } = frame;
async function loadImage(name) {
  const img = new Image();
  img.src = "/earth/riverfront/" + name + ".png";
  await img.decode();
  if (img.naturalWidth !== width || img.naturalHeight !== height) throw Error("Riverfront export mismatch");
  return img;
}
let cache;
export function loadRiverfront() {
  if (!cache)
    cache = Promise.all([loadImage("dusk"), loadImage("surfaces")])
      .then(([art, pass]) => {
        const scratch = document.createElement("canvas");
        scratch.width = width;
        scratch.height = height;
        const ctx = scratch.getContext("2d", { willReadFrequently: true });
        ctx.drawImage(pass, 0, 0);
        const rgba = ctx.getImageData(0, 0, width, height).data;
        const ids = new Uint8Array(width * height);
        const boxes = Array.from({ length: 256 }, () => ({ left: width, top: height, right: 0, bottom: 0 }));
        for (let i = 0; i < ids.length; i++) {
          const id = (ids[i] = rgba[4 * i]),
            box = boxes[id],
            x = i % width,
            y = Math.floor(i / width);
          box.left = Math.min(box.left, x);
          box.right = Math.max(box.right, x);
          box.top = Math.min(box.top, y);
          box.bottom = Math.max(box.bottom, y);
        }
        ctx.drawImage(art, 0, 0);
        const layers = Object.keys(depth)
          .map(Number)
          .map((id) => {
            const { left, top, right, bottom } = boxes[id];
            const pixels = ctx.getImageData(left, top, right - left + 1, bottom - top + 1);
            for (let y = 0; y < pixels.height; y++)
              for (let x = 0; x < pixels.width; x++) {
                if (ids[(top + y) * width + left + x] !== id) pixels.data[(y * pixels.width + x) * 4 + 3] = 0;
              }
            return { id, pixels, left, top };
          });
        scratch.width = scratch.height = 1;
        return { art, ids, layers };
      })
      .catch((e) => {
        cache = null;
        throw e;
      });
  return cache;
}
export function surfaceAt(kit, u, v) {
  return u >= 0 && u < width && v >= 0 && v < height ? kit.ids[Math.floor(v) * width + Math.floor(u)] : 0;
}
export function behindSurface(kit, x, y) {
  const id = surfaceAt(kit, x, y - 20);
  return depth[id] > y ? surfaces[id] : null;
}
export function streetTarget(kit, items, map, u, v) {
  const id = surfaceAt(kit, u, v);
  // An entrance remains selectable on its front steps even if a foreground
  // object (the ball over the fountain) overlaps the threshold.
  const entrance = items.find((o) => {
    const [x, y] = streetPoint(o.door.x, o.door.y);
    return o.id && Math.abs(u - x) < 24 && v <= y + 7 && v > y - 38;
  });
  if (entrance) return { item: entrance, to: entrance.door };
  const tile = streetTile(u, v);
  const item = items.find((o) => o.id && o.surfaces.includes(id));
  if (item && !(map.walkable(tile) && depth[id] < v)) return { item, to: item.door };
  return { to: tile };
}
