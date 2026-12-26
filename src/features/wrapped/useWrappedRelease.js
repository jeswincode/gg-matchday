import { useEffect, useState } from "react";
import { api } from "../../lib/api";
import { isWrappedPreview, isWrappedRevealed, latestWrappedYear, wrappedStatusDelay } from "../../../shared/wrappedRelease";

// Do not keep a cross-account/workspace snapshot. The server is the sole clock
// and authority for publication, even if the browser is set to a future year.
export default function useWrappedRelease(active, scope, year = null) {
  const [snapshot, setSnapshot] = useState(null);
  useEffect(() => {
    if (!active || !scope) return;
    let timer;
    let controller;
    let alive = true;
    const sync = async () => {
      clearTimeout(timer);
      controller?.abort();
      if (document.hidden || !navigator.onLine) return;
      const request = new AbortController();
      controller = request;
      let result;
      const timeout = setTimeout(() => request.abort(), 30_000);
      try {
        result = await api(year === null ? "/wrapped" : `/wrapped/archive/${year}`, { cache: "no-store", signal: request.signal });
      } catch {
        // A denied or failed status request cannot reveal any data.
      } finally {
        clearTimeout(timeout);
      }
      if (!alive || controller !== request || document.hidden || !navigator.onLine) return;
      const valid = (year === null ? result?.year === latestWrappedYear(result?.serverNow) : result?.year === year) && (isWrappedRevealed(result) || isWrappedPreview(result)) && Array.isArray(result.slides) && result.slides.length > 0 &&
        result.slides.length <= 20 && result.slides.every(slide =>
          ["community", "personal"].includes(slide?.scope) && ["id", "eyebrow", "title", "value", "detail"].every(key => typeof slide[key] === "string"));
      setSnapshot({ scope, year, data: valid ? result : null });
      // Refresh at the next annual cutoff and revalidate the private grant.
      const delay = isWrappedPreview(result) ? Math.min(120_000, wrappedStatusDelay(result)) : wrappedStatusDelay(result);
      timer = setTimeout(sync, delay);
    };
    sync();
    window.addEventListener("online", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      alive = false;
      clearTimeout(timer);
      controller?.abort();
      window.removeEventListener("online", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [active, scope, year]);

  return snapshot?.scope === scope && snapshot?.year === year ? snapshot?.data || null : null;
}
