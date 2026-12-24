import test from "node:test";
import assert from "node:assert/strict";
import {
  createEntryIdentityGate, createEntrySessionRecovery, nextEntryHistory, readEntryHistory,
} from "../src/features/communities/entrySession.js";

test("auth form history preserves the selected account action and exact substep", () => {
  const opened = { ballersEntry: true };
  const creating = nextEntryHistory(opened, "providers", true, false);
  const credentials = nextEntryHistory(creating, "password", true, true);
  const signingIn = nextEntryHistory(credentials, "password", false, false);
  const reset = nextEntryHistory(signingIn, "reset", false, true);
  assert.equal(creating.entrySteps, 0);
  assert.equal(credentials.entrySteps, 1);
  assert.equal(signingIn.entrySteps, 1);
  assert.equal(reset.entrySteps, 2);
  assert.deepEqual(readEntryHistory(reset), { method: "reset", creating: false });
  assert.deepEqual(readEntryHistory(signingIn), { method: "password", creating: false });
  assert.deepEqual(readEntryHistory(credentials), { method: "password", creating: true });
  assert.deepEqual(readEntryHistory(creating), { method: "providers", creating: true });
  assert.equal(reset.ballersEntry, true);
});

test("invalid or disabled entry substeps do not load an unsupported form", () => {
  assert.deepEqual(readEntryHistory(null), { method: "providers", creating: false });
  assert.deepEqual(readEntryHistory({ entryMethod: "unknown", entryCreating: "true" }), { method: "providers", creating: false });
  assert.deepEqual(readEntryHistory({ entryMethod: "email" }, false), { method: "providers", creating: false });
  assert.deepEqual(readEntryHistory({ entryMethod: "email" }, true), { method: "email", creating: false });
  assert.equal(nextEntryHistory({ entrySteps: -10 }, "password", false, true).entrySteps, 1);
});

const unauthorized = () => Object.assign(new Error("Expired token"), { status: 401 });
test("a rejected stored token gets one forced refresh, shared by both startup reads", async () => {
  const calls = [];
  const user = { uid: "account", getIdToken: async force => calls.push(["refresh", force]) };
  const recovered = createEntrySessionRecovery(() => user);
  let reads = 0;
  assert.equal(await recovered(async () => {
    calls.push(["read", ++reads]);
    if (reads === 1) throw unauthorized();
    return "authorized membership";
  }), "authorized membership");
  assert.deepEqual(calls, [["read", 1], ["refresh", true], ["read", 2]]);
  await assert.rejects(recovered(async () => { throw unauthorized(); }), { status: 401 });
  assert.deepEqual(calls, [["read", 1], ["refresh", true], ["read", 2]]);
});

test("a missing session or forbidden membership never refreshes or retries", async () => {
  const noUser = createEntrySessionRecovery(() => null);
  await assert.rejects(noUser(async () => { throw unauthorized(); }), { status: 401 });
  const user = { uid: "account", getIdToken: () => assert.fail("Forbidden must remain terminal.") };
  const recover = createEntrySessionRecovery(() => user);
  await assert.rejects(recover(async () => { throw Object.assign(new Error("Denied"), { status: 403 }); }), { status: 403 });
});

test("a replacement identity and cancelled startup cannot reuse an old refreshed token", async () => {
  let active;
  let release, began;
  let started = new Promise(resolve => { began = resolve; });
  const old = { uid: "old", getIdToken: () => new Promise(resolve => { release = resolve; began(); }) };
  active = old;
  const recover = createEntrySessionRecovery(() => active);
  let reads = 0;
  const pending = recover(async () => { reads++; throw unauthorized(); });
  await started;
  active = { uid: "new" };
  release();
  await assert.rejects(pending, { name: "AbortError" });
  assert.equal(reads, 1);
  const controller = new AbortController();
  const cancelled = createEntrySessionRecovery(() => old);
  started = new Promise(resolve => { began = resolve; });
  const later = cancelled(async () => { throw unauthorized(); }, controller.signal);
  await started;
  controller.abort();
  release();
  await assert.rejects(later, { name: "AbortError" });
});

test("stale Firebase observer events cannot resurrect a rejected identity", () => {
  const gate = createEntryIdentityGate();
  const old = { uid: "old" };
  const replacement = { uid: "new" };
  assert.deepEqual(gate.accept(old, old), { changed: true });
  assert.deepEqual(gate.accept(old, old), { changed: false });
  gate.expire(old.uid);
  assert.equal(gate.accept(old, old), null);
  assert.equal(gate.accept(old, replacement), null);
  assert.deepEqual(gate.accept(null, null), { changed: false });
  assert.equal(gate.accept(old, null), null);
  assert.deepEqual(gate.accept(replacement, replacement), { changed: true });
  gate.expire(replacement.uid);
  assert.equal(gate.accept(replacement, replacement), null);
  // A deliberate successful sign-in is authoritative even after a cleanup
  // failure; observer events alone have no authority to reopen the workspace.
  assert.deepEqual(gate.accept(replacement, replacement, true), { changed: true });
});

test("even a successful response is discarded when its account changed during the request", async () => {
  let current = { uid: "old" };
  const recover = createEntrySessionRecovery(() => current);
  let release;
  const pending = recover(() => new Promise(resolve => { release = resolve; }));
  current = { uid: "new" };
  release("old account data");
  await assert.rejects(pending, { name: "AbortError" });
  await assert.rejects(recover(() => assert.fail("Do not read under the replacement account.")), { name: "AbortError" });
});
