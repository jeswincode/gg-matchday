import { useSeasonCalendar } from "../../lib/useSeasonCalendar.js";
import { useEffect, useState } from "react";
import { api } from "../../lib/api";
import { createRequestAbortScope } from "../../lib/requestAbortScope.js";
import { upcomingFixtures } from "../clubs/clubPresentation";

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
  const { year } = useSeasonCalendar();
  const [preview, setPreview] = useState(null);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const read = async path => {
      const { signal, dispose } = createRequestAbortScope(controller.signal, 8500);
      try {
        return await api(path, { publicRead: true, signal });
      } finally {
        dispose();
      }
    };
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
  }, [enabled, year]);
  return preview;
}
