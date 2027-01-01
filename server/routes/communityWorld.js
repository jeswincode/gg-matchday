import express from "express";
import { requireAuth } from "../middleware/auth.js";
import { communitiesEnabled, communityStore, canEnterFounding } from "../services/communityPlatform.js";
import { AccessError, RequestConflict } from "../../packages/data/community-store.ts";
import { InputError } from "../../packages/contracts/identity.ts";
import { foundingCommunityId } from "../../shared/foundingCommunity.js";
import Player from "../models/Player.js";
import User from "../models/User.js";
import { outsideWorkspace } from "../config/workspaceModels.js";
import { communityPlayerId } from "../services/workspaceRecords.js";
import { workspaceId } from "../config/workspaceModels.js";
import { memberRosterIds } from "../services/workspaceAccounts.js";
import { mapFor, isStreet } from "../../shared/earthMap.js";
import { communityWorldReleaseStatus } from "../../shared/communityWorldRelease.js";
import {
  openWorldRoom,
  joinWorldRoom,
  ownedWorldSession,
  updateWorldSession,
  refreshWorldSession,
  removeWorldSession,
  listWorldSessions,
  publicWorldPlayer,
  sameRoomPlayers,
  planWorldAction,
  approvedClubhouses,
  allowedClubhouse,
  serializeClubhouses,
  zonePatch,
  clubhouseIdFor,
  validWorldSession,
  publicWorldZone,
  cityClubs,
  arrival,
  destination,
  activeWorldFilter,
} from "../services/communityWorldRooms.js";

const router = express.Router();
const snapshotInterval = 450;
const authorizationInterval = 5_000;
const renewalInterval = 12_000;
const maxStreamAge = 45 * 60_000;
const hubs = new Map();

