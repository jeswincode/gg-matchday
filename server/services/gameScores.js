import GameHighScore from "../models/GameHighScore.js";
import GameRunSession from "../models/GameRunSession.js";
import User from "../models/User.js";

const normalizeEmail = email => String(email || "").trim().toLowerCase();

// The platform admin tests every game without entering the competition.
// Ordinary community owners/managers are still eligible to play ranked.
export function practiceGameEmails() {
  return [...new Set(["jeswincode@gmail.com", normalizeEmail(process.env.ADMIN_EMAIL)].filter(Boolean))];
}

export function isPracticeGameAccount(user) {
  return practiceGameEmails().includes(normalizeEmail(user?.email));
}

export async function practiceGameUserIds() {
  const users = await User.find({ email: { $in: practiceGameEmails() } }).select("_id").lean();
  return users.map(user => user._id);
}

// Remove only this authenticated practice account's old game data in the
// active workspace, including any future game IDs. No other records change.
export async function clearPracticeGameRecords(user) {
  if (!isPracticeGameAccount(user) || !user?._id) return;
  await Promise.all([
    GameHighScore.deleteMany({ userId: user._id }),
    GameRunSession.deleteMany({ userId: user._id }),
  ]);
}

// Reusable game score writer. Every game owns its leaderboard metric and
// verification; this storage layer owns exactly one monotonic score per user
// and game in the currently authorized workspace.
export async function saveGameHighScore({ userId, gameId, score }, model = GameHighScore, users = User) {
  if (!userId || typeof gameId !== "string" || !/^[a-z0-9-]{1,64}$/.test(gameId) ||
      !Number.isSafeInteger(score) || score < 0) throw new Error("Invalid game score");
  // Check the scoped account itself at the persistence boundary so future
  // games cannot accidentally count the platform admin's score either.
  const account = await users.findById(userId).select("email").lean();
  if (!account) throw new Error("Unknown game account");
  if (isPracticeGameAccount(account)) return false;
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
  return true;
}
