const row=(labels,y)=>labels.map((position,i)=>({position,x:((i+1)/(labels.length+1))*100,y}));
export const formations={
 '4-3-3':[...row(['LW','ST','RW'],13),...row(['CM','CM'],38),...row(['CDM'],57),...row(['LB','CB','CB','RB'],75),...row(['GK'],94)],
 '4-4-2':[...row(['ST','ST'],13),...row(['LM','CM','CM','RM'],44),...row(['LB','CB','CB','RB'],75),...row(['GK'],94)],
 '4-2-3-1':[...row(['ST'],10),...row(['LM','CAM','RM'],31),...row(['CDM','CDM'],54),...row(['LB','CB','CB','RB'],76),...row(['GK'],94)],
 '4-2-4':[...row(['LW','ST','ST','RW'],13),...row(['CM','CM'],46),...row(['LB','CB','CB','RB'],75),...row(['GK'],94)],
 '3-5-2':[...row(['ST','ST'],12),...row(['CAM'],33),...row(['LM','CM','CM','RM'],54),...row(['CB','CB','CB'],77),...row(['GK'],94)],
 '3-4-3':[...row(['LW','ST','RW'],13),...row(['LM','CM','CM','RM'],46),...row(['CB','CB','CB'],77),...row(['GK'],94)],
 '4-1-4-1':[...row(['ST'],10),...row(['LM','CM','CM','RM'],32),...row(['CDM'],55),...row(['LB','CB','CB','RB'],76),...row(['GK'],94)]
};
const positionNames = {
  goalkeeper: 'GK', keeper: 'GK', 'centre back': 'CB', 'center back': 'CB', 'central defender': 'CB',
  'left back': 'LB', 'right back': 'RB', 'left wing back': 'LB', 'right wing back': 'RB', lwb: 'LB', rwb: 'RB',
  'defensive midfielder': 'CDM', 'central defensive midfielder': 'CDM',
  'central midfielder': 'CM', 'centre midfielder': 'CM', 'center midfielder': 'CM',
  'attacking midfielder': 'CAM', 'central attacking midfielder': 'CAM',
  'left midfielder': 'LM', 'right midfielder': 'RM', 'left attacking midfielder': 'LM', 'right attacking midfielder': 'RM',
  'left wing': 'LW', 'left winger': 'LW', 'right wing': 'RW', 'right winger': 'RW',
  striker: 'ST', 'centre forward striker': 'ST', 'center forward striker': 'ST', 'centre forward': 'ST', 'center forward': 'ST', cf: 'ST',
};
const positionCodes = new Set(Object.values(formations).flatMap(slots => slots.map(slot => slot.position)));

export function lineupPositions(player) {
  const normalize = values => [...new Set(values.map(value => {
    const name = String(value ?? '').trim().toLowerCase().replace(/[-_]+/g, ' ').replace(/\s+/g, ' ');
    const code = name.toUpperCase();
    return Object.hasOwn(positionNames, name) ? positionNames[name] : positionCodes.has(code) ? code : null;
  }).filter(Boolean))];
  const preferred = normalize(player.preferredPositions || []);
  return preferred.length ? preferred : normalize([player.position]);
}

// Maximum-weight assignment over 11 slots: fit is mandatory; fill count then performance.
export function selectSquad(players, statistics, formation) {
  const slots = formations[formation] || formations["4-3-3"];
  const ratings = new Map(statistics.map(s => [String(s.playerId), s.ggRating]));
  const unique = new Map();
  for (const player of players) {
    if (player?._id && !unique.has(String(player._id))) unique.set(String(player._id), player);
  }

  // One best assignment per occupied-slot mask. Read only the previous round
  // so a player with multiple preferred positions cannot be selected twice.
  const roster = [...unique.values()];
  let states = new Map([[0, { score: 0, assignments: [] }]]);
  for (const player of [...roster].sort((a, b) => String(a._id).localeCompare(String(b._id)))) {
    const eligible = slots.flatMap(({ position }, i) => player.preferredPositions?.includes(position) ? [i] : []);
    if (!eligible.length) continue;
    const next = new Map(states);
    for (const [mask, state] of states) {
      const score = state.score + 100 + (ratings.get(String(player._id)) ?? 0);
      for (const slot of eligible) {
        const newMask = mask | (1 << slot);
        if (newMask === mask || next.get(newMask)?.score >= score) continue;
        next.set(newMask, { score, assignments: [...state.assignments, { player, slot, ...slots[slot] }] });
      }
    }
    states = next;
  }

  let best = states.get(0);
  for (const state of states.values()) if (state.score > best.score) best = state;
  const chosen = new Set(best.assignments.map(a => String(a.player._id)));
  return { starting: best.assignments, bench: roster.filter(p => !chosen.has(String(p._id))), slots };
}
