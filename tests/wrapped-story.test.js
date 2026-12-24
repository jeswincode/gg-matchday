import assert from "node:assert/strict";
import test from "node:test";
import { wrappedStoryKind, wrappedRecord, wrappedPlayers, wrappedRating } from "../src/features/wrapped/wrappedStory.js";

test("every production story ID selects an intentional visual, with safe fallback", () => {
  const ids = ["season", "goals", "players", "highest-scoring", "biggest-win", "busiest-month", "standout",
    "clubs", "clasico", "your-season", "your-contributions", "your-rating", "your-best", "your-partner", "closing",
    "honour-player", "honour-offensive", "honour-defensive", "honour-golden-boot", "honour-assist-leader", "honour-clasico"];
  const kinds = ids.map(wrappedStoryKind);
  assert.equal(new Set(kinds).size, 15);
  assert.equal(wrappedStoryKind("future-unknown"), "standard");
  assert.equal(wrappedStoryKind(undefined), "standard");
});

test("appearance split draws exactly the supplied W/D/L record, never inferred percentages", () => {
  const split = wrappedRecord({ matches: 10, wins: 5, draws: 3, losses: 2 });
  assert.deepEqual(split.map(item => [item.label, item.value, item.percent]), [["Wins",5,50],["Draws",3,30],["Losses",2,20]]);
  assert.equal(wrappedRecord({ matches: 10, wins: 5 }), null);
  assert.equal(wrappedRecord({ matches: 10, wins: 1, draws: 1, losses: 1 }), null);
  assert.deepEqual(wrappedRecord({ matches: 0, wins: 0, draws: 0, losses: 0 }).map(item => item.percent), [0,0,0]);
});

test("crowd marks are bounded and report the exact overflow; rating dial is never fabricated", () => {
  assert.deepEqual(wrappedPlayers(0), { markers: 0, extra: 0 });
  assert.deepEqual(wrappedPlayers(16), { markers: 16, extra: 0 });
  assert.deepEqual(wrappedPlayers(130), { markers: 24, extra: 106 });
  assert.equal(wrappedPlayers(null), null);
  assert.equal(wrappedRating("7.25"), .725);
  assert.equal(wrappedRating("10"), 1);
  for (const value of [null, "", "not rated", "20", "-1"]) assert.equal(wrappedRating(value), null);
});
