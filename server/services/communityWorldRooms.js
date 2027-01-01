import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import { companionLook } from "../../shared/companion.js";
import { workspaceCollection } from "../config/workspaceModels.js";
import { getClubsConnection } from "../config/clubsDatabase.js";

import { citySpawn, mapFor, routeTo, isStreet, isFacility, pageOf, street } from "../../shared/earthMap.js";
export const WORLD_SESSION_TTL = 24_000;
export const WORLD_MAX_PLAYERS = 64;
export const WORLD_COLLECTION = "world_room_sessions";
const EVENT_MS = 2500;
const GESTURE_MIN_MS = 1000;
export const publicWorldZone = (zone) => isStreet(zone) || isFacility(zone);
const publicZone = "world";
const facings = new Set(["front", "back", "left", "right"]);
const gestures = new Set(["wave", "celebrate", "kick", "dribble", "sit", "stand"]);
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const objectId = /^[a-f0-9]{24}$/;
const indexes = new WeakMap();

export const validWorldSession = (value) => typeof value === "string" && uuid.test(value);
export const validClubhouseId = (value) => typeof value === "string" && objectId.test(value);
export const clubhouseZone = (id) => "club:" + id;
export function clubhouseIdFor(zone) {
  return typeof zone === "string" && /^(club|room):/.test(zone) && validClubhouseId(zone.slice(5))
    ? zone.slice(5)
    : null;
}

export function safeWorldName(value, fallback = "Baller") {
  const name = String(value || "")
    .normalize("NFKC")
    .replace(/[\p{C}]/gu, "")
    .trim()
    .replace(/\s+/g, " ");
  // The founding roster may append a database identifier to a duplicate name.
  const publicName = name.replace(/\s+·\s+[a-f0-9]{24}$/i, "");
  return publicName && !publicName.includes("@") ? [...publicName].slice(0, 44).join("") : fallback;
}

export function publicWorldPlayer(row, now = Date.now()) {
  const event =
    row.event && Number(row.event.at) + EVENT_MS > now
      ? {
          id: row.event.id,
          revision: row.event.revision,
          type: row.event.type,
          target: row.event.target ?? null,
          at: row.event.at,
        }
      : null;
  const recentWalk = row.action === "walk" && now - +new Date(row.updatedAt) < 800;
  const action = event || recentWalk || row.action === "sit" ? row.action : "stand";
  return {
    id: row._id,
    name: safeWorldName(row.name),
    look: companionLook(row.look),
    x: row.x,
    y: row.y,
    facing: facings.has(row.facing) ? row.facing : "front",
    action,
    target: event?.target ?? null,
    event,
    zone: row.zone || publicZone,
    revision: row.revision || 0,
    updatedAt: +new Date(row.updatedAt),
  };
}

function malformed(message = "Choose a valid World action.") {
  return { status: 400, message };
}

export function planWorldAction(row, body, now, targetAvailable, map) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return { error: malformed() };
  const { action, x, y, facing, target } = body;
  if (action === "move") {
    if (!map.walkable({ x, y }) || (facing != null && !facings.has(facing)))
      return { error: malformed("Choose a walkable tile.") };
    const elapsed = Math.max(0, now - +new Date(row.positionAt));
    const budget = Math.min(9, (row.credit ?? 1) + elapsed / 120);
    const path = routeTo(map, row, { x, y }, Math.floor(budget));
    if (!path) return { error: malformed("That movement is too far.") };
    const distance = path.length,
      dx = x - row.x,
      dy = y - row.y;
    const nextFacing =
      facing ||
      (Math.abs(dx) + Math.abs(dy) < 0.001
        ? row.facing
        : Math.abs(dx) >= Math.abs(dy)
          ? dx < 0
            ? "left"
            : "right"
          : dy < 0
            ? "back"
            : "front");
    return {
      patch: {
        x,
        y,
        credit: budget - distance,
        facing: nextFacing,
        action: distance > 0.001 ? "walk" : "stand",
        positionAt: new Date(now),
      },
    };
  }
  if (
    action === "sit" &&
    !map.objects.some((o) => o.kind === "bench" && row.y === o.door.y && row.x === o.door.x)
  ) {
    return { error: malformed("Walk to a seat first.") };
  }
  if (!gestures.has(action)) return { error: malformed() };
  if (
    target != null &&
    (action !== "wave" || !validWorldSession(target) || target === row._id || !targetAvailable)
  ) {
    return { error: { status: 404, message: "That player is not in this room." } };
  }
  if (action === "stand") return { patch: { action: "stand" } };
  if (now - +new Date(row.gestureAt || 0) < GESTURE_MIN_MS) {
    return { error: { status: 429, message: "Finish the current interaction first." } };
  }
  return {
    patch: {
      action,
      gestureAt: new Date(now),
      event: { id: randomUUID(), revision: row.revision + 1, type: action, target: target || null, at: now },
    },
  };
}

