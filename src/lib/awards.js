export const awardName=(type,month)=>({player:month?'Player of the Month':'Player of the Year',offensive:month?'Best Offensive Player of the Month':'Best Offensive Player',defensive:month?'Best Defensive Player of the Month':'Best Defensive Player','golden-boot':'Golden Boot','assist-leader':'Assist Leader',clasico:'El Clásico Player of the Season',motm:'Player of the Match'}[type]||type);


// Counts are discrete achievements; ratings retain the shared two-decimal presentation,
// including whole-number rating results. Format by metric, not by value shape.
const countMetrics = new Set(["goals", "assists", "votes", "wins", "cleanSheets"]);
export function formatAwardValue(value, metric) {
  if (!Number.isFinite(value)) return null;
  return countMetrics.has(metric) ? value.toFixed(0) : value.toFixed(2);
}
