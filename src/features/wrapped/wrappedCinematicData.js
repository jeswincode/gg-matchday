// New clients can still open a legacy response while deployments roll out.
// The server remains the sole release/preview authority; reject malformed
// cinematic structures rather than breaking a member's existing recap.
const str = value => typeof value === "string";
const optionalString = value => value === undefined || str(value);
const optionalBoolean = value => value === undefined || typeof value === "boolean";
const validItem = item => str(item?.label) && str(item?.value) && optionalString(item.detail) &&
  optionalString(item.personal) && optionalBoolean(item.mine) &&
  (item.rank === undefined || Number.isInteger(item.rank) && item.rank > 0);
const validPersonal = p => str(p?.label) && str(p?.value) && optionalString(p.detail);
const scope = value => ["community", "personal"].includes(value);

export function isCinematicWrapped(data, { editorial = false } = {}) {
  const chapters = data?.chapters;
  const keepsake = data?.keepsake;
  if (!Array.isArray(chapters) || !chapters.length || chapters.length > 24 ||
      !Array.isArray(keepsake) || keepsake.length < 2 || keepsake.length > 20) return false;
  const ids = new Set();
  for (const chapter of chapters) {
    if (!str(chapter?.id) || chapter.id === "opening" || ids.has(chapter.id) ||
      !str(chapter.title) || !str(chapter.kind) || !scope(chapter.scope) ||
      !Array.isArray(chapter.beats) || !chapter.beats.length || chapter.beats.length > (editorial && chapter.id === "sweeps" && Array.isArray(data.model?.sweepPlayers)
        ? Math.max(20, data.model.sweepPlayers.length + 6) : 20)) return false;
    ids.add(chapter.id);
    for (const beat of chapter.beats) {
      if (!beat || !["eyebrow", "headline", "value", "detail", "tone", "style"].every(key => optionalString(beat[key])) ||
        !(beat.headline || beat.value || beat.detail || beat.items?.length)) return false;
      if (beat.items !== undefined && (!Array.isArray(beat.items) || beat.items.length > 20 || beat.items.some(item => !validItem(item)))) return false;
      if (beat.personal !== undefined && !validPersonal(beat.personal)) return false;
      if (!optionalBoolean(beat.inline) || (beat.inline && (!beat.groups?.length || !str(beat.value)))) return false;
      if (beat.groups !== undefined && ((!beat.inline && beat.style !== "list") || !Array.isArray(beat.groups) || !beat.groups.length || beat.groups.length > 12 ||
        beat.groups.some(group => !str(group?.label) || !Array.isArray(group.rows) || !group.rows.length || group.rows.some(row => !validItem(row))))) return false;
    }
  }
  const faceSet = new Set();
  const byId = new Map(chapters.map(chapter => [chapter.id, chapter]));
  for (const face of keepsake) {
    if (!Number.isInteger(face?.faceIndex) || face.faceIndex < 0 || face.faceIndex > 19 ||
      faceSet.has(face.faceIndex) || !["title","value","detail","eyebrow"].every(key => str(face[key])) || !scope(face.scope)) return false;
    if (face.faceIndex === 0 ? face.chapterId !== "opening" : !ids.has(face.chapterId)) return false;
    if (face.beatIndex !== undefined && (!Number.isInteger(face.beatIndex) || face.beatIndex < 0 ||
      face.beatIndex >= (byId.get(face.chapterId)?.beats.length ?? 1))) return false;
    faceSet.add(face.faceIndex);
  }
  return faceSet.has(0) && keepsake.some(face => face.faceIndex === 19 && face.chapterId === chapters.at(-1).id) &&
    [...ids].every(id => keepsake.some(face => face.chapterId === id));
}

const editorialKeys=new Set(["attendance","days","impact","rhythm","matchday","thriller","margin","tight","shutouts","rare","rare-player","fingerprint","season-impact","hat","scoring-streak","winning-streak","scoring-dates","winning-dates","rivalry-matches","results","performance","potm","opponent","duo","rivalry","board","identity"]);
const editorialKinds=new Set(["pitch","ribbon","tunnel","duo","season"]);
const validNumber=n=>Number.isFinite(n)&&n>=0;
const validRecordRow=r=>str(r?.name)&&validNumber(r.n)&&Number.isInteger(r.rank)&&r.rank>0&&typeof r.mine==="boolean";
const validStreakRow=r=>validRecordRow(r)&&Number.isInteger(r.n)&&r.n>0&&str(r.from)&&str(r.to)&&typeof r.active==="boolean";
const nullableNumber=n=>n===null||validNumber(n);
const fingerprintKeys=["goals","assists","offensive","defensive","wins","attendance"];
const validFingerprint=f=>Array.isArray(f?.axes)&&f.axes.length===6&&f.axes.every((a,i)=>
  a.key===fingerprintKeys[i]&&str(a.label)&&["rate","rating","percent"].includes(a.unit)&&validNumber(a.scale)&&a.scale>0&&
  nullableNumber(a.value)&&nullableNumber(a.mean)&&(a.value===null||a.value<=a.scale+1e-8)&&(a.mean===null||a.mean<=a.scale+1e-8))&&
  (f.edge===null||fingerprintKeys.includes(f.edge));