function collectionName(scope, name) {
  return scope ? workspaceCollection(scope, name) : name;
}

async function ensureIndexes(db, collection, name) {
  let ready = indexes.get(db);
  if (!ready) indexes.set(db, (ready = new Map()));
  if (!ready.has(name))
    ready.set(
      name,
      Promise.all([
        collection.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
        collection.createIndex({ ownerId: 1 }, { unique: true }),
        collection.createIndex({ seat: 1 }, { unique: true }),
        collection.createIndex({ zone: 1, expiresAt: 1 }),
      ]).catch((error) => {
        ready.delete(name);
        throw error;
      }),
    );
  await ready.get(name);
}

export async function openWorldRoom(scope) {
  const db = mongoose.connection.db;
  if (!db || mongoose.connection.readyState !== 1)
    throw Object.assign(new Error("World storage unavailable."), { status: 503 });
  const name = collectionName(scope, WORLD_COLLECTION);
  const collection = db.collection(name);
  await ensureIndexes(db, collection, name);
  return collection;
}

// The club roster is authoritative here, matching Clubs home. A manager or
// administrator does not acquire private access without a linked member.
export async function approvedClubhouses(scope) {
  const connection = getClubsConnection();
  if (!connection.db || connection.readyState !== 1) return null;
  const collection = connection.db.collection(collectionName(scope, "clubs"));
  const clubs = await collection
    .find(
      { status: "approved" },
      { projection: { _id: 1, name: 1, logoUrl: 1, description: 1, memberIds: 1, captainIds: 1 } },
    )
    .sort({ _id: 1 })
    .toArray();
  // Preserve legacy rosters with no contract history. Once a contract exists,
  // require a current term even during a delay in scheduled maintenance.
  const people = clubs.flatMap((c) => c.memberIds || []);
  if (!people.length) return clubs;
  const terms = await connection.db
    .collection(collectionName(scope, "clubContracts"))
    .find(
      { playerId: { $in: people } },
      { projection: { playerId: 1, clubId: 1, status: 1, startAt: 1, endAt: 1, releaseAt: 1 } },
    )
    .toArray();
  const now = Date.now();
  const known = new Set(terms.map((t) => String(t.playerId)));
  const current = new Set(
    terms
      .filter(
        (t) =>
          t.status === "active" &&
          +t.startAt <= now &&
          +t.endAt > now &&
          (!t.releaseAt || +t.releaseAt > now),
      )
      .map((t) => t.clubId + ":" + t.playerId),
  );
  for (const club of clubs)
    club.memberIds = (club.memberIds || []).filter(
      (id) => !known.has(String(id)) || current.has(club._id + ":" + id),
    );
  return clubs;
}

export function allowedClubhouse(clubs, zone, playerId) {
  if (publicWorldZone(zone)) return true;
  const id = clubhouseIdFor(zone);
  return Boolean(
    id &&
      playerId &&
      clubs?.some(
        (club) =>
          String(club._id) === id && club.memberIds?.some((member) => String(member) === String(playerId)),
      ),
  );
}

