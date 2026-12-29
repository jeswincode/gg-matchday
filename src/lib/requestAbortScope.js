// AbortSignal.any() is unavailable on Chrome 106 (the final Chrome for some older Android devices).
// Keep the existing deadline and parent cancellation without requiring that browser API.
export function createRequestAbortScope(parent, duration) {
  const controller = new AbortController();
  let timer;
  const dispose = () => {
    clearTimeout(timer);
    parent?.removeEventListener("abort", cancel);
  };
  function cancel() {
    controller.abort(parent.reason ?? new DOMException("Aborted", "AbortError"));
    dispose();
  }
  if (parent?.aborted) cancel();
  else {
    parent?.addEventListener("abort", cancel, { once: true });
    timer = setTimeout(() => {
      controller.abort(new DOMException("Timed out", "TimeoutError"));
      dispose();
    }, duration);
  }
  return { signal: controller.signal, dispose };
}
