import assert from "node:assert/strict";
import { test } from "node:test";
import {
  COMMUNITY_WORLD_RELEASE_AT, communityWorldReleaseStatus,
  isCommunityWorldRevealed, communityWorldStatusDelay,
} from "../shared/communityWorldRelease.js";

test("World entrance releases at exactly midnight IST, not midnight UTC", () => {
  assert.equal(new Date(COMMUNITY_WORLD_RELEASE_AT).toISOString(), "2026-12-31T18:30:00.000Z");
  assert.equal(communityWorldReleaseStatus(COMMUNITY_WORLD_RELEASE_AT - 1).revealed, false);
  assert.equal(communityWorldReleaseStatus(COMMUNITY_WORLD_RELEASE_AT).revealed, true);
  assert.equal(communityWorldReleaseStatus(COMMUNITY_WORLD_RELEASE_AT + 1).revealed, true);
  assert.deepEqual(Object.keys(communityWorldReleaseStatus()).sort(), ["releaseAt", "revealed", "serverNow"]);
});

test("client requires an authoritative exact-boundary signal and fails closed", () => {
  assert.equal(isCommunityWorldRevealed(null), false);
  assert.equal(isCommunityWorldRevealed({ revealed: true }), false);
  assert.equal(isCommunityWorldRevealed({ revealed: true, releaseAt: 0, serverNow: COMMUNITY_WORLD_RELEASE_AT }), false);
  assert.equal(isCommunityWorldRevealed({ revealed: true, releaseAt: COMMUNITY_WORLD_RELEASE_AT, serverNow: COMMUNITY_WORLD_RELEASE_AT - 1 }), false);
  assert.equal(isCommunityWorldRevealed({ revealed: true, releaseAt: COMMUNITY_WORLD_RELEASE_AT, serverNow: Infinity }), false);
  assert.equal(isCommunityWorldRevealed(communityWorldReleaseStatus(COMMUNITY_WORLD_RELEASE_AT)), true);
});

test("recheck timing is based on server time and bounded", () => {
  assert.equal(communityWorldStatusDelay(null), 60_000);
  assert.equal(communityWorldStatusDelay(communityWorldReleaseStatus(COMMUNITY_WORLD_RELEASE_AT - 86_400_000)), 900_000);
  assert.equal(communityWorldStatusDelay(communityWorldReleaseStatus(COMMUNITY_WORLD_RELEASE_AT - 3_000)), 3_000);
  assert.equal(communityWorldStatusDelay(communityWorldReleaseStatus(COMMUNITY_WORLD_RELEASE_AT - 1)), 1_000);
});
