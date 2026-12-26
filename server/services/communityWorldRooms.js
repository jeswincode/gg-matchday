import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import { companionLook } from "../../shared/companion.js";
import { workspaceCollection } from "../config/workspaceModels.js";
import { getClubsConnection } from "../config/clubsDatabase.js";

// An ephemeral, scoped room registry. Positions are normalized to the map;
// actual client navigation/obstacle paths remain strictly presentational.
export const WORLD_SPAWN = Object.freeze({ x: .498, y: .695 });
export const CLUBHOUSE_SPAWN = Object.freeze({ x: .5, y: .8 });
export const WORLD_SESSION_TTL = 40_000;
export const WORLD_MAX_PLAYERS = 64;
export const WORLD_MOVE_MIN_MS = 120;
export const WORLD_MOVE_SPEED = .85;
export const WORLD_MOVE_MAX = .45;
export const WORLD_COLLECTION = "world_room_sessions";
const EVENT_MS = 3_500;
const GESTURE_MIN_MS = 1_200;
export const CLUBS_PER_DISTRICT = 4;
export function districtPageFor(zone) {
  if (zone === "district") return 0;
  const match = typeof zone === "string" ? /^district:([1-9][0-9]{0,3})$/.exec(zone) : null;
  return match ? Number(match[1]) : null;
}
export const districtZone = page => page === 0 ? "district" : "district:" + page;
export const publicWorldZone = zone => zone === "world" || districtPageFor(zone) != null;
export const maxDistrictPage = clubs => Math.max(0, Math.ceil((clubs?.length || 0) / CLUBS_PER_DISTRICT) - 1);
export function districtReturnZone(row, clubs) {
  const previous = districtPageFor(row.lastDistrict);
  return districtZone(previous != null && previous <= maxDistrictPage(clubs) ? previous : 0);
}
const publicZone = "world";
const facings = new Set(["front", "back", "left", "right"]);
const gestures = new Set(["wave", "celebrate", "kick", "sit", "stand"]);
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const objectId = /^[a-f0-9]{24}$/;
const indexes = new WeakMap();

export const validWorldSession = value => typeof value === "string" && uuid.test(value);
export const validClubhouseId = value => typeof value === "string" && objectId.test(value);
export const clubhouseZone = id => "club:" + id;
export function clubhouseIdFor(zone) {
  return typeof zone === "string" && zone.startsWith("club:") && validClubhouseId(zone.slice(5))
    ? zone.slice(5) : null;
}

export function safeWorldName(value, fallback = "Baller") {
  const name = String(value || "").normalize("NFKC").replace(/[\p{C}]/gu, "").trim().replace(/\s+/g, " ");
  // The founding roster may append a database identifier to a duplicate name.
  const publicName = name.replace(/\s+·\s+[a-f0-9]{24}$/i, "");
  return publicName && !publicName.includes("@") ? [...publicName].slice(0, 44).join("") : fallback;
}

export function publicWorldPlayer(row, now = Date.now()) {
  const event = row.event && Number(row.event.at) + EVENT_MS > now
    ? { id: row.event.id, revision: row.event.revision, type: row.event.type,
      target: row.event.target ?? null, at: row.event.at }
    : null;
  const recentWalk = row.action === "walk" && now - +new Date(row.updatedAt) < 800;
  const action = event || recentWalk || row.action === "sit" ? row.action : "stand";
  return {
    id: row._id, name: safeWorldName(row.name), look: companionLook(row.look),
    x: row.x, y: row.y, facing: facings.has(row.facing) ? row.facing : "front",
    action, target: event?.target ?? null, event, zone: row.zone || publicZone,
    revision: row.revision || 0, updatedAt: +new Date(row.updatedAt),
  };
}

function malformed(message = "Choose a valid World action.") {
  return { status: 400, message };
}

export function planWorldAction(row, body, now, targetAvailable = false) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return { error: malformed() };
  const { action, x, y, facing, target } = body;
  if (action === "move") {
    if (![x, y].every(value => typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1) ||
        (facing != null && !facings.has(facing))) return { error: malformed("Choose a valid map position.") };
    const elapsed = Math.max(0, now - +new Date(row.positionAt));
    if (elapsed < WORLD_MOVE_MIN_MS) return { error: { status: 429, message: "Wait before moving again." } };
    const dx = x - row.x, dy = y - row.y;
    const distance = Math.hypot(dx, dy);
    if (distance > Math.min(WORLD_MOVE_MAX, WORLD_MOVE_SPEED * elapsed / 1_000 + .025)) {
      return { error: malformed("That movement is too far. Walk along the map instead.") };
    }
    const nextFacing = facing || (Math.abs(dx) + Math.abs(dy) < .001 ? row.facing :
      Math.abs(dx) >= Math.abs(dy) ? dx < 0 ? "left" : "right" : dy < 0 ? "back" : "front");
    return { patch: { x, y, facing: nextFacing, action: distance > .001 ? "walk" : "stand", positionAt: new Date(now) } };
  }
  if (!gestures.has(action)) return { error: malformed() };
  if (target != null && (action !== "wave" || !validWorldSession(target) || target === row._id || !targetAvailable)) {
    return { error: { status: 404, message: "That player is not in this room." } };
  }
  if (action === "stand") return { patch: { action: "stand" } };
  if (now - +new Date(row.gestureAt || 0) < GESTURE_MIN_MS) {
    return { error: { status: 429, message: "Finish the current interaction first." } };
  }
  return { patch: {
    action, gestureAt: new Date(now),
    event: { id: randomUUID(), revision: row.revision + 1, type: action, target: target || null, at: now },
  } };
}