export function serializeClubhouses(clubs, playerId) {
  return (clubs || []).map((club) => ({
    id: String(club._id),
    plot: club.plot,
    name: safeWorldName(club.name, "Club"),
    logoUrl: club.logoUrl || "",
    canEnter: allowedClubhouse(clubs, clubhouseZone(String(club._id)), playerId),
  }));
}

export function activeWorldFilter(now) {
  return { expiresAt: { $gt: new Date(now) } };
}
const expiration = (now) => new Date(now + WORLD_SESSION_TTL);
export function zonePatch(zone, now, spawn = isStreet(zone) ? citySpawn : mapFor(zone).spawn) {
  return {
    zone,
    ...spawn,
    credit: 1,
    facing: "front",
    action: "stand",
    event: null,
    zoneAt: new Date(now),
    positionAt: new Date(now),
    updatedAt: new Date(now),
  };
}

export async function cityClubs(scope) {
  const clubs = await approvedClubhouses(scope);
  if (!clubs) throw Object.assign(new Error("Clubs unavailable."), { status: 503 });
  if (!clubs.length) return clubs;
  const plots = mongoose.connection.db.collection(collectionName(scope, "world_club_plots"));
  const existing = await plots.find().toArray();
  const addresses = new Map(existing.map((row) => [String(row._id), row.plot]));
  if (clubs.some((c) => !addresses.has(String(c._id)))) {
    await plots.createIndex({ plot: 1 }, { unique: true });
    for (const club of clubs) {
      if (addresses.has(String(club._id))) continue;
      // Independent API processes can race for a vacant plot or the same club.
      for (;;) {
        const last = await plots.findOne({}, { sort: { plot: -1 } });
        const plot = (last?.plot ?? -1) + 1;
        try {
          await plots.insertOne({ _id: club._id, plot });
          addresses.set(String(club._id), plot);
          break;
        } catch (error) {
          if (error.code !== 11000) throw error;
          const won = await plots.findOne({ _id: club._id });
          if (won) {
            addresses.set(String(club._id), won.plot);
            break;
          }
        }
      }
    }
  }
  return clubs.map((c) => ({ ...c, plot: addresses.get(String(c._id)) })).sort((a, b) => a.plot - b.plot);
}

export function arrival(zone, clubs, from, kingdom) {
  const map = mapFor(zone, 0, kingdom);
  const club = clubs?.find((c) => String(c._id) === clubhouseIdFor(from));
  const id = club ? "plot:" + club.plot : from;
  return map.objects.find((o) => o.id === id)?.door || map.spawn;
}

export function destination(row, body, clubs, player) {
  const from = row.zone;
  const id = clubhouseIdFor(from);
  const page = pageOf(from);
  const { action } = body;
  if (action === "exit") {
    if (from.startsWith("room:")) return clubhouseZone(id);
    if (id) return street(Math.floor(clubs.find((c) => String(c._id) === id).plot / 2));
    return "world";
  }
  if (page !== null && action === "enter" && isFacility(body.destination)) return body.destination;
  if (
    page !== null &&
    action === "street" &&
    Number.isInteger(body.page) &&
    body.page >= 0 &&
    body.page <= 99999 &&
    (!body.page || clubs.some((c) => Math.floor(c.plot / 2) === body.page))
  )
    return street(body.page);
  if (
    page !== null &&
    action === "enterClubhouse" &&
    validClubhouseId(body.clubId) &&
    allowedClubhouse(clubs, clubhouseZone(body.clubId), player)
  )
    return clubhouseZone(body.clubId);
  // Never accept a player selector for a private room. Two owners can have
  // identical internal zone labels but can never share a snapshot.
  if (
    from.startsWith("club:") &&
    action === "myRoom" &&
    Object.keys(body).length === 1 &&
    player &&
    row.playerId === player &&
    allowedClubhouse(clubs, from, player)
  )
    return "room:" + id;
  return null;
}
export function sameRoomPlayers(rows, self, clubs, now) {
  if (!self || !allowedClubhouse(clubs, self.zone, self.playerId)) return [];
  return rows
    .filter(
      (row) =>
        row.zone === self.zone &&
        (!self.zone.startsWith("room:") || row._id === self._id) &&
        +new Date(row.expiresAt) > now &&
        allowedClubhouse(clubs, row.zone, row.playerId),
    )
    .map((row) => publicWorldPlayer(row, now));
}

