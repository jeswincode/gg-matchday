import useResource from "../../components/useResource";
import { useLiveRevision } from "../../lib/liveData";

export function useMatchClubs(enabled = true) {
  const revision = useLiveRevision("clubs");
  const fixtures = useResource(enabled ? "/clubs/matches" : null, revision);
  const directory = useResource(enabled ? "/clubs" : null, revision).data;
  const clubs = new Map((Array.isArray(directory) ? directory : []).map(club => [String(club._id), club]));
  const linkedFixtures = new Map((Array.isArray(fixtures.data) ? fixtures.data : [])
    .filter(fixture => fixture.mainMatchId).map(fixture => [String(fixture.mainMatchId), fixture]));

  function teamsFor(fixture) {
    return [
      clubs.get(String(fixture.clubAId)) || { name: fixture.clubAName },
      clubs.get(String(fixture.clubBId)) || { name: fixture.clubBName },
    ];
  }

  function clubsForMatch(matchId) {
    const fixture = linkedFixtures.get(String(matchId));
    return fixture && teamsFor(fixture);
  }

  return { revision, fixtures, clubs, teamsFor, clubsForMatch };
}
