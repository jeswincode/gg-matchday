import { test } from "node:test";
import assert from "node:assert/strict";
import { formatAwardValue } from "../src/lib/awards.js";

test("award display preserves discrete counts and two-decimal ratings", () => {
  for (const metric of ["goals", "assists", "votes", "wins", "cleanSheets"]) {
    assert.equal(formatAwardValue(12, metric), "12");
    assert.equal(formatAwardValue(0, metric), "0");
  }
  assert.equal(formatAwardValue(8, "ggRating"), "8.00");
  assert.equal(formatAwardValue(8.61, "offensiveRating"), "8.61");
  assert.equal(formatAwardValue(6.25, "defensiveRating"), "6.25");
  assert.equal(formatAwardValue(null, "goals"), null);
  assert.equal(formatAwardValue(Infinity, "ggRating"), null);
});
