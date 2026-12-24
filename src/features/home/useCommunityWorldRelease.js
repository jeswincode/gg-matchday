import { useEffect, useState } from "react";
import { API_URL } from "../../lib/api";
import {
  communityWorldStatusDelay, isCommunityWorldRevealed,
} from "../../../shared/communityWorldRelease";

export default function useCommunityWorldRelease(active) {
  const [revealed, setRevealed] = useState(null);
  // A server-confirmed release is irreversible for this session. Before that,
  // retry on network recovery/foregrounding, and near the actual server time.
  useEffect(() => {
    if (!active || revealed) return;
    let timer;
    let controller;
    let live = true;
    const sync = async () => {
      clearTimeout(timer);
      controller?.abort();
      if (document.hidden || !navigator.onLine) return;
      const request = new AbortController();
      controller = request;
      let payload = null;
      const timeout = setTimeout(() => request.abort(), 30_000);
      try {
        const response = await fetch(API_URL + "/community-world/status", {
          signal: request.signal, cache: "no-store", credentials: "omit",
        });
        if (response.ok) payload = await response.json();
      } catch { /* a failed request must keep the entrance sealed */ }
      finally { clearTimeout(timeout); }
      if (!live || controller !== request || document.hidden || !navigator.onLine) return;
      if (isCommunityWorldRevealed(payload)) setRevealed(true);
      else {
        setRevealed(false);
        timer = setTimeout(sync, communityWorldStatusDelay(payload));
      }
    };
    sync();
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("online", sync);
    return () => {
      live = false;
      clearTimeout(timer);
      controller?.abort();
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("online", sync);
    };
  }, [active, revealed]);

  return revealed;
}
