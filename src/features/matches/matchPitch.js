import { formations, lineupPositions } from "../../lib/formations.js";
import { formationsForSize } from "../clubs/clubPitch.js";

const idOf = player => String(player?._id ?? player ?? "");
const bands = [["GK"], ["LB", "CB", "RB"], ["CDM", "CM", "LM", "RM", "CAM"], ["LW", "ST", "RW"]];
const band = role => bands.findIndex(roles => roles.includes(role));
const flank = role => role.startsWith("L") ? -1 : role.startsWith("R") ? 1 : 0;

// Ballers stores the primary position separately from alternate positions.
// Normalize them independently, as the squad helper otherwise prefers the array.
function positions(profile) {
  const primary = lineupPositions({ position: profile.position });
  const alternates = lineupPositions({ preferredPositions: profile.preferredPositions });
  return [...new Set([...primary, ...alternates])];
}

// Keep the recorded side authoritative. A roster position only helps arrange
// the illustration and never changes the team, the match stats or eligibility.
export function matchPlayers(match, roster = []) {
  const profiles = new Map(roster.map(p => [idOf(p), p]));
  const players = new Map();
  for (const entry of match.participants) {
    const id = idOf(entry.player);
    if (!id || players.has(id)) continue;
    const profile = profiles.get(id);
    players.set(id, {
      ...entry, id, name: entry.player.name || profile?.name || "Unknown player",
      image: entry.player.profileImage || profile?.profileImage,
      positions: positions(profile ?? entry.player),
      goals: 0, minutes: [], assists: 0, ownGoals: entry.ownGoals || 0,
    });
  }
  for (const event of match.events) {
    const player = players.get(idOf(event.player));
    if (!player) continue;
    if (event.type === "goal") {
      player.goals++;
      if (Number.isFinite(event.minute)) player.minutes.push(event.minute);
    }
    if (event.type === "assist") player.assists++;
  }
  for (const player of players.values()) player.minutes.sort((a, b) => a - b);
  return [...players.values()];
}

// The match record has no saved formation. Reuse the squad's XI geometry
// and the club shape catalogue. Counts below exclude a recognized keeper.
const smallShapes = {
  0: [""], 1: ["1"], 2: ["1-1", "2"], 3: ["2-1", "1-2", "1-1-1"],
  7: ["2-3-2", "3-2-2", "3-3-1", "2-2-3"],
  8: ["3-3-2", "2-3-3", "3-2-3", "4-3-1"],
  9: ["3-3-3", "3-4-2", "4-3-2", "4-4-1"],
  11: ["4-4-3", "3-4-4"],
};

function lineRoles(size, i, rows) {
  if (rows.length === 1) return size === 1 ? ["CM"] : ["CM", "CM"];
  const back = [["CB"], ["CB", "CB"], ["LB", "CB", "RB"], ["LB", "CB", "CB", "RB"]];
  const front = [["ST"], ["ST", "ST"], ["LW", "ST", "RW"], ["LW", "ST", "ST", "RW"]];
  const middle = [["CM"], ["CM", "CM"], ["LM", "CM", "RM"], ["LM", "CM", "CM", "RM"]];
  return (i === 0 ? back : i === rows.length - 1 ? front : middle)[size - 1];
}

function candidates(size, keeper) {
  const count = size - Number(keeper);
  if (count === 10) return Object.entries(formations).map(([name, slots]) => {
    const rows = [];
    for (const slot of slots) {
      if (rows[0]?.[0].y !== slot.y) rows.unshift([]);
      rows[0].push(slot);
    }
    if (!keeper) rows.shift();
    return { name, lines: rows.map(row => row.map(slot => slot.position)) };
  });
  const shapes = smallShapes[count] ?? formationsForSize(count);
  return shapes.map(name => {
    const rows = name ? name.split("-").map(Number).map(lineRoles) : [];
    return { name, lines: keeper ? [["GK"], ...rows] : rows };
  });
}

function fit(positions, slot) {
  if (slot === "GK") return positions[0] === "GK" ? 2000 : positions.includes("GK") ? 1000 : -1000;
  if (!positions.length) return 0;
  // A natural alternate anywhere on the same line is a better use of the
  // team than forcing someone forward merely to keep one exact midfield fit.
  let best = -100;
  for (const [i, role] of positions.entries()) {
    if (role === "GK") continue;
    if (role === slot) best = Math.max(best, i === 0 ? 100 : 80);
    else if (band(role) === band(slot)) best = Math.max(best, (i === 0 ? 65 : 50) - 12 * Math.abs(flank(role) - flank(slot)));
    else if (Math.abs(band(role) - band(slot)) === 1) best = Math.max(best, flank(role) === flank(slot) ? -42 : -56);
  }
  return best;
}

// Unlike selecting a squad, all participants must appear even without a
// preferred slot. Each mask represents players assigned to the first k slots.
// The best complete assignment lets a flexible player cover a secondary role.
function assign(players, shape) {
  const slots = shape.lines.flat();
  const weights = slots.map(slot => players.map(p => fit(p.positions, slot)));
  const end = (1 << players.length) - 1;
  const score = new Int32Array(end + 1).fill(-100000);
  const last = new Uint8Array(end + 1);
  const depth = new Uint8Array(end + 1);
  score[0] = 0;
  for (let mask = 0; mask < end; mask++) {
    for (let p = 0; p < players.length; p++) {
      const next = mask | (1 << p);
      if (next === mask) continue;
      const value = score[mask] + weights[depth[mask]][p];
      if (value <= score[next]) continue;
      score[next] = value;
      last[next] = p;
      depth[next] = depth[mask] + 1;
    }
  }
  const order = [];
  for (let mask = end; mask; mask ^= 1 << last[mask]) order.unshift(players[last[mask]]);
  return { name: shape.name, score: score[end], rows: shape.lines.map(line => order.splice(0, line.length)) };
}

export function matchFormation(team) {
  if (!team.length) return { name: "", rows: [] };
  const players = [...team].sort((a, b) => a.id.localeCompare(b.id));
  // Historical games may contain more than eleven names without substitution
  // times. Keep all of them and avoid implying a starting XI or bench.
  if (players.length > 11) {
    players.sort((a, b) => band(a.positions[0] || "CM") - band(b.positions[0] || "CM")
      || flank(a.positions[0] || "CM") - flank(b.positions[0] || "CM"));
    const rows = [];
    while (players.length) rows.push(players.splice(0, 4));
    return { name: "", rows };
  }
  const keeper = players.some(p => p.positions.includes("GK"));
  return candidates(players.length, keeper).map(shape => assign(players, shape))
    .reduce((best, next) => next.score > best.score ? next : best);
}

export function creditedScorers(players, side) {
  return players.flatMap(player => {
    const own = player.team !== side;
    const count = own ? player.ownGoals : player.goals;
    return count ? [{ player, count, own }] : [];
  }).sort((a, b) => Number(a.own) - Number(b.own) || b.count - a.count);
}
