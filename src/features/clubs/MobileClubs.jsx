import { ActionGroup, BackBar, DirectorySearch, StateCard } from "../ballers/MobileUI";
import { MatchFixtureRow, MatchTeam } from "../matches/MobileMatchRows";
import BallersAvatar from "../ballers/BallersAvatar";
import BallersIcon from "../ballers/BallersIcon";
import MobileSegments from "../ballers/MobileSegments";
import { ClubCrest } from "./ClubFixtures";
import { fixtureDateLabel, upcomingFixtures } from "./clubPresentation";
import "./mobile-clubs.css";

const playerCount = count => count === 1 ? "1 player" : count + " players";
const requestLabels = { pending: "Request pending", accepted: "Request accepted", approved: "Request accepted", declined: "Request declined", rejected: "Request declined" };

function teamsFor(fixture, clubs) {
  return [
    clubs.get(String(fixture.clubAId)) || { name: fixture.clubAName },
    clubs.get(String(fixture.clubBId)) || { name: fixture.clubBName },
  ];
}

function ClubIdentity({ club, context }) {
  return <>
    <ClubCrest club={club} name={club.name} />
    <span className="bl-club-identity-text">
      <strong>{club.name}</strong>
      {context && <small>{context}</small>}
    </span>
  </>;
}

function ClubFixture({ fixture, clubs, onOpen, idPrefix }) {
  return <MatchFixtureRow fixture={fixture} teams={teamsFor(fixture, clubs)} onOpen={() => onOpen(fixture._id)}
    clubReturnId={idPrefix + fixture._id} />;
}

function ClubResult({ match, clubs, onMatch }) {
  const teams = teamsFor(match, clubs);
  const scores = [match.clubAScore, match.clubBScore];
  const content = <>
    <span className="bl-match-fixture-when"><time dateTime={match.fixtureDate}>{fixtureDateLabel(match)}</time><span>Full time</span></span>
    <span className="bl-match-result-teams" data-team-crests={teams.some(team => team.logoUrl) || undefined}>
      {teams.map((team, side) => <span className="bl-match-team-line" key={side}>
        <MatchTeam name={team.name || "Club unavailable"} crest={team.logoUrl} side={side} />
        <strong>{scores[side] ?? "—"}</strong>
      </span>)}
    </span>
  </>;
  return match.mainMatchId
    ? <button type="button" className="bl-match-row" id={"bl-club-result-" + match._id} data-mobile-club-return
      onClick={() => onMatch(match.mainMatchId)}>{content}<BallersIcon name="right" /></button>
    : <div className="bl-match-row">{content}</div>;
}

