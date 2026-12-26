import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { prepareWrappedCompanion, registerWrappedCompanion, WRAPPED_KICK_CONTACT, WRAPPED_KICK_DURATION }
  from "../src/features/companion/wrappedCompanionBridge.js";
import { ALL_STARS_BALL_FILTER, ALL_STARS_BALL_GOLD_FILTER, ALL_STARS_BALL_LARGE, ALL_STARS_BALL_SMALL, allStarsBallFilter, isGoldBallTheme }
  from "../src/features/companion/allStarsBall.js";

test("Wrapped leases only the currently mounted actor and ignores stale controller unmounts", () => {
  assert.equal(prepareWrappedCompanion(), null);
  const first = { kick() {} };
  const second = { kick() {} };
  const removeFirst = registerWrappedCompanion(() => first);
  const removeSecond = registerWrappedCompanion(() => second);
  assert.equal(prepareWrappedCompanion(), second);
  removeFirst();
  assert.equal(prepareWrappedCompanion(), second);
  removeSecond();
  assert.equal(prepareWrappedCompanion(), null);
});

test("the common All-Stars art and defined physical contact stay consistent", () => {
  assert.equal(ALL_STARS_BALL_SMALL, "/ballers-all-stars/ball-carbon-fibre-small.webp");
  assert.equal(ALL_STARS_BALL_LARGE, "/ballers-all-stars/ball-carbon-fibre.webp");
  assert.match(ALL_STARS_BALL_FILTER, /^brightness\(1\.\d+\) saturate\(1\.\d+\)$/);
  assert.equal(WRAPPED_KICK_DURATION, 2000);
  assert.equal(WRAPPED_KICK_CONTACT, 1200);
});

test("All-Stars follows the visible palette, with matching CSS and canvas filters", () => {
  const root = dataset => ({ dataset });
  assert.equal(isGoldBallTheme(root({ballersEntryTheme:"dark",theme:"golden",accent:"gold"})), false);
  assert.equal(isGoldBallTheme(root({ballersEntryTheme:"gold",theme:"dark",accent:"pitch"})), true);
  assert.equal(isGoldBallTheme(root({theme:"golden",accent:"pitch"})), false);
  assert.equal(isGoldBallTheme(root({theme:"golden"})), true);
  assert.equal(isGoldBallTheme(root({accent:"gold"})), true);
  assert.equal(allStarsBallFilter(false), ALL_STARS_BALL_FILTER);
  assert.equal(allStarsBallFilter(true), ALL_STARS_BALL_GOLD_FILTER);
  assert.notEqual(ALL_STARS_BALL_GOLD_FILTER, ALL_STARS_BALL_FILTER);
  const css = readFileSync(new URL("../src/index.css", import.meta.url), "utf8");
  for (const filter of [ALL_STARS_BALL_FILTER, ALL_STARS_BALL_GOLD_FILTER]) {
    assert.ok(css.includes("--all-stars-ball-filter: " + filter + ";"));
  }
});
