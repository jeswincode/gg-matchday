import { useEffect, useState } from "react";
import { nextSeasonMidnight, seasonYear, seasonMonth } from "../../shared/seasonCalendar.js";

export function useSeasonCalendar() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer;
    function refresh() {
      const current = new Date();
      setNow(current);
      clearTimeout(timer);
      timer = setTimeout(refresh, Math.max(10, +nextSeasonMidnight(current) - +current + 10));
    }
    refresh();
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  return { now, year: seasonYear(now), month: seasonMonth(now) };
}
