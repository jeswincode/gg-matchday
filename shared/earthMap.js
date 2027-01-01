import { riverfrontMap } from "./riverfront.js";
import { generatedKingdomMap } from "./generatedKingdom.js";
import { interiorMap } from "./earthInterior.js";
// Integer foot positions. Each solid is anchored at the centre of its front row.
// Drawing offsets and zoom never enter the navigation or authorization model.
export const citySpawn = { x: 26, y: 31 };
export const facilities = {
  hq: "Headquarters",
  stadium: "Stadium",
  training: "Training Ground",
  hall: "Hall of Fame",
  lounge: "Players’ Lounge",
  arena: "Game Arena",
};
export const point = (x, y) => ({ x, y });
export const plotsPerStreet = 2;
export const street = (page) => (page ? "district:" + page : "world");
export const pageOf = (zone) =>
  zone === "world" ? 0 : /^district:[1-9]\d{0,4}$/.test(zone) ? Number(zone.slice(9)) : null;
export const isStreet = (zone) => pageOf(zone) !== null;
export const isFacility = (zone) => typeof zone === "string" && Object.hasOwn(facilities, zone);
export const river = (x, y) => y >= 35 || (x >= 40 && y >= 32) || (x >= 48 && y >= 30);
export const bridge = (x, y) => (x >= 42 && x <= 46 && y >= 32) || (x >= 9 && x <= 13 && y >= 35);

