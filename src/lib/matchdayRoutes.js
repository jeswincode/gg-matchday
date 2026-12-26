import { foundingCommunityId } from "../../shared/foundingCommunity.js";

export const inboxTitles = Object.freeze({ messages: "Messages", chat: "Community chat", notifications: "Notifications", guide: "Community guide" });
const identifiers = /^[a-f0-9]{24}$/i;
const matchViews = new Set(["results", "fixtures", "calendar", "clasico", "votes"]);
const rankingViews = new Set(["overall", "offensive", "defensive", "honours", "awards", "votes"]);
const playerViews = new Set(["squad", "roster", "ratings", "comparison"]);
const homeViews = new Set(["journal-recent-results", "journal-matchday-moment", "journal-matchday-news", "journal-about"]);
const matchDetailViews = new Set(["stats", "lineups", "recap"]);
const destinationKeys = ["section", "match", "detail", "player", "fixture", "action", "season", "club", "panel", "ballot", "highlight"];
const routeKeys = ["view", "mode", "tab", ...destinationKeys];

export function readMatchdayRoute(input = window.location.href) {
  const params = new URL(input).searchParams;
  const id = key => identifiers.test(params.get(key) || "") ? params.get(key) : null;
  const legacyClubs = params.get("view") === "clubs";
  const requested = params.get("tab");
  const match = id("match");
  const player = id("player");
  const fixture = id("fixture");
  const legacyFixtureList = legacyClubs && requested === "matches";
  const standaloneClub = !requested && !match && !player && !fixture && id("club");
  const tab = (legacyClubs && !legacyFixtureList) || requested === "clubs" || standaloneClub ? "clubs"
    : match || fixture || legacyFixtureList || ["matches", "record", "calendar"].includes(requested) ? "matches"
      : player || requested === "players" ? "players"
        : ["rankings", "leaderboard"].includes(requested) ? "rankings" : "home";
  const section = params.get("section");
  const season = params.get("season");
  const highlight = params.get("highlight")?.toLowerCase();
  return {
    tab, match, player, fixture,
    highlight: tab === "home" && /^(recent|potm|featured|news):[a-f0-9]{24}$/.test(highlight || "") ? highlight : null,
    club: id("club"), ballot: id("ballot"),
    detail: match && matchDetailViews.has(params.get("detail")) ? params.get("detail") : null,
    season: /^\d{4}$/.test(season || "") ? season : "",
    section: tab === "clubs" ? (legacyClubs ? requested : section) || "overview"
      : tab === "rankings" && rankingViews.has(section) || tab === "players" && playerViews.has(section) || tab === "home" && homeViews.has(section) ? section
      : matchViews.has(section) ? section : legacyFixtureList || fixture ? "fixtures"
        : requested === "calendar" && !match ? "calendar" : "results",
    action: tab === "matches" && params.get("action") === "record" ? "record"
      : tab === "players" && !player && params.get("action") === "compare" ? "compare" : null,
    panel: Object.hasOwn(inboxTitles, params.get("panel")) || ["account", "settings", "wrapped-archive"].includes(params.get("panel")) || (tab === "home" && /^(goals|seasons|season-\d{4})$/.test(params.get("panel") || ""))
      ? params.get("panel") : null,
  };
}

export function matchdayUrl(route, { share = false, base = window.location.href } = {}) {
  const current = new URL(base);
  const url = share ? new URL(current.pathname, current.origin) : current;
  for (const key of routeKeys) url.searchParams.delete(key);
  const community = current.searchParams.get("community");
  if (share && community && community !== foundingCommunityId) url.searchParams.set("community", community);
  url.searchParams.set("tab", route.tab);
  for (const key of destinationKeys) {
    const value = route[key];
    if (value && !(key === "section" && (value === "results" || value === "overview" && route.tab !== "clubs"))) url.searchParams.set(key, value);
  }
  return url;
}

export function clearMatchdayRoute(url) {
  for (const key of routeKeys) url.searchParams.delete(key);
  return url;
}
