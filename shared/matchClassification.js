// Both the editor and the API use the same side rules. Only the API supplies evidence.
export function classifySides(rows) {
  const sides = ["A", "B"].map(side => rows.filter(row => row.team === side));
  const complete = sides.every(side => side.length) && rows.every(row => row.linked && ["A","B"].includes(row.team)) &&
    new Set(rows.map(row => row.player)).size === rows.length;
  const uniform = key => sides.map(side => {
    const values = new Set(side.map(row => row[key]));
    return values.size === 1 ? side[0][key] : null;
  });
  const distinct = pair => complete && pair.every(Boolean) && pair[0] !== pair[1];
  const clubs = uniform("clubId");
  const fans = uniform("affiliation");
  const ambiguous = rows.some(row => row.ambiguous);
  const size = sides.every(side => side.length >= 2 && side.length <= 6);
  const clubMatch = distinct(clubs) && size && !ambiguous;
  const clasico = distinct(fans) && fans.every(side => ["Messi","Ronaldo"].includes(side));
  const labels = clubMatch ? sides.map(side => side[0].clubName) : clasico ? fans.map(f => "Team " + f) : [];
  const reason = !complete ? "Choose linked players for both sides." : ambiguous ? "A contract changed on this date. Check membership before recording." :
    !size ? "Official club sides require 2–6 players each." : !clubMatch ? "No two distinct, uniform club squads on this date." : "";
  return { clubMatch, clasico, ambiguous, labels, reason,
    clubs: clubMatch ? { A: clubs[0], B: clubs[1] } : null, affiliations: clasico ? { A: fans[0], B: fans[1] } : null };
}
