import test from "node:test";
import assert from "node:assert/strict";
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
