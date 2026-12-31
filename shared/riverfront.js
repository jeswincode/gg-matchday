// Foot coordinates on the locked 1672 x 941 camera. Surveyed lanes include
// the path behind HQ. A span is inclusive and never crosses a solid tile.
export const frame = { width: 1672, height: 941 };
const lanes = {
  5: [[11, 13]],
  6: [[10, 13]],
  7: [[10, 11]],
  8: [[10, 11]],
  9: [[10, 10]],
  10: [
    [10, 10],
    [47, 47],
  ],
  11: [
    [10, 10],
    [46, 48],
  ],
  12: [
    [10, 11],
    [45, 48],
  ],
  13: [
    [11, 11],
    [27, 28],
    [39, 40],
    [44, 48],
  ],
  14: [
    [11, 11],
    [23, 30],
    [38, 44],
  ],
  15: [
    [11, 12],
    [18, 32],
    [34, 38],
    [40, 41],
  ],
  16: [
    [10, 18],
    [30, 40],
  ],
  17: [
    [6, 12],
    [14, 15],
    [34, 36],
    [39, 41],
  ],
  18: [
    [8, 11],
    [34, 35],
    [37, 42],
  ],
  19: [
    [9, 11],
    [34, 36],
  ],
  20: [
    [9, 10],
    [34, 35],
  ],
  21: [
    [9, 10],
    [34, 35],
  ],
  22: [
    [9, 10],
    [34, 35],
  ],
  23: [
    [9, 11],
    [33, 35],
  ],
  24: [
    [10, 15],
    [24, 28],
    [32, 35],
    [46, 48],
    [50, 52],
  ],
  25: [
    [10, 16],
    [22, 25],
    [28, 33],
    [45, 50],
    [52, 53],
  ],
  26: [
    [6, 6],
    [10, 11],
    [16, 22],
    [29, 33],
    [44, 53],
  ],
  27: [
    [5, 8],
    [10, 11],
    [16, 19],
    [32, 33],
    [35, 36],
    [40, 46],
  ],
  28: [
    [5, 11],
    [16, 19],
    [31, 33],
    [35, 39],
    [41, 44],
  ],
  29: [
    [3, 9],
    [16, 20],
    [31, 32],
    [36, 41],
  ],
  30: [
    [4, 6],
    [16, 16],
    [18, 18],
    [20, 21],
    [30, 32],
    [35, 37],
    [40, 40],
  ],
  31: [
    [3, 4],
    [16, 17],
    [19, 19],
    [21, 30],
    [35, 36],
    [38, 39],
  ],
  32: [
    [3, 3],
    [16, 17],
    [19, 21],
    [23, 23],
    [29, 30],
    [33, 38],
  ],
  33: [
    [3, 3],
    [15, 20],
    [22, 23],
    [30, 36],
  ],
  34: [
    [14, 20],
    [30, 33],
  ],
  35: [
    [15, 19],
    [31, 32],
  ],
  36: [
    [16, 19],
    [30, 31],
  ],
  37: [
    [15, 18],
    [28, 30],
  ],
  38: [
    [11, 16],
    [18, 28],
  ],
  39: [
    [9, 13],
    [17, 20],
  ],
};
export function streetPoint(x, y) {
  const u = x <= 11 ? 54 + 36 * x : x <= 26 ? 450 + 24 * (x - 11) : 810 + 30 * (x - 26);
  // Lift the arched deck over the water without changing tile adjacency.
  const rise = Math.max(0, 1 - Math.abs(x - 49) / 4) * 16 + Math.max(0, x - 51) * 8;
  return [u, y * 20 + 100 - rise];
}
export function streetTile(u, v) {
  const x = u <= 450 ? (u - 54) / 36 : u <= 810 ? 11 + (u - 450) / 24 : 26 + (u - 810) / 30;
  return { x: Math.round(x), y: Math.round((v - streetPoint(x, 0)[1]) / 20) };
}

export function riverfrontMap(spawn, facilities) {
  const width = 55,
    height = 41,
    tiles = new Uint8Array(width * height);
  for (const [row, spans] of Object.entries(lanes))
    for (const [start, end] of spans) tiles.fill(1, row * width + start, row * width + end + 1);
  const objects = [];
  function anchor(kind, x, y, id = kind, label = facilities[kind], surfaces = [], sign) {
    objects.push({ kind, x, y: y - 1, w: 1, d: 1, id, label, surfaces, sign, door: { x, y } });
    tiles[(y - 1) * width + x] = 0;
  }
  anchor("hq", 26, 24, "hq", facilities.hq, [23], [807, 455, 157, 22, -0.034]);
  anchor("stadium", 27, 13, "stadium", facilities.stadium, [6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
  anchor("club", 6, 17, "plot:0", "Club plot", [19], [285, 330, 76, 18, -0.1]);
  anchor("club", 6, 26, "plot:1", "Club plot", [20], [239, 506, 81, 19, -0.12]);
  anchor("training", 40, 13, "training", facilities.training, [16]);
  anchor("hall", 47, 10, "hall", facilities.hall, [17]);
  anchor("board", 34, 15, "board", "Matchday Board", [18]);
  anchor("lounge", 41, 27, "lounge", facilities.lounge, [22]);
  anchor("arena", 49, 25, "arena", facilities.arena, [21]);
  anchor("fountain", 27, 31, "plaza", "Plaza", [24, 25]);
  anchor("sign", 26, 38, "streets", "Club district", [26]);
  for (const [x, y] of [
    [20, 26],
    [31, 26],
    [36, 30],
    [13, 25],
  ])
    anchor("bench", x, y, "sit", "Sit");
  const walkable = ({ x, y }) =>
    Number.isInteger(x) &&
    Number.isInteger(y) &&
    x > 0 &&
    y > 0 &&
    x < width &&
    y < height &&
    !!tiles[y * width + x];
  return {
    zone: "world",
    city: true,
    riverfront: true,
    spawn,
    width,
    height,
    field: false,
    objects,
    walkable,
  };
}
