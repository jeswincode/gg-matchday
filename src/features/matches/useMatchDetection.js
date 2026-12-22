import { useEffect, useState } from "react";
import { classifySides } from "../../../shared/matchClassification.js";
import { api } from "../../lib/api";

export default function useMatchDetection(date, participants, revision) {
  const [response, setResponse] = useState(null);
  const [attempt, retry] = useState(0);
  const request = JSON.stringify({ date, participants });
  const key = JSON.stringify([request, revision, attempt]);
  const active = date && ["A", "B"].every(team => participants.some(p => p.team === team));
  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const data = await api("/matches/detect", { method: "POST", body: JSON.parse(request), signal: controller.signal });
        if (!controller.signal.aborted) setResponse({ key, version: data.version, ...classifySides(data.evidence) });
      } catch (e) {
        if (!controller.signal.aborted) setResponse({ key, error: e.message });
      }
    }, 140);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [active, key, request]);
  const current = active && response?.key === key ? response : {};
  return { ...current, retry: () => retry(n => n + 1), pending: active && !current.version && !current.error };
}
