import { useSyncExternalStore } from "react";
import { communitiesPreview, communitiesProduction } from "../../lib/api";

export const ballersEnabled = communitiesPreview || communitiesProduction;
const query = "(max-width: 767px)";

function subscribe(change) {
  if (!ballersEnabled) return () => {};
  const media = window.matchMedia(query);
  media.addEventListener("change", change);
  return () => media.removeEventListener("change", change);
}

export default function useBallersMobile() {
  return useSyncExternalStore(subscribe, () => ballersEnabled && window.matchMedia(query).matches);
}
