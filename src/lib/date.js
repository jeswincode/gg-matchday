// Match dates are stored and grouped by their UTC calendar day.
export function matchDateKey(value) {
  if (value == null || value === "") return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString().slice(0, 10);
}

export function formatDate(value){
  if(!value) return "—";
  return new Date(value).toLocaleDateString(undefined,{day:"numeric",month:"short",year:"numeric"});
}
