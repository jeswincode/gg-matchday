export function matchPlayerId(player) {
  return String(player?._id ?? player ?? "");
}

export function matchPerformers(match, players = []) {
  const people = new Map();
  for (const player of [...players, ...(match?.participants || []).map(entry => entry.player),
    ...(match?.events || []).map(entry => entry.player), match?.motmWinner]) {
    if (player?.name) people.set(matchPlayerId(player), player.name);
  }

  function leaders(type) {
    const counts = new Map();
    for (const event of match?.events || []) {
      if (event.type !== type || !event.player) continue;
      const id = matchPlayerId(event.player);
      counts.set(id, (counts.get(id) || 0) + 1);
    }
    const topCount = Math.max(0, ...counts.values());
    return [...counts].filter(([, count]) => count === topCount)
      .map(([id, count]) => ({ id, count, name: people.get(id) || null }))
      .sort((a, b) => (a.name || "").localeCompare(b.name || ""));
  }

  return {
    scorers: leaders("goal"),
    assisters: leaders("assist"),
    winner: match?.votingClosed && match.motmWinner
      ? { id: matchPlayerId(match.motmWinner), name: people.get(matchPlayerId(match.motmWinner)) || null }
      : null,
  };
}
