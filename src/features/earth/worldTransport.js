import { authenticatedFetch } from "../../lib/api";
export async function worldRequest(base, suffix, { method = "GET", body, signal } = {}) {
  const response = await authenticatedFetch(base + "/world/" + suffix, {
    method,
    signal,
    cache: "no-store",
    headers: body === undefined ? {} : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(data?.message || "Community World is temporarily unavailable.");
    error.status = response.status;
    throw error;
  }
  return data;
}
export async function streamWorld(base, session, signal, receive, alive) {
  const response = await authenticatedFetch(base + "/world/room/" + encodeURIComponent(session) + "/stream", {
    signal,
    cache: "no-store",
  });
  if (!response.ok || !response.body) {
    const error = new Error("Could not connect to Community World.");
    error.status = response.status;
    throw error;
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    while (!signal.aborted) {
      const { value, done } = await reader.read();
      if (done) break;
      alive();
      buffer += decoder.decode(value, { stream: true });
      if (buffer.length > 2000000) throw new Error("Community World connection exceeded buffer.");
      const records = buffer.split(/\r?\n\r?\n/);
      buffer = records.pop();
      for (const record of records) {
        if (!/^event:\s*snapshot$/m.test(record)) continue;
        const data = record
          .split(/\r?\n/)
          .filter((line) => line.startsWith("data:"))
          .map((line) => line.slice(5).trimStart())
          .join("\n");
        if (data) receive(JSON.parse(data));
      }
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
