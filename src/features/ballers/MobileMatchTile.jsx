import { formatDate } from "../../lib/date";

import { TeamBadge } from "./FixtureSchedule";

export default function MobileMatchTile({ match, clubs, onOpen, onEdit, onDelete }) {
  const { teamA, teamB } = match;
  return <article className="ballers-match-tile">
    <button type="button" className="ballers-tile-open" onClick={onOpen}>
      <span className="ballers-tile-meta">
        <TeamBadge name={teamA.label} crest={clubs?.[0]?.logoUrl || teamA.logoUrl} side={0} />
        <TeamBadge name={teamB.label} crest={clubs?.[1]?.logoUrl || teamB.logoUrl} side={1} />
        <span><time dateTime={match.date}>{formatDate(match.date)}</time><small>{match.name}</small></span>
      </span>
      <span className="ballers-tile-result">
        <strong className="ballers-tile-score" aria-label={`Final score ${teamA.score} to ${teamB.score}`}>{teamA.score}<span>:</span>{teamB.score}</strong>
        <span>{teamA.label}</span><span>{teamB.label}</span>
      </span>
    </button>
    {onEdit && <div className="ballers-tile-actions">
      <button type="button" onClick={onEdit}>Edit</button>
      <button type="button" onClick={onDelete}>Delete</button>
    </div>}
  </article>;
}
