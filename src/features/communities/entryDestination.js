import { readMatchdayRoute, matchdayUrl } from "../../lib/matchdayRoutes.js";

export const validCommunityCode = value => /^[a-f0-9]{64}$/.test(value);

export function invitationParts(value) {
  if (typeof value !== "string") return null;
  const code = value.trim();
  if (code.length !== 108 || code[64] !== ".") return null;
  const id = code.slice(0, 64);
  const token = code.slice(65);
  return validCommunityCode(id) && /^[A-Za-z0-9_-]{43}$/.test(token)
    ? { id, token }
    : null;
}

export function invitationFromUrl(url) {
  const code = new URLSearchParams(url.hash.slice(1)).get("invite") || "";
  return invitationParts(code) ? code : "";
}

export function hasInvitation(url) {
  return url.searchParams.has("joinCommunity") || new URLSearchParams(url.hash.slice(1)).has("invite");
}

export function invalidInvitation(url) {
  return hasInvitation(url) && !invitationFromUrl(url) && !validCommunityCode(url.searchParams.get("joinCommunity"));
}

export function destinationName(url) {
  if (hasInvitation(url)) return "your community invitation";
  const route = readMatchdayRoute(url);
  if (route.match || route.fixture) return "this match";
  if (route.club || route.tab === "clubs") return "this club";
  if (url.searchParams.has("community")) return "this community";
  if (url.searchParams.has("tab") || route.player) return "Matchday";
  return "";
}

// Only rebuild Ballers routes. Never forward arbitrary callback parameters or redirect hosts.
export function entryUrl(current = new URL(window.location.href)) {
  const picker = new URL("/?communities=1", current.origin);
  const nested = current.searchParams.get("continueUrl");
  const source = current.searchParams.has("oobCode") && nested && URL.canParse(nested, current.origin)
    ? new URL(nested, current.origin) : current;
  if (source.origin !== current.origin || source.pathname !== "/" || source.username || source.password) return picker;
  const params = source.searchParams;
  const community = params.get("community");
  if (params.has("community") && !validCommunityCode(community)) return picker;
  const invite = invitationFromUrl(source);
  const request = params.get("joinCommunity");
  if (invalidInvitation(source)) return picker;

  const route = readMatchdayRoute(source);
  // Club workspace routes use camel-case keys (myClub, playerDesk, betHistory).
  // Preserve those after sign-in without forwarding arbitrary callback data.
  const sectionPattern = route.tab === "clubs" ? /^[a-z][a-zA-Z0-9-]{0,48}$/ : /^[a-z][a-z0-9-]{0,48}$/;
  if (!sectionPattern.test(route.section)) route.section = "";
  const hasRoute = ["view", "tab", "match", "player", "fixture", "panel", "action", "ballot", "highlight", "club"].some(key => params.has(key));
  const destination = hasRoute
    ? matchdayUrl(route, { share: true, base: source.href }) : new URL("/", current.origin);
  if (community) destination.searchParams.set("community", community);
  if (invite) destination.hash = "invite=" + invite;
  else if (validCommunityCode(request)) destination.searchParams.set("joinCommunity", request);
  return destination.search || destination.hash ? destination : picker;
}