function collectionName(scope, name) {
  return scope ? workspaceCollection(scope, name) : name;
}

async function ensureIndexes(db, collection, name) {
  let ready = indexes.get(db);
  if (!ready) indexes.set(db, ready = new Map());
  if (!ready.has(name)) ready.set(name, Promise.all([
    collection.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    collection.createIndex({ ownerId: 1 }, { unique: true }),
    collection.createIndex({ seat: 1 }, { unique: true }),
    collection.createIndex({ zone: 1, expiresAt: 1 }),
  ]).catch(error => { ready.delete(name); throw error; }));
  await ready.get(name);
}

export async function openWorldRoom(scope) {
  const db = mongoose.connection.db;
  if (!db || mongoose.connection.readyState !== 1) throw Object.assign(new Error("World storage unavailable."), { status: 503 });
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
  return collection.find({ status: "approved" }, { projection: { _id: 1, name: 1, logoUrl: 1, memberIds: 1 } })
    .sort({ name: 1, _id: 1 }).toArray();
}

export function allowedClubhouse(clubs, zone, playerId) {
  if (publicWorldZone(zone)) return true;
  const id = clubhouseIdFor(zone);
  return Boolean(id && playerId && clubs?.some(club => String(club._id) === id &&
    club.memberIds?.some(member => String(member) === String(playerId))));
}

export function serializeClubhouses(clubs, playerId) {
  return (clubs || []).map(club => ({
    id: String(club._id), name: safeWorldName(club.name, "Club"), logoUrl: club.logoUrl || "",
    canEnter: allowedClubhouse(clubs, clubhouseZone(String(club._id)), playerId),
  }));
}

export function activeWorldFilter(now) { return { expiresAt: { $gt: new Date(now) } }; }
const expiration = now => new Date(now + WORLD_SESSION_TTL);
export function zonePatch(zone, now) {
  return {
    zone, ...(publicWorldZone(zone) ? WORLD_SPAWN : CLUBHOUSE_SPAWN), facing: "front",
    ...(districtPageFor(zone) != null ? { lastDistrict: zone } : {}),
    action: "stand", event: null, zoneAt: new Date(now), positionAt: new Date(now), updatedAt: new Date(now),
  };
}
export function sameRoomPlayers(rows, self, clubs, now) {
  if (!self || !allowedClubhouse(clubs, self.zone, self.playerId)) return [];
  return rows.filter(row => row.zone === self.zone && +new Date(row.expiresAt) > now &&
    allowedClubhouse(clubs, row.zone, row.playerId)).map(row => publicWorldPlayer(row, now));
}

// One active avatar per account and community; reconnecting resumes the same
// opaque session instead of allocating duplicate players. Old sessions never
// reappear after their deadline even if Mongo's asynchronous TTL has not run.
export async function joinWorldRoom(collection, identity, now = Date.now()) {
  const ownerId = String(identity.ownerId);
  // Free expired seats synchronously rather than waiting for Mongo TTL monitor.
  await collection.deleteMany({ expiresAt: { $lte: new Date(now) } });
  const patch = {
    name: safeWorldName(identity.name), look: companionLook(identity.look),
    playerId: identity.playerId ? String(identity.playerId) : null, expiresAt: expiration(now),
  };
  const current = await collection.findOneAndUpdate(
    { ownerId, ...activeWorldFilter(now) },
    { $set: patch }, { returnDocument: "after" },
  );
  if (current) return current;
  // Unique seat indexes turn capacity into a hard bound even when players
  // join simultaneously through different API processes.
  const occupied = new Set((await collection.find(activeWorldFilter(now), { projection: { seat: 1 } }).toArray()).map(item => item.seat));
  for (let seat = 0; seat < WORLD_MAX_PLAYERS; seat++) {
    if (occupied.has(seat)) continue;
    const row = {
      _id: randomUUID(), ownerId, seat, ...patch, ...zonePatch(publicZone, now),
      revision: 0, gestureAt: new Date(0), actionAt: new Date(0), createdAt: new Date(now),
    };
    try { await collection.insertOne(row); return row; }
    catch (error) {
      if (error?.code !== 11000) throw error;
      // Another tab may have won the owner slot, or another account may
      // have won this seat. Resume the existing owner's avatar or try next.
      const winner = await collection.findOneAndUpdate({ ownerId, ...activeWorldFilter(now) },
        { $set: patch }, { returnDocument: "after" });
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
  return collection.findOneAndUpdate({
    _id: row._id, ownerId: row.ownerId, revision: row.revision, ...activeWorldFilter(now),
  }, {
    $set: { ...patch, actionAt: new Date(now), updatedAt: new Date(now), expiresAt: expiration(now) },
    $inc: { revision: 1 },
  }, { returnDocument: "after" });
}
export async function refreshWorldSession(collection, row, now) {
  return collection.updateOne({ _id: row._id, ownerId: row.ownerId, ...activeWorldFilter(now) },
    { $max: { expiresAt: expiration(now) } });
}
export function listWorldSessions(collection, now) {
  return collection.find(activeWorldFilter(now)).sort({ createdAt: 1 }).limit(WORLD_MAX_PLAYERS).toArray();
}
export async function removeWorldSession(collection, sessionId, ownerId) {
  if (validWorldSession(sessionId)) await collection.deleteOne({ _id: sessionId, ownerId: String(ownerId) });
}
