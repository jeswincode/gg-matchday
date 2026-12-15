import {hasDefensivePerformance,hasRating} from './ratings/index.js';
import {normalizePerformanceCodes} from './ratings/match.js';
import {id} from './statistics.js';
export const positions=['GK','CB','LB','RB','LWB','RWB','CDM','CM','CAM','LM','RM','LW','RW','ST','CF'];

export const primaryPositionAliases={
 GK:['gk','goalkeeper'],
 CB:['cb','centre back','center back','central defender'],
 LB:['lb','left back'],
 RB:['rb','right back'],
 LWB:['lwb','left wing back'],
 RWB:['rwb','right wing back'],
 CDM:['cdm','defensive midfielder','central defensive midfielder'],
 CM:['cm','central midfielder'],
 CAM:['cam','attacking midfielder','central attacking midfielder'],
 LM:['lm','left midfielder','left attacking midfielder'],
 RM:['rm','right midfielder','right attacking midfielder'],
 LW:['lw','left wing','left winger'],
 RW:['rw','right wing','right winger'],
 ST:['st','striker','centre forward striker','center forward striker'],
 CF:['cf','centre forward','center forward']
};

const primaryPositionLookup=Object.entries(primaryPositionAliases).reduce((lookup,[code,aliases])=>{
 for(const alias of aliases) lookup[alias]=code;
 return lookup;
},{});

export function primaryPositionCode(value){
 if(typeof value!=='string') return '';
 const normalized=value.trim().toLowerCase().replace(/\s+/g,' ');
 return primaryPositionLookup[normalized]||'';
}

export function validatePlayerProfileUpdate({preferredFoot,dateOfBirth}={}){
 if(!['Left','Right','Both',''].includes(preferredFoot??''))throw new Error('Preferred foot is invalid.');
 if(dateOfBirth!==''&&dateOfBirth!==null&&dateOfBirth!==undefined){
  const parsedDate=new Date(dateOfBirth);
  if(Number.isNaN(parsedDate.getTime()))throw new Error('Date of birth is invalid.');
 }
 return true;
}


export function preservesLegacyStoredScore(body, previous) {
  if (!previous || (previous.events || []).length > 0) return false;
  if ((previous.participants || []).some(participant => Number(participant.ownGoals || 0) > 0)) return false;
  if ((body.events || []).length > 0) return false;
  if ((body.participants || []).some(participant => Number(participant.ownGoals || 0) > 0)) return false;
  const previousParticipants = previous.participants || [];
  const nextParticipants = body.participants || [];
  if (previousParticipants.length !== nextParticipants.length) return false;
  return nextParticipants.every(participant => {
    const prior = previousParticipants.find(item => id(item.player) === id(participant.player));
    return Boolean(prior && prior.team === participant.team);
  });
}

export function prepareMatch(body,previous=null){
 if(!body||!Array.isArray(body.participants)||!Array.isArray(body.events)||body.participants.length>100||body.events.length>1000)throw new Error('Invalid match performance data.');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(body.date||'')||Number.isNaN(new Date(body.date).getTime())||new Date(body.date).toISOString().slice(0,10)!==body.date)throw new Error('Choose a valid match date.');
 if(!body.participants.some(p=>p.team==='A')||!body.participants.some(p=>p.team==='B'))throw new Error('Assign at least one player to each side.');
 for(const p of body.participants){
  const old=previous?.participants.find(v=>id(v.player)===id(p.player));
  const hasCodes=Array.isArray(p.performanceCodes);
  const oldIsGG=old?.ratingSystem==="gg-v3";
  const isNewMatch=!previous;
  if(isNewMatch||oldIsGG||hasCodes){
   if(!hasCodes)throw new Error('Choose performance codes for every participating player.');
   p.performanceCodes=normalizePerformanceCodes(p.performanceCodes);
   p.ratingSystem='gg-v3';
   p.rating=null;
   p.defensivePerformance=null;
  }else{
   if(Array.isArray(old?.performanceCodes))p.performanceCodes=old.performanceCodes;else delete p.performanceCodes;
   p.ratingSystem='legacy';
   if(!hasRating(p.rating)&&!(old&&!hasRating(old.rating)&&(p.rating===null||p.rating===undefined)))throw new Error('Enter a rating from 0 to 10 for every participating player.');
   const missingDefense=p.defensivePerformance===null||p.defensivePerformance===undefined||p.defensivePerformance==='';
   if(!hasDefensivePerformance(p.defensivePerformance)&&!(old&&!hasDefensivePerformance(old.defensivePerformance)&&missingDefense))throw new Error('Enter a defensive performance score from 0 to 10 for every participating player.');
   if(hasDefensivePerformance(p.defensivePerformance))p.defensivePerformance=Number(p.defensivePerformance);else p.defensivePerformance=null;
  }
  const ownGoals=Number(p.ownGoals??0);
  if(!Number.isInteger(ownGoals)||ownGoals<0||ownGoals>20)throw new Error('Own goals must be whole numbers from 0 to 20.');
  p.ownGoals=ownGoals;
 }
 const side=new Map(body.participants.map(p=>[id(p.player),p.team]));
 const score=t=>body.events.filter(e=>e.type==='goal'&&side.get(id(e.player))===t).length;
 const preserveLegacyScore=preservesLegacyStoredScore(body,previous);
 body.teamA={label:String(body.teamA?.label||'Team A').trim(),score:preserveLegacyScore?Number(previous.teamA?.score||0):score('A')};body.teamB={label:String(body.teamB?.label||'Team B').trim(),score:preserveLegacyScore?Number(previous.teamB?.score||0):score('B')};
 return body;
}
export function validatePreferences(input,player){
 const out={};
 if(Object.hasOwn(input,'preferredPositions')){if(!Array.isArray(input.preferredPositions)||input.preferredPositions.length>positions.length||input.preferredPositions.some(p=>!positions.includes(p)))throw new Error('Choose valid preferred positions.');out.preferredPositions=[...new Set(input.preferredPositions)];}
 if(Object.hasOwn(input,'clasicoSide')){if(!['','Messi','Ronaldo'].includes(input.clasicoSide))throw new Error('Choose Messi or Ronaldo.');if(player.clasicoSide&&input.clasicoSide!==player.clasicoSide)throw new Error('Your approved El Clásico side is permanent.');out.clasicoSide=input.clasicoSide;}
 return out;
}
export function chatMonth(now=new Date()){return new Intl.DateTimeFormat('en-CA',{timeZone:process.env.APP_TIMEZONE||'Asia/Kolkata',year:'numeric',month:'2-digit'}).format(now);}
export function messageText(value) {
  const text = typeof value === "string" ? value.trim() : "";
  const hasControl = Array.from(text).some(character => {
    const code = character.charCodeAt(0);
    return (code < 32 && !["\t", "\n", "\r"].includes(character)) || (code >= 127 && code <= 159);
  });
  if (!text || text.length > 500 || hasControl) throw new Error("Write a message between 1 and 500 characters.");
  return text;
}
