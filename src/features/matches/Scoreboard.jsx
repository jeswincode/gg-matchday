import { TeamBadge } from "../ballers/FixtureSchedule";

export function Scoreboard({ match, clubs }) {
  return <div className="mc-score">
    <div><TeamBadge name={match.teamA.label} crest={clubs?.[0]?.logoUrl} side={0} /><strong>{match.teamA.label}</strong></div>
    <b>{match.teamA.score}<span>–</span>{match.teamB.score}</b>
    <div><TeamBadge name={match.teamB.label} crest={clubs?.[1]?.logoUrl} side={1} /><strong>{match.teamB.label}</strong></div>
  </div>;
}
