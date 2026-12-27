import { TeamBadge } from "../ballers/FixtureSchedule";

const digits = {
  0: [31, 17, 17, 17, 17, 17, 31], 1: [4, 12, 4, 4, 4, 4, 14],
  2: [31, 1, 1, 31, 16, 16, 31], 3: [31, 1, 1, 15, 1, 1, 31],
  4: [17, 17, 17, 31, 1, 1, 1], 5: [31, 16, 16, 31, 1, 1, 31],
  6: [31, 16, 16, 31, 17, 17, 31], 7: [31, 1, 2, 4, 4, 8, 8],
  8: [31, 17, 17, 31, 17, 17, 31], 9: [31, 17, 17, 31, 1, 1, 31],
  "–": [0, 0, 0, 31, 0, 0, 0],
};

function PixelScore({ home, away }) {
  const score = `${home}–${away}`;
  const blocks = [...score].flatMap((digit, index) => (digits[digit] || []).flatMap((row, y) =>
    Array.from({ length: 5 }, (_, x) => row & (16 >> x) ? `M${index * 7 + x} ${y}h1v1h-1z` : "")));
  const width = score.length * 7 - 2;
  return <b className="mc-pixel-score">
    <span className="sr-only">{home}–{away}</span>
    <svg width={width * 5} height="35" viewBox={`0 0 ${width} 7`} aria-hidden="true" shapeRendering="crispEdges">
      <path d={blocks.join("")} fill="currentColor" />
    </svg>
  </b>;
}

export function Scoreboard({ match, clubs, pixel = false }) {
  return <div className={`mc-score${pixel ? " mc-score--pixel" : ""}`}>
    <div>{(!pixel || clubs) && <TeamBadge name={match.teamA.label} crest={clubs?.[0]?.logoUrl} side={0} />}<strong>{match.teamA.label}</strong></div>
    {pixel ? <PixelScore home={match.teamA.score} away={match.teamB.score} /> : <b>{match.teamA.score}<span>–</span>{match.teamB.score}</b>}
    <div>{(!pixel || clubs) && <TeamBadge name={match.teamB.label} crest={clubs?.[1]?.logoUrl} side={1} />}<strong>{match.teamB.label}</strong></div>
  </div>;
}
