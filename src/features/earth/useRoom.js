import { useCallback, useEffect, useRef, useState } from "react";
import { streamWorld, worldRequest } from "./worldTransport";

export default function useWorldRoom(base, enabled, resume) {
  const [snapshot, setSnapshot] = useState(null);
  const [status, setStatus] = useState("Connecting");
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const firstZone = useRef(resume);
  const queue = useRef(Promise.resolve());
  const session = useRef(null);
  const active = useRef(null);
  const latest = useRef(0);
  const receive = useCallback((payload) => {
    if (!payload?.self?.id || !Array.isArray(payload.players)) return;
    if (Number(payload.serverNow) < latest.current) return;
    latest.current = Number(payload.serverNow) || Date.now();
    setSnapshot(payload);
    setStatus("Live");
    setError("");
  }, []);
  useEffect(() => {
    if (!enabled) return;
    const lifecycle = new AbortController();
    active.current = lifecycle;
    let timer, stream, watchdog;
    const suspend = () => {
      clearTimeout(timer);
      clearTimeout(watchdog);
      stream?.abort();
      setSnapshot(null);
      setStatus(navigator.onLine ? "Paused" : "Offline");
    };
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
        const alive = () => {
          clearTimeout(watchdog);
          watchdog = setTimeout(() => {
            suspend();
            void connect();
          }, 15000);
        };
        alive();
        let arrived = data;
        // A return from a deeper Ballers view repeats the same guarded
        // transitions as a new visit. No private location goes in history.
        const prior = firstZone.current;
        firstZone.current = null;
        if (prior && prior !== "world" && data.self.zone === "world") {
          const post = (body) =>
            worldRequest(base, "room/" + data.selfId + "/action", {
              method: "POST",
              body,
              signal: request.signal,
            });
          await new Promise((resolve) => setTimeout(resolve, 180));
          if (prior.startsWith("club:") || prior.startsWith("room:")) {
            arrived = await post({ action: "enterClubhouse", clubId: prior.slice(5) });
            if (prior.startsWith("room:")) {
              await new Promise((resolve) => setTimeout(resolve, 180));
              arrived = await post({ action: "myRoom" });
            }
          } else if (prior.startsWith("district:"))
            arrived = await post({ action: "street", page: Number(prior.slice(9)) });
          else arrived = await post({ action: "enter", destination: prior });
        }
        if (request.signal.aborted) return;
        receive(arrived);
        attempts = 0;
        await streamWorld(
          base,
          session.current,
          request.signal,
          (payload) => {
            if (!request.signal.aborted) receive(payload);
          },
          alive,
        );
        if (!request.signal.aborted) throw new Error("Connection interrupted.");
      } catch (failure) {
        if (request.signal.aborted || lifecycle.signal.aborted) return;
        clearTimeout(watchdog);
        setSnapshot(null);
        setStatus("Reconnecting");
        setError(failure.message);
        if ([401, 403, 404].includes(failure.status)) {
          setStatus("Unavailable");
          return;
        }
        timer = setTimeout(connect, Math.min(12000, 800 * 2 ** Math.min(++attempts, 4)));
      }
    };
    function visibility() {
      clearTimeout(timer);
      if (document.hidden || !navigator.onLine) {
        suspend();
      } else connect();
    }
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("online", visibility);
    window.addEventListener("offline", visibility);
    connect();
    return () => {
      lifecycle.abort();
      clearTimeout(watchdog);
      stream?.abort();
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("online", visibility);
      window.removeEventListener("offline", visibility);
      const id = session.current;
      session.current = null;
      if (id) worldRequest(base, "room/" + encodeURIComponent(id), { method: "DELETE" }).catch(() => {});
    };
  }, [base, enabled, receive, retry]);
  const send = useCallback(
    async (body) => {
      const id = session.current;
      const signal = active.current?.signal;
      if (!id || !signal || signal.aborted || document.hidden) return null;
      const prior = queue.current;
      let release;
      queue.current = new Promise((resolve) => {
        release = resolve;
      });
      await prior;
      if (signal.aborted || document.hidden || session.current !== id) {
        release();
        return null;
      }
      try {
        const post = () =>
          worldRequest(base, "room/" + encodeURIComponent(id) + "/action", { method: "POST", body, signal });
        let result;
        try {
          result = await post();
        } catch (error) {
          if (
            error.status !== 429 ||
            !["enter", "exit", "myRoom", "street", "enterClubhouse", "sit"].includes(body.action)
          )
            throw error;
          await new Promise((resolve) => setTimeout(resolve, 190));
          result = await post();
        }
        if (!signal.aborted && !document.hidden) receive(result);
        return result;
      } catch (failure) {
        if (!signal.aborted) {
          if ([401, 403, 404].includes(failure.status)) {
            setSnapshot(null);
            setRetry((value) => value + 1);
          }
          setError(failure.message);
        }
        return null;
      } finally {
        setTimeout(release, 115);
      }
    },
    [base, receive],
  );
  return {
    snapshot,
    status,
    error,
    send,
    retry: () => {
      setStatus("Connecting");
      setRetry((value) => value + 1);
    },
  };
}