// One active avatar per account and community; reconnecting resumes the same
// opaque session instead of allocating duplicate players. Old sessions never
// reappear after their deadline even if Mongo's asynchronous TTL has not run.
export async function joinWorldRoom(collection, identity, now = Date.now(), kingdom) {
  const ownerId = String(identity.ownerId);
  // Free expired seats synchronously rather than waiting for Mongo TTL monitor.
  await collection.deleteMany({ expiresAt: { $lte: new Date(now) } });
  const patch = {
    name: safeWorldName(identity.name),
    look: companionLook(identity.look),
    playerId: identity.playerId ? String(identity.playerId) : null,
    expiresAt: expiration(now),
  };
  await collection.deleteOne({ ownerId, playerId: { $ne: patch.playerId } });
  const current = await collection.findOneAndUpdate(
    { ownerId, ...activeWorldFilter(now) },
    { $set: patch },
    { returnDocument: "after" },
  );
  if (current) return current;
  // Unique seat indexes turn capacity into a hard bound even when players
  // join simultaneously through different API processes.
  const occupied = new Set(
    (await collection.find(activeWorldFilter(now), { projection: { seat: 1 } }).toArray()).map(
      (item) => item.seat,
    ),
  );
  for (let seat = 0; seat < WORLD_MAX_PLAYERS; seat++) {
    if (occupied.has(seat)) continue;
    const row = {
      _id: randomUUID(),
      ownerId,
      seat,
      ...patch,
      ...zonePatch(publicZone, now, mapFor(publicZone, 0, kingdom).spawn),
      revision: 0,
      gestureAt: new Date(0),
      actionAt: new Date(0),
      createdAt: new Date(now),
    };
    try {
      await collection.insertOne(row);
      return row;
    } catch (error) {
      if (error?.code !== 11000) throw error;
      // Another tab may have won the owner slot, or another account may
      // have won this seat. Resume the existing owner's avatar or try next.
      const winner = await collection.findOneAndUpdate(
        { ownerId, ...activeWorldFilter(now) },
        { $set: patch },
        { returnDocument: "after" },
      );
      if (winner) return winner;
    }
  }
  return null;
}

export function ownedWorldSession(collection, id, ownerId, now = Date.now()) {
  if (!validWorldSession(id)) return Promise.resolve(null);
  return collection.findOne({ _id: id, ownerId: String(ownerId), ...activeWorldFilter(now) });
}
export async function updateWorldSession(collection, row, patch, now) {
  // Revision CAS prevents parallel requests/tabs from bypassing rate limits or
  // resurrecting a player after a zone change or leave.
  return collection.findOneAndUpdate(
    {
      _id: row._id,
      ownerId: row.ownerId,
      revision: row.revision,
      ...activeWorldFilter(now),
    },
    {
      $set: { ...patch, actionAt: new Date(now), updatedAt: new Date(now), expiresAt: expiration(now) },
      $inc: { revision: 1 },
    },
    { returnDocument: "after" },
  );
}
export async function refreshWorldSession(collection, row, now) {
  return collection.updateOne(
    { _id: row._id, ownerId: row.ownerId, ...activeWorldFilter(now) },
    { $max: { expiresAt: expiration(now) } },
  );
}
export function listWorldSessions(collection, now) {
  return collection.find(activeWorldFilter(now)).sort({ createdAt: 1 }).limit(WORLD_MAX_PLAYERS).toArray();
}
export async function removeWorldSession(collection, sessionId, ownerId) {
  if (validWorldSession(sessionId)) await collection.deleteOne({ _id: sessionId, ownerId: String(ownerId) });
}
