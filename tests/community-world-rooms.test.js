import assert from "node:assert/strict";
import { test } from "node:test";
import {
  WORLD_SPAWN, CLUBHOUSE_SPAWN, planWorldAction, publicWorldPlayer, safeWorldName,
  sameRoomPlayers, allowedClubhouse, serializeClubhouses, clubhouseZone, zonePatch,
  districtZone, districtPageFor, maxDistrictPage, districtReturnZone, publicWorldZone,
} from "../server/services/communityWorldRooms.js";

const now = 50_000;
const id1 = "11111111-1111-4111-8111-111111111111";
const id2 = "22222222-2222-4222-8222-222222222222";
const clubId = "a".repeat(24);
const row = {
  _id: id1, ownerId: "private-account", seat: 3, playerId: "private-player",
  name: "Baller", look: { character: "captain", kit: "away" },
  ...WORLD_SPAWN, facing: "front", action: "stand", target: null, zone: "world",
  positionAt: new Date(now - 500), updatedAt: new Date(now - 500),
  revision: 4, gestureAt: new Date(0), expiresAt: new Date(now + 10_000),
};

test("World movement validates normalized coordinates, speed and rate without accepting a teleport", () => {
  for (const value of [NaN, Infinity, -0.01, 1.01, "0.5", null]) {
    assert.equal(planWorldAction(row, { action: "move", x: value, y: .5 }, now).error.status, 400);
  }
  assert.equal(planWorldAction(row, { action: "move", x: .5, y: .6, facing: "invented" }, now).error.status, 400);
  assert.equal(planWorldAction({ ...row, positionAt: new Date(now - 50) },
    { action: "move", x: .5, y: .6 }, now).error.status, 429);
  assert.equal(planWorldAction({ ...row, positionAt: new Date(0) },
    { action: "move", x: 1, y: 1 }, now).error.status, 400, "idle time is not a teleport allowance");
  assert.equal(planWorldAction(row, { action: "move", x: .95, y: .9 }, now).error.status, 400);
  const movement = planWorldAction(row, { action: "move", x: .61, y: .695 }, now).patch;
  assert.equal(movement.facing, "right");
  assert.equal(movement.action, "walk");
  assert.equal(+movement.positionAt, now);
});

test("World wave events survive movement, carry unique revision and hide private identity", () => {
  assert.equal(planWorldAction(row, { action: "wave", target: id2 }, now, false).error.status, 404);
  assert.equal(planWorldAction(row, { action: "wave", target: id1 }, now, true).error.status, 404);
  assert.equal(planWorldAction(row, { action: "freeform-chat", text: "hello" }, now).error.status, 400);
  const wave = planWorldAction(row, { action: "wave", target: id2 }, now, true).patch;
  assert.equal(wave.event.type, "wave");
  assert.equal(wave.event.revision, 5);
  assert.equal(wave.event.target, id2);
  assert.notEqual(wave.event.id, planWorldAction(row, { action: "wave", target: id2 }, now, true).patch.event.id);
  const moving = publicWorldPlayer({ ...row, ...wave, action: "walk", revision: 6 }, now + 400);
  assert.equal(moving.event.id, wave.event.id);
  assert.equal(moving.look.character, "captain");
  assert.equal(moving.look.kit, "away");
  for (const key of ["ownerId", "playerId", "seat", "expiresAt", "positionAt", "gestureAt"]) assert.ok(!Object.hasOwn(moving, key), key);
  const old = publicWorldPlayer({ ...row, ...wave }, now + 3_501);
  assert.equal(old.event, null);
  assert.equal(old.action, "stand");
  assert.equal(planWorldAction({ ...row, ...wave }, { action: "celebrate" }, now + 300).error.status, 429);
  assert.equal(safeWorldName("user@example.com"), "Baller");
  assert.equal(safeWorldName(" Test\u0000 Name · " + "a".repeat(24)), "Test Name");
});

test("public districts and private Club snapshots expose only authorized same-zone players", () => {
  const clubs = [{ _id: clubId, name: "Northbank", logoUrl: "https://example.test/crest.png", memberIds: ["private-player", "member2"] }];
  const clubZone = clubhouseZone(clubId);
  const own = { ...row, zone: clubZone }, member = { ...row, _id: id2, playerId: "member2", zone: clubZone };
  const revoked = { ...member, _id: "revoked", playerId: "not-member" };
  const outsider = { ...row, _id: "public", playerId: "not-member", zone: "world" };
  const district = { ...row, _id: "district", zone: "district" };
  const page = { ...row, _id: "page", zone: "district:1" };
  const expired = { ...member, _id: "expired", expiresAt: new Date(now - 1) };
  const players = [own, member, revoked, outsider, district, page, expired];
  assert.deepEqual(sameRoomPlayers(players, own, clubs, now).map(player => player.id), [id1, id2]);
  assert.deepEqual(sameRoomPlayers(players, revoked, clubs, now), []);
  assert.deepEqual(sameRoomPlayers(players, outsider, clubs, now).map(player => player.id), ["public"]);
  assert.deepEqual(sameRoomPlayers(players, district, clubs, now).map(player => player.id), ["district"]);
  assert.deepEqual(sameRoomPlayers(players, page, clubs, now).map(player => player.id), ["page"]);
  assert.equal(allowedClubhouse(null, clubZone, "private-player"), false);
  assert.equal(allowedClubhouse(clubs, clubZone, "not-member"), false);
  assert.deepEqual(serializeClubhouses(clubs, "private-player"), [
    { id: clubId, name: "Northbank", logoUrl: "https://example.test/crest.png", canEnter: true },
  ]);
  assert.equal(serializeClubhouses(clubs, "not-member")[0].canEnter, false);
  assert.deepEqual([zonePatch("world", now).x, zonePatch("world", now).y], [WORLD_SPAWN.x, WORLD_SPAWN.y]);
  assert.deepEqual([zonePatch(clubZone, now).x, zonePatch(clubZone, now).y], [CLUBHOUSE_SPAWN.x, CLUBHOUSE_SPAWN.y]);
});

test("district pages use four real club lots per page and remember the entrance block", () => {
  assert.equal(districtZone(0), "district");
  assert.equal(districtZone(2), "district:2");
  assert.equal(districtPageFor("district:2"), 2);
  assert.equal(districtPageFor("district:02"), null);
  assert.equal(publicWorldZone("club:" + clubId), false);
  assert.equal(maxDistrictPage([]), 0);
  assert.equal(maxDistrictPage(Array(4)), 0);
  assert.equal(maxDistrictPage(Array(5)), 1);
  assert.equal(maxDistrictPage(Array(9)), 2);
  assert.equal(districtReturnZone({ lastDistrict: "district:2" }, Array(9)), "district:2");
  assert.equal(districtReturnZone({ lastDistrict: "district:2" }, Array(4)), "district");
});
