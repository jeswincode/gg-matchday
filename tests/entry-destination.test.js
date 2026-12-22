import test from "node:test";
import assert from "node:assert/strict";
import { readMatchdayRoute } from "../src/lib/matchdayRoutes.js";
import { destinationName, entryUrl, invalidInvitation, invitationFromUrl } from "../src/features/communities/entryDestination.js";

const home = "https://ballers.example/";
const community = "b".repeat(64);
const id = "a".repeat(24);
const callback = target => new URL(home + "?mode=signIn&oobCode=unused&continueUrl=" + encodeURIComponent(target));

test("a callback retains the community, match and detail but drops action and redirect parameters", () => {
  const target = home + "?community=" + community + "&tab=calendar&match=" + id + "&detail=lineups";
  const result = entryUrl(callback(target + "&next=https://other.example/&apiKey=unused"));
  assert.equal(result.href, target.replace("calendar", "matches"));
  assert.equal(destinationName(result), "this match");
  const club = entryUrl(new URL(home + "?view=clubs&tab=squad&club=" + id));
  assert.equal(club.searchParams.get("club"), id);
  assert.equal(club.searchParams.get("section"), "squad");
  assert.equal(destinationName(club), "this club");
});

test("return links only accept supported same-site destinations and never substitute the founding community", () => {
  for (const target of ["//other.example/?tab=matches", "https://ballers.example.other.example/",
    home + "admin?tab=matches", home + "?community=malformed&match=" + id, home + "?redirect=elsewhere"]) {
    assert.equal(entryUrl(callback(target)).href, home + "?communities=1");
  }
});

test("verification and recovery preserve a valid invitation fragment or join request", () => {
  const code = community + "." + "x".repeat(43);
  const invite = entryUrl(callback(home + "#invite=" + code));
  assert.ok(invitationFromUrl(invite) === code);
  assert.equal(invite.search, "");
  assert.equal(destinationName(invite), "your community invitation");
  assert.ok(invalidInvitation(new URL(home + "#invite=malformed")));
  assert.equal(entryUrl(new URL(home + "?joinCommunity=" + community)).searchParams.get("joinCommunity"), community);
});

test("club destinations survive direct links and account verification", () => {
  const standalone = new URL(home + "?club=" + id);
  assert.equal(readMatchdayRoute(standalone).tab, "clubs");
  assert.equal(readMatchdayRoute(standalone).section, "overview");
  assert.equal(entryUrl(callback(standalone.href)).searchParams.get("tab"), "clubs");
  for (const section of ["myClub", "playerDesk", "betHistory", "market", "bookings", "reviews"]) {
    const target = home + "?community=" + community + "&tab=clubs&section=" + section;
    const result = entryUrl(callback(target));
    assert.equal(result.searchParams.get("section"), section);
    assert.equal(readMatchdayRoute(result).section, section);
    assert.equal(result.searchParams.get("community"), community);
  }
  assert.equal(entryUrl(callback(home + "?tab=clubs&section=%2F%2Fevil.example")).searchParams.has("section"), false);
  // An explicit Matchday filter must not turn into a club-detail route.
  const filtered = readMatchdayRoute(new URL(home + "?tab=matches&club=" + id));
  assert.equal(filtered.tab, "matches");
  assert.equal(filtered.club, id);
  assert.equal(readMatchdayRoute(new URL(home + "?match=" + id + "&club=" + id)).tab, "matches");
});