export function MobileClubsLanding({
  community, clubs, loading, currentClub, captain, ownRequests, nextFixture, clubDirectory, onFixture, onClub,
  nextAction, onContracts, onNavigate, links, canForm, onForm, form, formOpen, applicationStatus, showApplications, guide,
}) {
  const shortcutLabels = { myClub: "Club actions", matches: "Club bookings", playerDesk: "Earnings" };
  return <>
    <header className="bl-clubs-heading">
      <h1 id="clubs-overview" tabIndex={-1}>Clubs</h1>
      <p>{community} community</p>
    </header>
    {currentClub && <section className="bl-club-section bl-kit-wall" data-renewal={nextAction?.type === "renewal" || undefined} aria-labelledby="bl-clubs-my-club">
      <h2 id="bl-clubs-my-club">My club</h2>
      <div className="bl-club-identity bl-member-crest">
        <ClubIdentity club={currentClub} context={captain ? "Captain" : "Squad member"} />
      </div>
      <p>{playerCount(currentClub.memberIds.length)} · {nextAction?.type === "renewal" ? "Renewal due" :
        nextAction?.type === "join-request" ? "Review join requests" : "View squad and contracts"}</p>
      <ActionGroup className="cc-shortcuts">
      <button className="bl-club-primary" id="bl-open-my-club" data-mobile-club-return type="button" onClick={() => onClub(currentClub._id)}>Open club</button>
      <button className="bl-club-primary" type="button" onClick={onContracts}>Contracts</button></ActionGroup>
      {nextFixture && <section className="bl-club-next" aria-label="Next club fixture">
        <h3>Next club fixture</h3>
        <ClubFixture fixture={nextFixture} clubs={clubDirectory} onOpen={onFixture} idPrefix="bl-club-next-" />
      </section>}
    </section>}
    <section className="bl-club-section" id="clubs-official-directory" aria-labelledby="bl-clubs-browse">
      <div className={"bl-club-section-heading" + (currentClub ? "" : " bl-kit-wall")}>
        <h2 id="bl-clubs-browse">{currentClub ? "Browse clubs" : "Find a club"}</h2>
        {canForm && <button type="button" className="bl-club-text-control" aria-expanded={formOpen}
          onClick={onForm}>{formOpen ? "Close formation" : "Form a club"}</button>}
      </div>
      {!currentClub && <p className="bl-club-guidance">
        {applicationStatus ? <strong>Club formation · {applicationStatus}</strong> : showApplications ? "Check your invitations and formation requests, or browse the clubs below." : "Open a club to see its squad, fixtures and available actions."}
      </p>}
      {showApplications && <button type="button" className="bl-club-text-control bl-formation-link" onClick={() => onNavigate("myClub")}>
        {applicationStatus ? "Review formation" : "Check invitations"} <BallersIcon name="right" />
      </button>}
      {form}
      {loading && !clubs.length && <StateCard loading>Loading clubs…</StateCard>}
      {!loading && !clubs.length && <StateCard>No official clubs yet.</StateCard>}
      <DirectorySearch label="Search clubs" id="bl-club-search" data-mobile-club-return onOpen={onClub}
        items={clubs.map(club => ({ id: club._id, name: club.name, note: requestLabels[ownRequests.get(String(club._id))] }))} />
      <ul className="bl-club-rows">
        {clubs.map(club => {
          const status = requestLabels[ownRequests.get(String(club._id))];
          const count = Array.isArray(club.memberIds) ? playerCount(club.memberIds.length) : "";
          return <li key={club._id}>
            <button className="bl-club-row" type="button" id={"bl-browse-club-" + club._id} data-mobile-club-return
              onClick={() => onClub(club._id)}>
              <ClubIdentity club={club} context={[count, status].filter(Boolean).join(" · ")} />
              <BallersIcon name="right" />
            </button>
          </li>;
        })}
      </ul>
    </section>
    <div className="bl-club-links" role="group" aria-label="Club sections">
      {links.filter(link => link.key !== "overview" && !(showApplications && link.key === "myClub")).map(link => <button key={link.key} type="button"
        className="bl-club-text-control" onClick={() => onNavigate(link.key)}>
        <span>{shortcutLabels[link.key] || link.label}{link.badge ? " (" + link.badge + ")" : ""}</span>
        <BallersIcon name="right" />
      </button>)}
    </div>
    {guide && <details className="bl-club-manage"><summary>How clubs work</summary>{guide}</details>}
  </>;
}

