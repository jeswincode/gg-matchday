import test from "node:test";
import assert from "node:assert/strict";
import { isAllowedCorsOrigin } from "../server/config/corsPolicy.js";
import { messageText } from "../server/services/validation.js";

test("production CORS allowlists only the canonical frontend origin", () => {
  assert.equal(isAllowedCorsOrigin("https://gg-matchday.vercel.app", "production"), true);
  assert.equal(isAllowedCorsOrigin("http://localhost:5173", "production"), false);
  assert.equal(isAllowedCorsOrigin("https://untrusted.example", "production"), false);
  assert.equal(isAllowedCorsOrigin(undefined, "production"), false);
});

test("development CORS explicitly permits supported local frontend origins", () => {
  assert.equal(isAllowedCorsOrigin("http://localhost:5173", "development"), true);
  assert.equal(isAllowedCorsOrigin("http://127.0.0.1:4173", "development"), true);
  assert.equal(isAllowedCorsOrigin("https://untrusted.example", "development"), false);
});


test("production CORS does not consider a missing Origin allowlisted", () => {
  assert.equal(isAllowedCorsOrigin("", "production"), false);
  assert.equal(isAllowedCorsOrigin(undefined, "production"), false);
});

test("chat accepts bounded Unicode and opaque text without interpreting it", () => {
  assert.equal(messageText(" കളി 🔑\nYWJjMTIz "), "കളി 🔑\nYWJjMTIz");
  assert.equal(messageText("&lt;score&gt;"), "&lt;score&gt;");
  assert.throws(() => messageText({ value: "YWJj" }));
  assert.throws(() => messageText("a".repeat(501)));
  assert.throws(() => messageText("a" + String.fromCharCode(0) + "b"));
});
