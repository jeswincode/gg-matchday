import { seasonYear, seasonMonth, isClosedPeriod } from "../../shared/seasonCalendar.js";
import Player from '../models/Player.js';
import Match from '../models/Match.js';
import Award from '../models/Award.js';
import Achievement from '../models/Achievement.js';
import {buildStatistics,milestoneRules,selectAwards} from './statistics.js';
import {workspaceId} from '../config/workspaceModels.js';
const tasks = new Map();

// Shared, idempotent finalization used by scheduled rollovers and the first
// authenticated Wrapped request after the cutoff. Never overwrite an honour
// already finalized by the scheduler (including an award from a cold start).
export async function finalizePeriodAwards(players, matches, period, now = new Date()) {
 if (!isClosedPeriod(period.year, period.month, now)) return;
 for (const a of selectAwards(players, matches, period)) {
  const key = `${a.type}:${a.year}:${a.month || 0}`;
  try {
   await Award.updateOne({key}, {$setOnInsert:{...a,key}}, {upsert:true});
  } catch (error) {
   if (error?.code !== 11000 || !await Award.exists({key})) throw error;
  }
 }
}
export function syncHistory(){
 const scope=workspaceId();
 if(tasks.has(scope))return tasks.get(scope);
 const pending=(async()=>{
 const [players,matches]=await Promise.all([Player.find().lean(),Match.find().lean()]);
 const ops=[];
 for(const s of buildStatistics(players,matches)) for(const [key,levels] of Object.entries(milestoneRules)) for(const threshold of levels) if(s[key]>=threshold)ops.push({updateOne:{filter:{player:s.playerId,key:`${key}:${threshold}`},update:{$setOnInsert:{player:s.playerId,key:`${key}:${threshold}`,label:`${threshold} ${key==='cleanSheets'?'clean sheets':key}`}},upsert:true}});
 if(ops.length)await Achievement.bulkWrite(ops,{ordered:false});
 const now=new Date(),currentYear=seasonYear(now),currentMonth=seasonMonth(now),periods=new Map();
 // Only write closed periods; never remove previously finalized honours.
 for(const m of matches){const d=new Date(m.date),y=seasonYear(d),mo=seasonMonth(d);if(y<currentYear)periods.set(`${y}`,{year:y});if(y<currentYear||(y===currentYear&&mo<currentMonth))periods.set(`${y}-${mo}`,{year:y,month:mo});}
 for(const period of periods.values())await finalizePeriodAwards(players,matches,period,now);
 })().finally(()=>{tasks.delete(scope);});
 tasks.set(scope,pending);
 return pending;
}
export function scheduleHistory(){syncHistory().catch(()=>console.error('Historical recognition could not be refreshed.'));}
