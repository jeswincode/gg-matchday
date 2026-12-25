import GameHighScore from "../models/GameHighScore.js";

// Reusable game score writer. Every game owns its leaderboard metric and
// verification; this storage layer owns exactly one monotonic score per user
// and game in the currently authorized workspace.
export async function saveGameHighScore({ userId, gameId, score }, model = GameHighScore) {
  if (!userId || typeof gameId !== "string" || !/^[a-z0-9-]{1,64}$/.test(gameId) ||
      !Number.isSafeInteger(score) || score < 0) throw new Error("Invalid game score");
  const filter = { userId, gameId };
  const update = { $max: { score } };
  try {
    await model.updateOne(filter, update, { upsert: true });
  } catch (error) {
    if (error?.code !== 11000) throw error;
    // Two first runs may race the unique user/game index. The second attempt
    // still atomically keeps the higher score, with no extra record.
    await model.updateOne(filter, update);
  }
}
