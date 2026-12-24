// Story treatment is derived from the stable server slide ID, not from
// display strings or an inferred player ranking. Old/missing metadata still
// renders the authoritative title, value and detail as a simple story.
export function wrappedStoryKind(id) {
  if (typeof id !== "string") return "standard";
  if (id.startsWith("honour-")) return "honour";
  const kind = {
    season: "season", goals: "goals", players: "players",
    "highest-scoring": "score", "biggest-win": "score",
    "busiest-month": "calendar", standout: "standout", clubs: "clubs", clasico: "rivalry",
    "your-season": "appearances", "your-contributions": "contributions",
    "your-rating": "rating", "your-best": "best-match", "your-partner": "partner", closing: "closing",
  };
  return Object.hasOwn(kind, id) ? kind[id] : "standard";
}

export function wrappedRecord(personal) {
  const items = [personal?.wins, personal?.draws, personal?.losses];
  if (!Number.isInteger(personal?.matches) || personal.matches < 0 ||
    items.some(value => !Number.isInteger(value) || value < 0) ||
    items.reduce((sum, value) => sum + value, 0) !== personal.matches) return null;
  return items.map((value, i) => ({
    label: ["Wins", "Draws", "Losses"][i], value,
    percent: personal.matches > 0 ? value / personal.matches * 100 : 0,
  }));
}

export function wrappedPlayers(count) {
  return Number.isSafeInteger(count) && count >= 0
    ? { markers: Math.min(count, 24), extra: Math.max(count - 24, 0) } : null;
}

export function wrappedRating(value) {
  if (typeof value !== "string" && typeof value !== "number") return null;
  if (typeof value === "string" && !/^\d+(?:\.\d+)?$/.test(value)) return null;
  const rating = Number(value);
  return Number.isFinite(rating) && rating >= 0 && rating <= 10 ? rating / 10 : null;
}
