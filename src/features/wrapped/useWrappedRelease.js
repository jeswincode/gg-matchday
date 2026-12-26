import { useEffect, useState } from "react";
import { api } from "../../lib/api";
import { isWrappedPreview, isWrappedRevealed, latestWrappedYear, wrappedReleaseAt, wrappedStatusDelay } from "../../../shared/wrappedRelease";

export const wrappedPath = year => year === null ? "/wrapped" : `/wrapped/archive/${year}`;
const validYear = (result, year) => year === null ? result?.year === latestWrappedYear(result?.serverNow) : result?.year === year;
const authorizedEdition = (result, year) => validYear(result, year) && (isWrappedRevealed(result) || isWrappedPreview(result));
export function validWrappedRecap(result, year) {
  return authorizedEdition(result, year) && Array.isArray(result.slides) && result.slides.length > 0 &&
    result.slides.length <= 20 && result.slides.every(slide =>
      ["community", "personal"].includes(slide?.scope) && ["id", "eyebrow", "title", "value", "detail"].every(key => typeof slide[key] === "string"));
}

// Only release metadata is held in memory for the active account/workspace.
// The server is the sole clock and publication authority.
export default function useWrappedRelease(active, scope, year = null) {
  const [status, setStatus] = useState(null);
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
        result = await api(wrappedPath(year) + "?availability=1", { cache: "no-store", signal: request.signal });
      } catch {
        // A denied or failed status request cannot reveal any data.
      } finally {
        clearTimeout(timeout);
      }
      if (!alive || controller !== request || document.hidden || !navigator.onLine) return;
      // An older server can return the full recap instead; accept that only
      // when valid, but keep no story in this release-status state.
      const valid = authorizedEdition(result, year) && (result.availability === true || validWrappedRecap(result, year));
      const data = valid ? {
        year: result.year, revealed: result.revealed, preview: result.preview,
        releaseAt: result.releaseAt, serverNow: result.serverNow,
        availableYears: result.availableYears,
        archiveSupported: result.availability === true,
      } : null;
      const locked = validYear(result, year) && result?.revealed === false &&
        result.releaseAt === wrappedReleaseAt(result.year) && Number.isFinite(result.serverNow) && result.serverNow < result.releaseAt;
      setStatus({ scope, year, data, kind: valid ? "ready" : locked ? "locked" : "unavailable" });
      // Refresh at the next annual cutoff and revalidate the private grant.
      const advertisesPreview = Array.isArray(data?.availableYears) && data.availableYears.some(edition => edition > data.year);
      const delay = isWrappedPreview(result) || advertisesPreview ? Math.min(120_000, wrappedStatusDelay(result)) : wrappedStatusDelay(result);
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

  return status?.scope === scope && status?.year === year ? status : { data: null, kind: "loading" };
}
