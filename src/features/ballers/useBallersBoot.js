import { useEffect, useState } from "react";
import { API_URL, api } from "../../lib/api";
import { upcomingFixtures } from "../clubs/clubPresentation";

const healthAttempts = [0, 1000, 2500, 5000];

function wait(delay, controller) {
  return new Promise(resolve => {
    const finish = () => {
      window.clearTimeout(timer);
      controller.signal.removeEventListener("abort", finish);
      resolve();
    };
    const timer = window.setTimeout(finish, delay);
    controller.signal.addEventListener("abort", finish, { once: true });
  });
}

export function useBallersBoot(attempt) {
  const [result, setResult] = useState(null);
  useEffect(() => {
    const controller = new AbortController();

    async function check() {
      for (const delay of healthAttempts) {
        if (delay) await wait(delay, controller);
        if (controller.signal.aborted) return;
        try {
          const response = await fetch(API_URL + "/health", {
            cache: "no-store",
            signal: AbortSignal.any([controller.signal, AbortSignal.timeout(9000)]),
          });
          const health = await response.json();
          if (response.ok && health.communities && health.database === "connected" && health.clubsDatabase === "connected") {
            if (!controller.signal.aborted) setResult({ attempt, ready: true });
            return;
          }
        } catch {
          // Render can take several seconds to accept the first request.
        }
      }
      if (!controller.signal.aborted) setResult({ attempt, error: "Ballers is taking longer to connect. Try again in a moment." });
    }

    void check();
    return () => controller.abort();
  }, [attempt]);
  return result?.attempt === attempt ? result : null;
}

export function useBallersScenePaint(key) {
  const [painted, setPainted] = useState(null);
  useEffect(() => {
    if (!key) return;
    let nextFrame;
    // Give the mounted destination a paint under the loader before revealing it.
    const frame = requestAnimationFrame(() => {
      nextFrame = requestAnimationFrame(() => setPainted(key));
    });
    return () => {
      cancelAnimationFrame(frame);
      if (nextFrame) cancelAnimationFrame(nextFrame);
    };
  }, [key]);
  return Boolean(key && painted === key);
}


export function useBallersPreview(enabled) {
  const [preview, setPreview] = useState(null);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const read = path => api(path, {
      publicRead: true,
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8500)]),
    });
    const year = new Date().getUTCFullYear();
    function receive(name, path, map) {
      function update(result) {
        if (!controller.signal.aborted) setPreview(current => ({ ...current, [name]: result }));
      }
      void read(path).then(data => update({ value: map(data) })).catch(() => update({ unavailable: true }));
    }

    receive("result", "/matches?page=1&limit=1", data => data?.[0]);
    receive("fixture", "/clubs/matches", data => upcomingFixtures(data)[0]);
    receive("leader", "/stats/leaderboard?year=" + year, data =>
      data?.leaderboard?.find(player => player.rank && player.ggRating != null));
    return () => controller.abort();
  }, [enabled]);
  return preview;
}
