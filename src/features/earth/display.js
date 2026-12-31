import { useEffect, useState } from "react";
import { authenticatedFetch, matchdayApiBase } from "../../lib/api";
import { awardName } from "../../lib/awards";
export function useDisplay(path, revision) {
  const [result, set] = useState(null);
  useEffect(() => {
    if (!path) return;
    const request = new AbortController();
    authenticatedFetch(matchdayApiBase() + path, { signal: request.signal, cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw Error();
        const data = await response.json();
        if (!request.signal.aborted) set({ path, revision, data });
      })
      .catch(() => {
        if (!request.signal.aborted) set({ path, revision, error: true });
      });
    return () => request.abort();
  }, [path, revision]);
  return result?.path === path && result.revision === revision ? result : {};
}

export function honours(id, data, playerId) {
  if (!data) return [];
  if (id === "records")
    return data.records
      .filter((r) => r.player)
      .map((r) => r.player.name + " · " + r.key + " " + r.player[r.key]);
  return data.awards
    .filter(
      (a) =>
        a.year &&
        a.playerName &&
        (id === "personal"
          ? String(a.player) === String(playerId)
          : id === "motm"
            ? a.type === "motm"
            : id === "archive" || (a.type !== "motm" && (id === "monthly" ? a.month : !a.month))),
    )
    .map((a) =>
      [
        a.month ? String(a.month).padStart(2, "0") + "/" + a.year : a.year,
        awardName(a.type, a.month),
        a.playerName,
      ].join(" · "),
    );
}
