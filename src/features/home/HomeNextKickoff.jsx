import useResource from "../../components/useResource";
import { useLiveRevision } from "../../lib/liveData";
import BallersIcon from "../ballers/BallersIcon";
import { fixtureDateLabel, upcomingFixtures } from "../clubs/clubPresentation";
import "./home.css";

function HomeLink({ icon, title, description, onClick, id }) {
  return <button type="button" className="mc-home-row mc-home-link" id={id} onClick={onClick}>
    <BallersIcon name={icon} />
    <span><strong>{title}</strong><small>{description}</small></span>
    <span className="mc-home-chevron" aria-hidden="true">›</span>
  </button>;
}

export default function HomeNextKickoff({ linkedPlayerId, refreshKey, savedVotes, voteNotice,
  fixtureData, onBallot, onClubAction, onFixture, onFixtures }) {
  const votes = useResource(linkedPlayerId ? "/matches/pending-votes" : null, refreshKey).data;
  const pendingVote = votes?.find(match => !savedVotes?.has(String(match._id)));
  const clubRevision = useLiveRevision("clubs", "club-account");
  const clubHome = useResource(linkedPlayerId ? "/clubs/home" : null, clubRevision).data;
  const clubAction = clubHome?.nextAction;
  const needsClubAction = clubAction && !["all-clear", "match-today", "match-upcoming", "formation-admin-review"].includes(clubAction.type);
  const next = upcomingFixtures([...(clubHome?.todayMatches || []), ...(clubHome?.upcomingMatches || [])])[0]
    || upcomingFixtures(fixtureData.fixtures.data)[0];
  const teams = next && fixtureData.teamsFor(next);

  return <div className="mc-home-next">
    {pendingVote ? <section className="mc-home-row" aria-label="Pending vote">
      <BallersIcon name="trophy" />
      <div><strong>Player of the Match</strong><small>{pendingVote.name || "Pick your standout player."}</small></div>
      <button type="button" className="mc-action" aria-haspopup="dialog" onClick={() => onBallot(pendingVote._id)}>Vote</button>
    </section> : needsClubAction && <HomeLink icon="clubs" title={clubAction.title}
      description="Review Club action" onClick={() => onClubAction(clubAction)} />}
    {voteNotice && <p className="mc-home-vote-status" role="status">{voteNotice}</p>}
    <section className="mc-home-kickoff" aria-labelledby="mc-kickoff-title">
      <h2 id="mc-kickoff-title">Next kickoff</h2>
      <HomeLink icon="calendar" id="mc-home-fixture"
        title={teams ? teams.map(team => team.name || "Club unavailable").join(" vs ") : "Browse fixtures"}
        description={next ? fixtureDateLabel(next) : "See the fixture schedule"}
        onClick={() => next ? onFixture(next._id) : onFixtures()} />
    </section>
  </div>;
}
