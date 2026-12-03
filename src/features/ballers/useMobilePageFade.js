import { useCallback, useEffect, useRef, useState } from "react";

export const fadeDuration = { out: 120, blank: 48, in: 160 };

export default function useMobilePageFade(enabled) {
  const [phase, setPhase] = useState(null);
  const pending = useRef(null);

  const cancel = useCallback(() => {
    pending.current = null;
    setPhase(null);
  }, []);

  function fade(commit) {
    if (!enabled || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      commit();
      return;
    }
    if (pending.current) return;
    pending.current = commit;
    setPhase("out");
  }

  useEffect(() => {
    if (!phase) return;
    if (!enabled) {
      const timer = setTimeout(() => { pending.current?.(); cancel(); });
      return () => clearTimeout(timer);
    }
    const timer = setTimeout(() => {
      if (phase === "out") setPhase("blank");
      else if (phase === "blank") {
        const commit = pending.current;
        pending.current = null;
        commit?.();
        setPhase("in");
      } else setPhase(null);
    }, fadeDuration[phase]);
    return () => clearTimeout(timer);
  }, [cancel, enabled, phase]);

  return { phase, fade, cancel };
}