const validImpact=rows=>Array.isArray(rows)&&rows.length===4&&rows.every((r,i)=>
  r.key===["matches","goals","assists","clean-sheets"][i]&&str(r.label)&&validNumber(r.total)&&nullableNumber(r.own)&&
  (r.own===null||r.own<=r.total));
const validMatchRow=r=>str(r?.id)&&str(r.date)&&str(r.name)&&str(r.teamA)&&str(r.teamB)&&validNumber(r.a)&&validNumber(r.b)&&typeof r.played==="boolean"&&[null,"W","L","D"].includes(r.result)&&validNumber(r.goals)&&validNumber(r.assists);
export function isEditorialWrapped(data) {
  if(!data?.editorial||!data.community||!isCinematicWrapped(data.editorial,{editorial:true}))return false;
  const {model,chapters}=data.editorial;
  if(!model||!model.rankings||!model.matchSets||!model.podiums||!model.rivalry||!Array.isArray(model.ownResults)||!model.ownResults.every(validMatchRow)||!Array.isArray(model.opponents))return false;
  for(const key of ["matches","wins","goals","assists","perfect","cleanSheets","potm"])if(!Array.isArray(model.rankings[key])||!model.rankings[key].every(validRecordRow))return false;
  for(const key of ["peak","highest","biggest","tight","shutouts"])if(!Array.isArray(model.matchSets[key])||!model.matchSets[key].every(validMatchRow))return false;
  if(!validNumber(model.ownDays)||!validNumber(model.rivalry.clasico)||!validNumber(model.rivalry.club)||!Array.isArray(model.highRatingHolders)||!model.highRatingHolders.every(str))return false;
  for(const row of model.opponents)if(!str(row.name)||!["n","w","l","d"].every(k=>validNumber(row[k])))return false;
  for(const p of Object.values(model.podiums))if(!Array.isArray(p?.rows)||p.rows.length>4||p.rows.some(row=>!str(row.name)||!validNumber(row.value)||!Number.isInteger(row.rank)||row.rank<1||typeof row.mine!=="boolean"))return false;
  // Validate the complete player evidence once, not once per reveal.
  const sweepPlayers=model.sweepPlayers;
  if(sweepPlayers!==undefined&&(!Array.isArray(sweepPlayers)||!sweepPlayers.every(row=>str(row.name)&&Number.isInteger(row.count)&&row.count>0&&typeof row.mine==="boolean"&&
    Array.isArray(row.matches)&&row.matches.length===row.count&&row.matches.every(validMatchRow))))return false;
  for(const chapter of chapters)for(const beat of chapter.beats)if(beat.editorial) {
    const e=beat.editorial;
    if(!editorialKeys.has(e.key)||!["question","answer"].includes(e.phase)||!editorialKinds.has(e.kind)||!validNumber(e.holdMs)||e.holdMs<2000||e.holdMs>12000||!optionalBoolean(e.interactive)||!optionalBoolean(e.replayThrough))return false;
    if(e.key==="season-impact"&&!validImpact(model.seasonImpact))return false;
    if(e.key==="fingerprint"&&(!data.personal?.matches||!validFingerprint(model.fingerprint)))return false;
    if(e.key==="rare-player"&&(!Number.isInteger(e.playerIndex)||e.playerIndex<0||!sweepPlayers?.[e.playerIndex]))return false;
    if(e.key==="rhythm"&&!Array.isArray(model.month?.items))return false;
    if(e.key==="hat"&&!model.hat?.groups?.[0]?.rows?.length)return false;
    if(e.key==="scoring-streak"&&!model.scoring?.groups?.[0]?.rows?.length)return false;
    if(e.key==="winning-streak"&&!model.winning?.groups?.[0]?.rows?.length)return false;
    if(e.key==="scoring-dates"||e.key==="winning-dates") {
      const key=e.key==="scoring-dates"?"scoring":"winning",rows=model.streakTimelines?.[key],ranking=model[key]?.groups?.[0]?.rows;
      if(!Array.isArray(rows)||!rows.length||!rows.every(validStreakRow)||rows.length!==ranking?.length||
        rows.some((r,i)=>r.name!==ranking[i].label||r.n!==Number(ranking[i].value)||r.rank!==ranking[i].rank||r.mine!==ranking[i].mine))return false;
    }
    if(e.key==="rivalry-matches"&&["clasico","club"].some((key)=>!Array.isArray(model.matchSets[key])||
      !model.matchSets[key].every(validMatchRow)||model.matchSets[key].length!==data.community[key==="clasico"?"clasicoMatches":"clubMatches"]))return false;
    if(e.key==="opponent"&&!model.opponents.length)return false;
    if(e.key==="duo"&&!data.personal?.bestTeammate)return false;
    if(e.key==="potm"&&!model.rankings.potm.length)return false;
    if(e.key==="performance"&&(!validNumber(model.highRating)||model.highRating>10))return false;
    if(e.key==="board"&&(!Array.isArray(data.community.awards)||!data.community.awards.length))return false;
  }else if(chapter.id!=="honours"||beat.style==="list")return false;
  return true;
}
