import test from "node:test";
import assert from "node:assert/strict";
import { rollingExpiry, returnEligibleAt, recallThreshold } from "../shared/contractTerms.js";

test("individual IST terms preserve time, clamp month ends and roll across years", () => {
  for (const [start, expected] of [
    ["2026-11-04","2027-01-04"], ["2026-11-20","2027-01-20"],
    ["2023-12-31","2024-02-29"], ["2026-12-31","2027-02-28"], ["2026-07-31","2026-09-30"]
  ]) {
    const time = "T00:05:43.521+05:30";
    assert.equal(+rollingExpiry(start + time), Date.parse(expected + time));
  }
});
test("same-club restriction ends at the next odd-month midnight IST, exclusively", () => {
  for (let m = 0; m < 12; m += 2) {
    const boundary = Date.UTC(2027, m, 1) - 19800000;
    assert.equal(+returnEligibleAt(boundary - 1), boundary);
    assert.equal(+returnEligibleAt(boundary), Date.UTC(2027, m + 2, 1) - 19800000);
  }
  assert.deepEqual([4,5,6].map(recallThreshold), [3,4,5]);
});
