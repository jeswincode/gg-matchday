import { matchDateKey } from "../../lib/date";
import { date as formatMatchDate } from "../../lib/format";

import { TeamBadge } from "./FixtureSchedule";

export default function MobileMatchTile({ match, clubs, onOpen, onEdit, onDelete, compact = false }) {
  const { teamA, teamB } = match;
  const dateKey = matchDateKey(match.date);
  return <article className="ballers-match-tile" data-compact={compact || undefined}>
    <button type="button" className="ballers-tile-open" onClick={onOpen}>
      <span className="ballers-matte-tile-meta">
        <span>{match.name}</span>
        <span className="ballers-matte-tile-state">Full time</span>
      </span>
      <span className="ballers-matte-tile-scoreboard">
        <span className="ballers-matte-team ballers-matte-team-a">
          <TeamBadge name={teamA.label} crest={clubs?.[0]?.logoUrl || teamA.logoUrl} side={0} />
          <span>{teamA.label}</span>
        </span>
        <strong className="ballers-tile-score" aria-label={`Final score ${teamA.score} to ${teamB.score}`}>{teamA.score}:{teamB.score}</strong>
        <span className="ballers-matte-team ballers-matte-team-b">
          <TeamBadge name={teamB.label} crest={clubs?.[1]?.logoUrl || teamB.logoUrl} side={1} />
          <span>{teamB.label}</span>
        </span>
      </span>
      <span className="ballers-matte-tile-footer">
        {dateKey && <time dateTime={dateKey}>{formatMatchDate(match.date)}</time>}
        <span>Match details <span aria-hidden="true">↗</span></span>
      </span>
    </button>
    {onEdit && <div className="ballers-tile-actions">
      <button type="button" onClick={onEdit}>Edit</button>
      <button type="button" onClick={onDelete}>Delete</button>
    </div>}
  </article>;
}
