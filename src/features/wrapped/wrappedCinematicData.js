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

export function isCinematicWrapped(data) {
  const chapters = data?.chapters;
  const keepsake = data?.keepsake;
  if (!Array.isArray(chapters) || !chapters.length || chapters.length > 24 ||
      !Array.isArray(keepsake) || keepsake.length < 2 || keepsake.length > 20) return false;
  const ids = new Set();
  for (const chapter of chapters) {
    if (!str(chapter?.id) || chapter.id === "opening" || ids.has(chapter.id) ||
      !str(chapter.title) || !str(chapter.kind) || !scope(chapter.scope) ||
      !Array.isArray(chapter.beats) || !chapter.beats.length || chapter.beats.length > 20) return false;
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