export function MobileClubDetail({
  club, loading, players, clubs, publicFixtures, status, member, captain, organizer, canJoin, joining, pendingRequests,
  view, onView, onBack, onJoin, onContracts, onClubTools, onBookings, onJoinRequests, onPlayer, onFixture, onMatch, onPublicFixtures, onPublicResults,
}) {
  const back = <BackBar className="bl-club-text-control bl-club-back" onBack={onBack}>Back to Clubs</BackBar>;
  if (!club) return <>{back}<StateCard loading={loading}>{loading ? "Loading club…" : "Club unavailable."}</StateCard></>;

  const memberIds = club.memberIds ?? [];
  const isCaptain = id => (club.captainIds ?? []).some(captainId => String(captainId) === String(id));
  const fixtures = publicFixtures.filter(fixture => [fixture.clubAId, fixture.clubBId].some(id => String(id) === String(club._id)));
  const upcoming = upcomingFixtures(fixtures);
  const results = fixtures.filter(fixture => fixture.status === "completed");
  const identity = [Array.isArray(club.memberIds) ? playerCount(memberIds.length) : "", member ? (captain ? "Captain" : "Squad member") : ""]
    .filter(Boolean).join(" · ");

  return <>
    {back}
    <header className="bl-clubs-heading bl-club-identity bl-kit-wall" key={club._id}>
      <ClubCrest club={club} name={club.name} />
      <div><h1>{club.name}</h1>{identity && <p>{identity}</p>}</div>
    </header>
    {club.description && <p className="bl-club-description">{club.description}</p>}
    {(member || canJoin || requestLabels[status]) && <div className="bl-club-action">
      {member ? <ActionGroup className="cc-shortcuts">
          <button className="bl-club-primary" type="button" onClick={onClubTools}>Club actions</button>
          <button className="bl-club-primary" type="button" onClick={onContracts}>Contracts</button></ActionGroup>
        : status === "pending" ? <p role="status">Request pending</p>
        : canJoin && <button className="bl-club-primary" type="button" disabled={joining} onClick={onJoin}>
          {joining ? "Sending request…" : "Request to join"}
        </button>}
      {status !== "pending" && requestLabels[status] && <p>{requestLabels[status]}</p>}
    </div>}
    {(captain || organizer) && <details className="bl-club-manage">
      <summary>Manage club{pendingRequests > 0 && <span>{pendingRequests} pending {pendingRequests === 1 ? "request" : "requests"}</span>}</summary>
      <div className="bl-club-links">
        {captain && pendingRequests > 0 && <button className="bl-club-text-control" type="button" onClick={onJoinRequests}>Join requests</button>}
        <button className="bl-club-text-control" type="button" onClick={onBookings}>{captain ? "Fixture actions" : "Club bookings"}</button>
      </div>
    </details>}
    <MobileSegments label="Club detail views" value={view} onChange={onView}
      options={[["squad", "Squad"], ["fixtures", "Fixtures"]]} />
    {view === "squad" ? <section className="bl-club-section" aria-label="Squad">
      {memberIds.length ? <ul className="bl-club-rows">{memberIds.map(id => {
        const player = players.find(item => String(item._id) === String(id));
        const name = player?.name || "Player profile";
        const context = [isCaptain(id) ? "Captain" : "", player?.position].filter(Boolean).join(" · ");
        return <li key={id}><button className="bl-club-row" type="button" id={"bl-club-player-" + id} data-mobile-club-return
          onClick={() => onPlayer(id)}>
          <BallersAvatar player={player || { name }} />
          <span className="bl-club-identity-text"><strong>{name}</strong>{context && <small>{context}</small>}</span>
          <BallersIcon name="right" />
        </button></li>;
      })}</ul> : <p>No squad members listed.</p>}
    </section> : <section className="bl-club-section" aria-label="Club fixtures and results">
      <h2>Upcoming fixtures</h2>
      {upcoming.length ? <ul className="bl-club-rows">{upcoming.map(fixture => <li key={fixture._id}>
        <ClubFixture fixture={fixture} clubs={clubs} onOpen={onFixture} idPrefix="bl-club-fixture-" />
      </li>)}</ul> : <p>No confirmed fixtures yet.</p>}
      <button className="bl-club-text-control" type="button" onClick={() => onPublicFixtures(club._id)}>Club fixtures</button>
      <h2>Recent results</h2>
      {results.length ? <ul className="bl-club-rows">{results.map(match => <li key={match._id}>
        <ClubResult match={match} clubs={clubs} onMatch={onMatch} />
      </li>)}</ul> : <p>No club results yet.</p>}
      <button className="bl-club-text-control" type="button" onClick={() => onPublicResults(club._id)}>Club results</button>
    </section>}
  </>;
}
