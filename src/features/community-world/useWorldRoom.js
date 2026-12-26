import { useCallback, useEffect, useRef, useState } from "react";
import { streamWorld, worldRequest } from "./worldTransport";

export default function useWorldRoom(base) {
  const [snapshot, setSnapshot] = useState(null);
  const [status, setStatus] = useState("Connecting");
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const session = useRef(null);
  const active = useRef(null);
  const latest = useRef(0);
  const receive = useCallback(payload => {
    if (!payload?.self?.id || !Array.isArray(payload.players)) return;
    if (Number(payload.serverNow) < latest.current) return;
    latest.current = Number(payload.serverNow) || Date.now();
    setSnapshot(payload);
    setStatus("Live");
    setError("");
  }, []);
  useEffect(() => {
    const lifecycle = new AbortController();
    active.current = lifecycle;
    let timer, stream;
    let attempts = 0;
    const connect = async () => {
      if (lifecycle.signal.aborted || document.hidden || !navigator.onLine) return;
      stream?.abort();
      stream = new AbortController();
      const request = stream;
      try {
        const data = await worldRequest(base, "room", { method: "POST", body: {}, signal: request.signal });
        if (request.signal.aborted) return;
        session.current = data.self.id;
        receive(data);
        attempts = 0;
        await streamWorld(base, session.current, request.signal, receive);
        if (!request.signal.aborted) throw new Error("Connection interrupted.");
      } catch (failure) {
        if (request.signal.aborted || lifecycle.signal.aborted) return;
        setStatus("Reconnecting");
        setError(failure.message);
        if ([401, 403].includes(failure.status)) {
          setStatus("Unavailable");
          return;
        }
        timer = setTimeout(connect, Math.min(12000, 800 * 2 ** Math.min(++attempts, 4)));
      }
    };
    function visibility() {
      clearTimeout(timer);
      if (document.hidden || !navigator.onLine) {
        stream?.abort();
        setStatus("Paused");
      } else connect();
    }
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("online", visibility);
    window.addEventListener("offline", visibility);
    connect();
    return () => {
      lifecycle.abort();
      stream?.abort();
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("online", visibility);
      window.removeEventListener("offline", visibility);
      const id = session.current;
      session.current = null;
      if (id) worldRequest(base, "room/" + encodeURIComponent(id), { method: "DELETE" }).catch(() => {});
    };
  }, [base, receive, retry]);
  const send = useCallback(async body => {
    const id = session.current;
    const signal = active.current?.signal;
    if (!id || !signal || signal.aborted) return null;
    try {
      const result = await worldRequest(base, "room/" + encodeURIComponent(id) + "/action", { method: "POST", body, signal });
      if (!signal.aborted) receive(result);
      return result;
    } catch (failure) {
      if (!signal.aborted) setError(failure.message);
      return null;
    }
  }, [base, receive]);
  return { snapshot, status, error, send, retry: () => { setStatus("Connecting"); setRetry(value => value + 1); } };
}
