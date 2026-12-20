import { matchDateKey } from "../../lib/date";
import { date } from "../../lib/format";
import BallersIcon from "../ballers/BallersIcon";
import { TeamBadge } from "../ballers/FixtureSchedule";
import { clubTimeZone, fixtureDateLabel } from "../clubs/clubPresentation";

const kickoffFormat = new Intl.DateTimeFormat("en-IN", {
  hour: "numeric", minute: "2-digit", timeZone: clubTimeZone,
});

export function MatchTeam({ name, crest, side }) {
  return <span className="bl-match-team">
    {crest && <TeamBadge name={name} crest={crest} side={side} />}
    <span>{name}</span>
  </span>;
}

export function MatchResultRows({ matches, clubsForMatch, onOpen, onEdit, onDelete, idPrefix = "mobile-match-result" }) {
  const byDate = new Map();
  for (const match of matches) {
    const key = matchDateKey(match.date);
    if (!byDate.has(key)) byDate.set(key, []);
    byDate.get(key).push(match);
  }
  return <div className="bl-match-result-list">
    {[...byDate].map(([key, entries]) => <div key={key}>
      <h3 className="bl-match-list-date">{key ? <time dateTime={key}>{date(entries[0].date)}</time> : "Date unavailable"}</h3>
      <ul className="bl-match-rows">
        {entries.map(match => {
          const clubs = clubsForMatch(match._id);
          const crests = [match.teamA, match.teamB].map((team, side) => clubs?.[side]?.logoUrl || team.logoUrl);
          return <li key={match._id} className="bl-match-result-entry">
            <button type="button" className="bl-match-row bl-match-result-row" id={idPrefix + "-" + match._id}
              data-mobile-match-return onClick={event => {
                event.currentTarget.focus({ preventScroll: true });
                onOpen(match._id);
              }}>
              <span className="bl-match-result-name">{match.name}<small aria-hidden="true">FT</small></span>
              <span className="bl-match-result-teams" data-team-crests={crests.some(Boolean) || undefined}>
                {[match.teamA, match.teamB].map((team, side) => <span className="bl-match-team-line" key={side}>
                  <MatchTeam name={team.label} crest={crests[side]} side={side} />
                  <strong>{team.score}</strong>
                </span>)}
              </span>
              <BallersIcon name="right" />
            </button>
            {onEdit && <details className="bl-match-manage">
              <summary aria-label={"Manage " + match.name}>Manage</summary>
              <div>
                <button type="button" onClick={() => onEdit(match)}>Edit</button>
                <button type="button" onClick={() => onDelete(match._id)}>Delete</button>
              </div>
            </details>}
          </li>;
        })}
      </ul>
    </div>)}
  </div>;
}

export function FixtureGroups({ fixtures, teamsFor, onOpen }) {
  const days = new Map();
  for (const fixture of fixtures) {
    if (!days.has(fixture.fixtureDate)) days.set(fixture.fixtureDate, []);
    days.get(fixture.fixtureDate).push(fixture);
  }
  return [...days].map(([day, entries]) => <section key={day}>
    <h3 className="bl-match-list-date"><time dateTime={day}>{fixtureDateLabel(entries[0])}</time></h3>
    <ul className="bl-match-rows">{entries.map(item => <li key={item._id}>
      <MatchFixtureRow grouped fixture={item} teams={teamsFor(item)} onOpen={() => onOpen(item._id)} />
    </li>)}</ul>
  </section>);
}

export function MatchFixtureRow({ fixture, teams, onOpen, clubReturnId, grouped }) {
  // scheduledAt alone represents the booking date and may be midnight with no kickoff time.
  const kickoff = fixture.kickoffAt ? new Date(fixture.kickoffAt) : null;
  const time = kickoff && Number.isFinite(kickoff.getTime()) ? kickoffFormat.format(kickoff) + " IST" : "Time to be agreed";
  return <button type="button" className="bl-match-row bl-match-fixture-row" onClick={onOpen}
    id={clubReturnId} data-mobile-club-return={clubReturnId ? "" : undefined}>
    <span className="bl-match-fixture-when">
      <time className={grouped ? "sr-only" : undefined} dateTime={fixture.fixtureDate}>{fixtureDateLabel(fixture)}</time>
      <span>{time}</span>
    </span>
    <span className="bl-match-fixture-teams" data-team-crests={teams.some(team => team?.logoUrl) || undefined}>
      {teams.map((team, side) => <MatchTeam key={side} name={team?.name || "Club unavailable"} crest={team?.logoUrl} side={side} />)}
    </span>
    {fixture.venue && <span className="bl-match-fixture-venue">{fixture.venue}</span>}
    <BallersIcon name="right" />
  </button>;
}
