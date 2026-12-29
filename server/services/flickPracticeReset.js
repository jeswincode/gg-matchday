import { FLICK_RULES_VERSION } from "../../shared/flickFootball.js";
import { flickRankingEnabled } from "./flickStandings.js";

// Explicitly scoped to Flick only: root and valid community namespaces.
// Never drop collections or touch Inferno, match history, users or other games.
const scoreName = /^(?:community_[a-f0-9]{64}_)?flick_standings$/;
const sessionName = /^(?:community_[a-f0-9]{64}_)?flick_match_sessions$/;
let resetComplete = false;
export function flickPracticeStatus() {
  return { rankingEnabled: flickRankingEnabled(), resetComplete };
}

export async function clearFlickTestingData(db) {
  if (flickRankingEnabled()) return;
  if (!db) throw new Error("Flick reset requires the core database.");
  let standings = 0, sessions = 0;
  const collections = db.listCollections({}, { nameOnly:true, authorizedCollections:true });
  for await (const {name} of collections) {
    if (scoreName.test(name)) standings += (await db.collection(name).deleteMany({})).deletedCount;
    else if (sessionName.test(name)) sessions += (await db.collection(name).deleteMany({ rulesVersion:{$ne:FLICK_RULES_VERSION} })).deletedCount;
  }
  return {standings,sessions};
}

export async function startFlickPracticeReset(db, intervalMs = 60_000) {
  if (flickRankingEnabled()) return null;
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    try {
      const removed = await clearFlickTestingData(db);
      resetComplete = true;
      if (removed?.standings || removed?.sessions) console.log("Flick practice records reset.",removed);
    } catch (error) {
      resetComplete = false;
      console.error("Flick practice cleanup failed.", { errorName:error?.name || "Error" });
    } finally { running = false; }
  };
  await run();
  // Also clear old-version writes from the brief rolling-deployment window.
  const timer = setInterval(()=>void run(),intervalMs);
  timer.unref();
  return timer;
}