function released(req) {
  const reviewers = (process.env.BALLERS_EARTH_REVIEWERS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return (
    communitiesEnabled() &&
    !!req.firebaseUser.uid &&
    (reviewers.includes(req.firebaseUser.uid) ||
      (process.env.BALLERS_EARTH === "live" && communityWorldReleaseStatus().revealed))
  );
}

router.use(requireAuth, (req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  if (!communitiesEnabled()) return res.sendStatus(404);
  if (!released(req))
    return res.status(403).json({
      code: "WORLD_SEALED",
      message: "Community World is coming soon.",
    });
  next();
});

const ownerId = (req) => String((req.platformUser || req.user)._id);
const playerId = (req) => (req.user.playerProfile ? String(req.user.playerProfile) : null);
const expired = (res) =>
  res.status(404).json({ code: "WORLD_SESSION_ENDED", message: "Your World session has ended. Join again." });
const conflict = (res) =>
  res.status(409).json({ code: "WORLD_ACTION_CONFLICT", message: "Your World avatar has moved. Try again." });
const restricted = (res) =>
  res
    .status(403)
    .json({
      code: "CLUBHOUSE_MEMBER_REQUIRED",
      message: "Only current Club members can enter this clubhouse.",
    });

// Use the platform account's actual saved Companion appearance, not a
// client-supplied look or a default replica in a private workspace.
async function identity(req) {
  const player = req.user.playerProfile
    ? await Player.findById(req.user.playerProfile).select("name").lean()
    : null;
  return {
    ownerId: ownerId(req),
    playerId: playerId(req),
    name: player?.name || req.user.name,
    look: (req.platformUser || req.user).companion,
  };
}

function worldSnapshot(self, rows, clubs, now, kingdom) {
  if (!self || !allowedClubhouse(clubs, self.zone, self.playerId)) return null;
  // Concurrent deletion must not resurrect a stale session.
  if (!rows.some((row) => row._id === self._id)) return null;
  return {
    self: publicWorldPlayer(self, now),
    players: sameRoomPlayers(rows, self, clubs, now),
    selfId: self._id,
    serverNow: now,
    kingdom,
  };
}

async function verifyZone(collection, self, clubs, now) {
  if (!self) return self;
  if (allowedClubhouse(clubs, self.zone, self.playerId)) return self;
  // A released player, archived Club or unavailable Clubs DB is never
  // allowed to remain in or receive a private clubhouse snapshot.
  const moved = await updateWorldSession(collection, self, zonePatch("world", now), now);
  if (moved) return moved;
  const current = await ownedWorldSession(collection, self._id, self.ownerId, now);
  return current && allowedClubhouse(clubs, current.zone, current.playerId) ? current : null;
}

async function readSnapshot(scope, collection, row, now = Date.now(), kingdom) {
  const clubs = !publicWorldZone(row.zone) ? await approvedClubhouses(scope) : null;
  const current = await verifyZone(collection, row, clubs, now);
  if (!current) return null;
  const rows = await listWorldSessions(collection, now);
  // Use the most recent row, not the action's possibly stale return value,
  // because another device with the same account may have moved it.
  const self = rows.find((item) => item._id === current._id) || current;
  return worldSnapshot(self, rows, clubs, now, kingdom);
}

function closeClient(client) {
  if (!client.res.destroyed && !client.res.writableEnded) client.res.end();
}

function writeClient(client, snapshot) {
  const { res } = client;
  if (res.destroyed || res.writableEnded || res.writableLength > 64 * 1024) {
    closeClient(client);
    return;
  }
  const signature = JSON.stringify([snapshot.self, snapshot.players]);
  if (signature === client.lastSnapshot) {
    if (Date.now() - client.lastSent < 5_000) return;
    res.write(": keepalive\n\n");
  } else {
    client.lastSnapshot = signature;
    if (!res.write("event: snapshot\ndata: " + JSON.stringify(snapshot) + "\n\n")) {
      closeClient(client);
      return;
    }
  }
  client.lastSent = Date.now();
}

async function streamAuthorization(req, scope) {
  if (!released(req) || (req.firebaseUser.exp && req.firebaseUser.exp * 1000 <= Date.now())) return null;
  if (!scope) {
    const user = await outsideWorkspace(() => User.findById(req.user._id).lean());
    if (!user || !(await outsideWorkspace(() => canEnterFounding({ firebaseUser: req.firebaseUser, user }))))
      return null;
    return { playerId: user.playerProfile ? String(user.playerProfile) : null };
  }
  const platform = communityStore();
  const account = await platform.accountBySubject(req.firebaseUser.uid);
  if (!account) return null;
  try {
    const membership = await platform.openCommunity(account, scope);
    return membership.playerId ? { playerId: String(communityPlayerId(membership.playerId)) } : null;
  } catch (error) {
    if (error instanceof AccessError) return null;
    throw error;
  }
}

function scheduleHub(hub, immediate = false) {
  if (!hub.clients.size || hub.running) return;
  if (hub.timer) {
    if (!immediate) return;
    clearTimeout(hub.timer);
  }
  hub.timer = setTimeout(
    () => {
      hub.timer = null;
      void flushHub(hub);
    },
    immediate ? 20 : snapshotInterval,
  );
  hub.timer.unref();
}

async function flushHub(hub) {
  if (hub.running || !hub.clients.size) return;
  hub.running = true;
  try {
    const now = Date.now();
    // Reauthorize subscriptions periodically. Closed background devices
    // cannot extend TTL indefinitely, and revoked members stop receiving data.
    await Promise.all(
      [...hub.clients].map(async (client) => {
        if (now - client.createdAt > maxStreamAge || client.res.destroyed || client.res.writableEnded) {
          closeClient(client);
          return;
        }
        if (!released(client.req) || client.req.firebaseUser.exp * 1000 <= now) {
          await removeWorldSession(hub.collection, client.id, client.ownerId);
          closeClient(client);
          return;
        }
        if (now < client.nextAuthorization) return;
        client.nextAuthorization = now + authorizationInterval;
        const access = await streamAuthorization(client.req, hub.scope);
        if (!access || access.playerId !== playerId(client.req)) {
          await removeWorldSession(hub.collection, client.id, client.ownerId);
          closeClient(client);
        }
      }),
    );
    const rows = await listWorldSessions(hub.collection, now);
    const clubs = rows.some((row) => !publicWorldZone(row.zone)) ? await approvedClubhouses(hub.scope) : null;
    // Before a private snapshot, remove unauthorized club occupants and
    // recheck the requester against the current approved roster.
    const players = (
      await Promise.all(rows.map((row) => verifyZone(hub.collection, row, clubs, now)))
    ).filter(Boolean);
    const byId = new Map(players.map((row) => [row._id, row]));
    const renew = new Map();
    for (const client of hub.clients) {
      if (client.res.destroyed || client.res.writableEnded) continue;
      const self = byId.get(client.id);
      if (!self || self.ownerId !== client.ownerId) {
        closeClient(client);
        continue;
      }
      const snapshot = worldSnapshot(self, players, clubs, now, client.req.kingdom);
      if (!snapshot) {
        closeClient(client);
        continue;
      }
      writeClient(client, snapshot);
      if (now >= client.nextRenewal) {
        client.nextRenewal = now + renewalInterval;
        renew.set(self._id, self);
      }
    }
    await Promise.all([...renew.values()].map((row) => refreshWorldSession(hub.collection, row, now)));
  } catch {
    // Fail closed when room storage or membership checks are unavailable.
    for (const client of hub.clients) closeClient(client);
  } finally {
    hub.running = false;
    scheduleHub(hub);
  }
}

function wakeRoom(scope) {
  const hub = hubs.get(scope);
  if (hub) scheduleHub(hub, true);
}

function addStream(scope, collection, client) {
  let hub = hubs.get(scope);
  if (!hub) hubs.set(scope, (hub = { scope, collection, clients: new Set(), timer: null, running: false }));
  hub.clients.add(client);
  client.res.once("close", () => {
    hub.clients.delete(client);
    if (!hub.clients.size) {
      clearTimeout(hub.timer);
      if (hubs.get(scope) === hub) hubs.delete(scope);
    }
  });
  scheduleHub(hub, true);
}

export function closeWorldRooms() {
  for (const hub of hubs.values()) {
    clearTimeout(hub.timer);
    for (const client of hub.clients) closeClient(client);
  }
  hubs.clear();
}

router.get("/access", (_req, res) => res.json({ playable: true }));

const worldCommunity = () => workspaceId() || foundingCommunityId;
async function atlasAccount(req) {
  const account = await communityStore().accountBySubject(req.firebaseUser.uid);
  if (!account) throw new AccessError();
  return account;
}
router.get("/atlas", async (req, res) => {
  const region = req.query.region === undefined ? undefined : typeof req.query.region === "string" && /^\d{1,2}$/.test(req.query.region) ? Number(req.query.region) : NaN;
  res.json(await communityStore().kingdomAtlas(await atlasAccount(req), worldCommunity(), region));
});
router.post("/kingdom", async (req, res) => {
  const kingdom = await communityStore().foundKingdom(await atlasAccount(req), worldCommunity(), req.body?.slot);
  res.status(201).json(kingdom);
});

// An eligible community still isn't playable until it has a real permanent
// territory. This gates every gameplay route, including forged direct joins.
router.use(async (req, res, next) => {
  const kingdom = await communityStore().worldKingdom(worldCommunity());
  if (!kingdom) return res.status(403).json({ code: "KINGDOM_REQUIRED", message: "Found your community kingdom before entering." });
  req.kingdom = kingdom;
  next();
});

// Only disclose the current shared roster in an owned, revalidated club session.
// No other member's private room ID or occupancy ever leaves the server.
async function linkedSquad(club) {
  const links = await memberRosterIds();
  const ids = club.memberIds.filter((id) => links.has(String(id)));
  const players = await Player.find({ _id: { $in: ids } })
    .select("name")
    .lean();
  return players.sort((a, b) => String(a._id).localeCompare(String(b._id)));
}
router.get("/room/:sessionId/squad", async (req, res) => {
  const collection = await openWorldRoom(workspaceId());
  const row = await ownedWorldSession(collection, req.params.sessionId, ownerId(req));
  if (!row) return expired(res);
  const clubs = await approvedClubhouses(workspaceId());
  const club = clubs?.find((c) => String(c._id) === clubhouseIdFor(row.zone));
  if (
    !club ||
    !playerId(req) ||
    row.playerId !== playerId(req) ||
    !allowedClubhouse(clubs, row.zone, row.playerId)
  )
    return restricted(res);
  const players = await linkedSquad(club);
  if (!players.some((p) => String(p._id) === row.playerId)) return restricted(res);
  res.json({
    description: club.description,
    roster: players.map((p) => ({
      name: p.name,
      mine: String(p._id) === row.playerId,
      captain: club.captainIds?.some((id) => String(id) === String(p._id)),
    })),
  });
});

router.get("/clubhouses", async (req, res) => {
  const clubs = await cityClubs(workspaceId());
  if (!clubs) return res.status(503).json({ message: "Clubhouses are temporarily unavailable." });
  res.json({ clubs: serializeClubhouses(clubs, playerId(req)) });
});

router.post("/room", async (req, res) => {
  const scope = workspaceId();
  const collection = await openWorldRoom(scope);
  const now = Date.now();
  const row = await joinWorldRoom(collection, await identity(req), now, req.kingdom);
  if (!row) return res.status(429).json({ message: "The World is full. Try again shortly." });
  const snapshot = await readSnapshot(scope, collection, row, now, req.kingdom);
  if (!snapshot) return expired(res);
  wakeRoom(scope);
  res.status(201).json(snapshot);
});

router.get("/room/:sessionId", async (req, res) => {
  const scope = workspaceId();
  const collection = await openWorldRoom(scope);
  const row = await ownedWorldSession(collection, req.params.sessionId, ownerId(req));
  if (!row || row.playerId !== playerId(req)) return expired(res);
  const snapshot = await readSnapshot(scope, collection, row, Date.now(), req.kingdom);
  if (!snapshot) return expired(res);
  res.json(snapshot);
});

router.get("/room/:sessionId/stream", async (req, res) => {
  const scope = workspaceId();
  const collection = await openWorldRoom(scope);
  const id = req.params.sessionId;
  const owner = ownerId(req);
  const row = await ownedWorldSession(collection, id, owner);
  if (!row || row.playerId !== playerId(req) || req.socket.destroyed || res.destroyed) return expired(res);
  const streams = [...hubs.values()].flatMap((hub) => [...hub.clients]);
  if (streams.length >= 500 || streams.filter((client) => client.ownerId === owner).length >= 3) {
    return res.status(429).json({ message: "Too many open World connections." });
  }
  const snapshot = await readSnapshot(scope, collection, row, Date.now(), req.kingdom);
  if (!snapshot) return expired(res);
  const now = Date.now();
  await refreshWorldSession(collection, row, now);
  if (req.socket.destroyed || res.destroyed) return;
  res.set({
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-store, no-transform, private",
    "X-Accel-Buffering": "no",
  });
  res.flushHeaders();
  const client = {
    req,
    res,
    id,
    ownerId: owner,
    createdAt: now,
    nextAuthorization: now + authorizationInterval,
    nextRenewal: now + renewalInterval,
    lastSnapshot: null,
    lastSent: 0,
  };
  addStream(scope, collection, client);
  writeClient(client, snapshot);
});

router.post("/room/:sessionId/action", async (req, res) => {
  const scope = workspaceId();
  const collection = await openWorldRoom(scope);
  const now = Date.now();
  const row = await ownedWorldSession(collection, req.params.sessionId, ownerId(req), now);
  if (!row) return expired(res);
  const action = req.body?.action;
  let patch;
  const transition = ["enter", "exit", "street", "enterClubhouse", "myRoom"].includes(action);
  const clubs = transition
    ? await cityClubs(scope)
    : !publicWorldZone(row.zone)
      ? await approvedClubhouses(scope)
      : null;
  if (row.playerId !== playerId(req)) {
    await removeWorldSession(collection, row._id, row.ownerId);
    return expired(res);
  }
  if (!allowedClubhouse(clubs, row.zone, playerId(req))) {
    await verifyZone(collection, row, clubs, now);
    wakeRoom(scope);
    return restricted(res);
  }
  if (now - +new Date(row.actionAt || 0) < 100)
    return res.status(429).json({ message: "Wait before sending another World action." });
  if (transition) {
    const zone = destination(row, req.body, clubs, playerId(req));
    if (!zone)
      return action === "street" || action === "enter"
        ? res.status(400).json({ message: "Unknown destination." })
        : restricted(res);
    let roomCount = 0, roomIndex = -1;
    if (!publicWorldZone(zone)) {
      const club = clubs.find((c) => String(c._id) === clubhouseIdFor(zone));
      const roster = await linkedSquad(club);
      if (!roster.some((p) => String(p._id) === row.playerId)) return restricted(res);
      roomCount = roster.length;
      roomIndex = roster.findIndex(p=>String(p._id)===row.playerId);
    }
    const targetMap = mapFor(zone, roomCount, req.kingdom);
    const privateReturn = row.zone.startsWith("room:") && zone.startsWith("club:")
      ? targetMap.objects.find(o=>o.id==="room:"+roomIndex)?.door
      : null;
    patch = zonePatch(zone, now, isStreet(zone) ? arrival(zone, clubs, row.zone, req.kingdom) : privateReturn || targetMap.spawn);
  } else {
    let targetAvailable = false;
    if (!row.zone.startsWith("room:") && action === "wave" && validWorldSession(req.body?.target)) {
      const target = await collection.findOne({
        _id: req.body.target,
        zone: row.zone,
        ...activeWorldFilter(now),
      });
      targetAvailable = Boolean(target && allowedClubhouse(clubs, target.zone, target.playerId));
    }
    const club =
      row.zone.startsWith("club:") && clubs?.find((c) => String(c._id) === clubhouseIdFor(row.zone));
    const map = mapFor(row.zone, club ? (await linkedSquad(club)).length : 0, req.kingdom);
    const result = planWorldAction(row, req.body, now, targetAvailable, map);
    if (result.error) return res.status(result.error.status).json({ message: result.error.message });
    patch = result.patch;
  }
  if (patch.zone && patch.zone !== row.zone && now - +new Date(row.zoneAt || 0) < 160) {
    return res.status(429).json({ message: "Finish the current room transition first." });
  }
  const updated = await updateWorldSession(collection, row, patch, now);
  if (!updated) return conflict(res);
  const snapshot = await readSnapshot(scope, collection, updated, Date.now(), req.kingdom);
  if (!snapshot) return expired(res);
  wakeRoom(scope);
  res.json(snapshot);
});

router.delete("/room/:sessionId", async (req, res) => {
  const scope = workspaceId();
  const collection = await openWorldRoom(scope);
  const id = req.params.sessionId;
  if (!(await ownedWorldSession(collection, id, ownerId(req)))) return expired(res);
  await removeWorldSession(collection, id, ownerId(req));
  wakeRoom(scope);
  res.sendStatus(204);
});

router.use((error, _req, res, next) => {
  if (error instanceof InputError) return res.status(400).json({ message: error.message });
  if (error instanceof AccessError) return res.status(404).json({ message: "Community unavailable." });
  if (error instanceof RequestConflict) return res.status(409).json({ message: "That territory is no longer available. Choose another site." });
  next(error);
});

export default router;
