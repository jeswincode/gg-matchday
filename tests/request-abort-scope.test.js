import test from "node:test";
import assert from "node:assert/strict";
import { createRequestAbortScope } from "../src/lib/requestAbortScope.js";

test("the request scope does not depend on AbortSignal.any or timeout", async () => {
  const parent = new AbortController();
  const any = AbortSignal.any;
  const timeout = AbortSignal.timeout;
  try {
    delete AbortSignal.any;
    delete AbortSignal.timeout;
    const scope = createRequestAbortScope(parent.signal, 1000);
    assert.equal(scope.signal.aborted, false);
    const reason = new DOMException("Account switched", "AbortError");
    parent.abort(reason);
    assert.equal(scope.signal.aborted, true);
    assert.equal(scope.signal.reason, reason);
    scope.dispose();
  } finally {
    AbortSignal.any = any;
    AbortSignal.timeout = timeout;
  }
});

test("already-cancelled parent preserves its reason without starting a timer", () => {
  const parent = new AbortController();
  parent.abort(new DOMException("Offline", "AbortError"));
  const scope = createRequestAbortScope(parent.signal, 1000);
  assert.equal(scope.signal.reason, parent.signal.reason);
  scope.dispose();
});

test("the deadline aborts only the child with a TimeoutError", async () => {
  const parent = new AbortController();
  const scope = createRequestAbortScope(parent.signal, 5);
  await new Promise(resolve => scope.signal.addEventListener("abort", resolve, { once: true }));
  assert.equal(scope.signal.reason.name, "TimeoutError");
  assert.equal(parent.signal.aborted, false);
  scope.dispose();
});

test("successful reads dispose their parent listener and deadline", async () => {
  const parent = new AbortController();
  const scope = createRequestAbortScope(parent.signal, 5);
  scope.dispose();
  parent.abort();
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.equal(scope.signal.aborted, false);
});