export function mapFor(zone, rooms = 0, kingdom = null) {
  if (kingdom && !kingdom.founding && isStreet(zone)) return generatedKingdomMap(zone, kingdom, facilities, pageOf(zone));
  if (zone === "world") return riverfrontMap(citySpawn, facilities);
  if (kingdom && !isStreet(zone)) { const interior = interiorMap(zone, rooms, kingdom.founding ? "river" : kingdom.terrain); if (interior) return interior; }
  const city = isStreet(zone);
  const field = zone === "stadium" || zone === "training";
  const width = city ? 55 : field ? 35 : 27;
  const height = city ? 41 : field ? 23 : 19;
  const spawn = city ? citySpawn : point((width - 1) / 2, height - 3);
  const objects = [];
  const tiles = new Uint8Array(width * height);
  for (let y = 1; y < height - 1; y++)
    for (let x = 1; x < width - 1; x++) {
      tiles[y * width + x] = !city || !river(x, y) || bridge(x, y);
    }
  function add(kind, x, y, w = 1, d = 1, label = "", id = "") {
    const door = point(x, y + 1);
    objects.push({ kind, x, y, w, d, label, id, door });
    for (let j = y - d + 1; j <= y; j++)
      for (let i = x - (w - 1) / 2; i <= x + (w - 1) / 2; i++) tiles[j * width + i] = 0;
  }
  const bench = (x, y) => add("bench", x, y, 3, 1, "Sit", "sit");
  const plant = (x, y) => add("plant", x, y);
  if (city) {
    const page = pageOf(zone);
    add("club", 7, 13, 9, 6, "Club plot", "plot:" + page * 2);
    add("club", 7, 25, 9, 6, "Club plot", "plot:" + (page * 2 + 1));
    add("sign", 5, 31, 3, 1, "Club district", "streets");
    {
      add("sign", 26, 17, 5, 1, "Riverfront", "world");
      for (const x of [19, 33, 43, 49]) for (const y of [8, 13, 21]) add("tree", x, y);
    }
    add("fountain", 26, 29, 5, 4, "Plaza", "plaza");
    for (const [x, y] of [
      [17, 29],
      [34, 29],
      [15, 16],
      [50, 27],
    ])
      bench(x, y);
    for (const [x, y] of [
      [2, 7],
      [13, 8],
      [14, 11],
      [2, 18],
      [11, 17],
      [15, 22],
      [13, 26],
      [3, 29],
      [19, 24],
      [33, 23],
      [44, 16],
      [46, 14],
      [52, 16],
      [37, 17],
      [20, 32],
      [30, 32],
      [8, 32],
      [1, 27],
      [21, 26],
      [39, 30],
    ])
      add("tree", x, y);
    for (const [x, y] of [
      [12, 14],
      [14, 24],
      [18, 13],
      [29, 13],
      [36, 12],
      [43, 12],
      [46, 25],
      [52, 25],
      [18, 23],
      [32, 23],
      [35, 26],
      [43, 26],
      [9, 34],
      [13, 34],
      [42, 31],
      [46, 31],
      [23, 33],
      [29, 33],
      [2, 32],
      [38, 32],
    ])
      add("lamp", x, y);
    for (const x of [6, 16, 33, 37]) add("flowers", x, 34, 3);
    for (const x of [1, 14, 40, 52]) add("tree", x, 3);
  } else {
    add("exit", spawn.x, height - 1, 5, 1, "Exit", "exit");
    objects.at(-1).door = spawn;
    if (field) {
      if (zone === "stadium") {
        for (const y of [3, 5]) for (const x of [6, 17, 28]) bench(x, y);
        add("board", 30, 16, 5, 2, "Matchday Board", "board");
      } else {
        add("board", 30, 16, 5, 2, "Ball control", "practice");
        for (const x of [10, 15, 20, 25]) add("cone", x, x % 2 ? 9 : 13);
      }
      for (const x of [2, 32]) for (const y of [2, 19]) add("light", x, y);
    } else {
      plant(2, 3);
      plant(24, 3);
      plant(2, 16);
      plant(24, 16);
      if (zone === "hq") {
        add("reception", 13, 7, 9, 3, "Reception", "reception");
        add("board", 5, 4, 5, 2, "Notices", "news");
        add("tactics", 21, 4, 5, 2, "Fixtures", "board");
        add("table", 6, 12, 5, 3);
        bench(20, 12);
      } else if (zone === "hall") {
        for (const [x, y, id, label] of [
          [6, 6, "annual", "Annual honours"],
          [20, 6, "monthly", "Monthly honours"],
          [6, 12, "records", "Career records"],
          [20, 12, "motm", "Match awards"],
          [13, 3, "archive", "Hall of Fame"],
        ])
          add("case", x, y, 3, 2, label, id);
      } else if (zone === "arena") {
        add("machine", 7, 6, 5, 3, "Flick Football", "flick");
        add("machine", 19, 6, 5, 3, "Inferno", "inferno");
        add("board", 13, 3, 5, 2, "Arcade rules", "games");
        bench(6, 13);
        bench(20, 13);
      } else if (zone === "lounge") {
        add("cafe", 13, 5, 11, 3, "Meet up", "social");
        for (const x of [6, 20]) {
          bench(x, 9);
          add("table", x, 13, 5, 2);
        }
      } else if (zone.startsWith("club:")) {
        for (let i = 0; i < rooms; i++)
          add("door", 13 + (i - (rooms - 1) / 2) * 4, 3, 3, 2, "Private", "room:" + i);
        add("lockers", 5, 9, 5, 2, "Kit lockers", "roster");
        add("tactics", 13, 9, 5, 2, "Squad board", "roster");
        add("case", 21, 9, 5, 2, "Trophies", "trophies");
        bench(5, 14);
        add("table", 19, 14, 5, 2);
      } else {
        add("bed", 6, 8, 5, 6);
        add("desk", 13, 5, 5, 2, "My honours", "personal");
        add("lockers", 20, 5, 5, 2, "My kit", "kit");
        add("case", 20, 12, 3, 2, "My shelf", "personal");
        bench(6, 14);
      }
    }
  }
  const walkable = ({ x, y }) =>
    Number.isInteger(x) &&
    Number.isInteger(y) &&
    x >= 0 &&
    x < width &&
    y >= 0 &&
    y < height &&
    !!tiles[y * width + x];
  return { zone, width, height, spawn, objects, walkable, city, field };
}

// Breadth first search on a small four-connected grid. No diagonal corner cuts.
export function routeTo(map, start, end, limit = Infinity) {
  if (!map.walkable(start) || !map.walkable(end)) return null;
  const w = map.width,
    key = (p) => p.y * w + p.x;
  const prev = new Int32Array(w * map.height).fill(-1);
  const q = [key(start)];
  prev[q[0]] = q[0];
  for (let i = 0; i < q.length; i++) {
    const n = q[i];
    if (n === key(end)) {
      const path = [];
      for (let at = n; at !== q[0]; at = prev[at]) {
        if (path.length >= limit) return null;
        path.push(point(at % w, Math.floor(at / w)));
      }
      return path.reverse();
    }
    for (const next of [n - 1, n + 1, n - w, n + w]) {
      if (prev[next] !== -1 || !map.walkable(point(next % w, Math.floor(next / w)))) continue;
      prev[next] = n;
      q.push(next);
    }
  }
  return null;
}

export function territory(id) {
  // The address is the complete stable ID. Marker clusters share a picker.
  const n = parseInt(id.slice(0, 8), 16) >>> 0;
  return { id, region: n % 6, x: 18 + ((n >>> 4) % 65), y: 22 + ((n >>> 12) % 52) };
}
