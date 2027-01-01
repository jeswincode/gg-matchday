import { useEarthEntrance } from "./features/earth/entrance";
import MobileWrapped from "./features/wrapped/MobileWrapped";
import DesktopDestinations from "./features/matchday/DesktopDestinations";
import {lazy, useMemo, Suspense, useEffectEvent, useLayoutEffect, useRef, useSyncExternalStore} from 'react';
import {API_URL, api, authenticatedFetch, invalidate, invalidateResources, matchdayApiBase} from './lib/api';
import { useWorkspaceBrand } from './features/communities/WorkspaceBrand.jsx';
import { createAccountSync, fetchMatchdayAccount } from "./lib/accountSync";
import { subscribeToProfileUpdates } from './lib/profileLive';
import { refreshLiveTopics, subscribeToAccountUpdates, useLiveRevision } from './lib/liveData';
import { Scoreboard } from './features/matches/Scoreboard';
import { matchDateKey, formatDate } from './lib/date';
import SwipePager from "./components/SwipePager";
import { useTabHistory } from "./lib/tabHistory";
import { playerOrigin, restorePlayerOrigin } from "./features/matchday/desktopPlayerReturn";
import { matchdayUrl, readMatchdayRoute } from "./lib/matchdayRoutes";
import BallersIcon from "./features/ballers/BallersIcon";
import { StateCard } from "./features/ballers/MobileUI";
import { useMatchClubs } from "./features/ballers/useMatchClubs";
import { mobileDestination, useMobileNavigation } from "./features/ballers/useMobileNavigation";
import { inboxTitles } from "./lib/matchdayRoutes";
import NotificationIndicator from './components/NotificationIndicator';
// Keep the five primary navigation destinations in the initial JS graph.
// Otherwise the top-level Suspense boundary replaces the entire app shell
// with “Opening Matchday…” the first time a user opens each tab.
import LeaderboardView from './components/Leaderboard';
import ArchiveDays from "./features/matches/ArchiveDays";
import MatchHistoryCard from './components/ui/MatchHistoryCard';
import PlayersDirectory from './features/players/PlayersDirectory';
import PlayerProfile from './features/players/PlayerProfile';
import AccountProfileSettings from './features/players/AccountProfileSettings';
import Modal from "./components/Modal";
import { AppearanceSettings, BallersMobileDock, MatchdayNavigation } from "./features/matchday/MatchdayShell";
import { DesktopHeader, DesktopNavigation, DesktopRecord, DesktopTheme } from "./features/matchday/DesktopMatchday";
import MatchdayJournal, { FocusedWorkspace, MatchdayChrome } from "./features/matchday/MatchdayJournal";
import GroupedJournal, { GroupedChapters, GroupedPlayerRatings, GroupedRankingHighlights } from "./features/matchday/GroupedJournal";
import { clubSections, mobileSquadSections, rankingsSections, squadSections, workspaceSectionId } from "./features/matchday/groupedSections";
import BallersAppFooter from "./features/ballers/BallersAppFooter";
import { pauseBackgroundForSwipe, setBackgroundActive } from "./video-background";
import { useAppearance } from "./features/matchday/appearance";
import { ballersMark, readEntryTheme } from "./features/ballers/entryAppearance";
import { FixtureCard, FixturePreview } from "./features/ballers/FixtureSchedule";
import { upcomingFixtures } from "./features/clubs/clubPresentation";
import PlayerComparisons from "./components/PlayerComparisons";
import Squad from "./components/Squad";
import { holdGroupedSectionPosition, scrollMatchdaySection } from "./features/matchday/scrollMatchdaySection";
import MatchdayVotes from "./features/matchday/MatchdayVotes";
import { matchPlayerId } from "../shared/matchPerformers.js";
import HomeAnalyticsHub from "./components/HomeAnalyticsHub";
import HomeNextKickoff from "./features/home/HomeNextKickoff";
import MobileMatchdayHome from "./features/home/MobileMatchdayHome";
import MobileMatches from "./features/matches/MobileMatches";
import MobileRankingPage from "./features/matchday/MobileRankingPage";
import HomePage from './features/home/HomePage';
import Calendar from './features/calendar/Calendar';
const MatchRecordForm = lazy(() => import('./features/matches/MatchRecordForm'));
// Heavier destinations stay split, but suspend only inside their own view.
const loadMobileYou = () => import("./features/matchday/MobileYou");
const DeferredYou = lazy(loadMobileYou);
const MobileHighlights = lazy(() => import("./features/home/MobileHighlights"));
const Clasico = lazy(() => import('./components/Clasico'));
const AdminPage = lazy(() => import('./features/admin/AdminPage'));
const ProfileRequests = lazy(() => import('./ProfileRequests'));
// Clubs is a primary product surface, so its code must be ready before
// navigation; background prefetch can race the user's first click.
import CompanionWorld from './features/companion/CompanionWorld.jsx';
import ClubsMode from './features/clubs/ClubsMode';
const RankingsAwards = lazy(() => import('./components/Awards').then(module => ({ default: module.SquadAwards })));
const loadMatchDetail = () => import('./components/MatchDetail');
const DeferredDetail = lazy(loadMatchDetail);
const TouchlineHome = lazy(() => import("./features/home/TouchlineHome"));
const MatchBallotDialog = lazy(() => import('./features/matches/MatchBallot').then(module => ({ default: module.MatchBallotDialog })));
const Awards = lazy(() => import('./components/Awards'));
const Earth = lazy(()=>import("./features/earth/Earth"));
const HallOfFame = lazy(() => import('./components/HallOfFame'));
const loadInbox = () => import("./features/matchday/MobileInbox");
const DeferredInbox = lazy(loadInbox);
const Chat = lazy(()=>import('./components/Chat'));
import {
  useEffect,
  useState,
} from "react";

import {
  getRedirectResult,
  onIdTokenChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from "firebase/auth";

import {
  auth,
  googleProvider,
} from "./firebase";

const TABS = { HOME: "home", RECORD: "matches", LEADERBOARD: "rankings", PLAYERS: "players", ADMIN: "admin" };
const TAB_ORDER = [TABS.HOME, TABS.RECORD, TABS.LEADERBOARD, TABS.PLAYERS];
const tabLabel = { home: "Home", matches: "Matches", rankings: "Rankings", players: "Players", clubs: "Clubs", admin: "Admin" };
const DESKTOP_TABS = [TABS.HOME, TABS.RECORD, TABS.LEADERBOARD, "calendar", TABS.PLAYERS];
const phone = "(max-width: 767px)";
function subscribePhone(change) {
  const media = window.matchMedia(phone);
  media.addEventListener("change", change);
  return () => media.removeEventListener("change", change);
}

function toNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function sameId(a, b) {
  return String(a) === String(b);
}

function localDateString(
  date = new Date()
) {
  const year =
    date.getFullYear();

  const month = String(
    date.getMonth() + 1
  ).padStart(2, "0");

  const day = String(
    date.getDate()
  ).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function MatchdayPane({ tab, render }) { return render(tab); }

const groupedSections = { rankings: rankingsSections, players: squadSections, clubs: clubSections };
const rankingCategories = ["overall", "offensive", "defensive"];
function mobileRankingCategory(route) {
  if (route.tab !== "rankings") return null;
  const category = route.section === "results" ? "overall" : route.section;
  return rankingCategories.includes(category) ? category : null;
}

const rankingFeatureTitles = { honours: "Hall of Fame", awards: "Awards", votes: "Player of the Match voting" };
function mobileRankingFeatureTitle(route) {
  if (route.player || route.action || route.match) return null;
  if (route.tab === "players") return "Squad";
  if (route.tab === "rankings" || route.tab === "matches" && route.section === "votes") return rankingFeatureTitles[route.section];
  return null;
}

function groupedTarget(route, mobile = false) {
  if (route.player || route.club || route.action) return null;
  if (mobile && route.tab === "home" && route.section?.startsWith("journal-")) return route.section;
  if (mobile && route.tab === "players" && !route.panel) {
    const key = route.section === "roster" ? "ratings" : route.section;
    return mobileSquadSections.some(item => item.key === key) ? workspaceSectionId("players", key) : null;
  }
  return groupedSections[route.tab]?.some(item => item.key === route.section)
    ? workspaceSectionId(route.tab, route.section) : null;
}

// A resolved module can render immediately. A lazy boundary alone still
// suspends the first time it renders, even when the chunk is already local.
function useIdlePage(enabled, load, fallback) {
  const [Page, setPage] = useState(() => fallback);
  useEffect(() => {
    if (!enabled || Page !== fallback || !window.requestIdleCallback || navigator.connection?.saveData) return;
    let active = true;
    const idle = window.requestIdleCallback(() => {
      load().then(module => {
        if (active) setPage(() => module.default);
      }).catch(() => { /* Let navigation retry a failed preload. */ });
    });
    return () => { active = false; window.cancelIdleCallback(idle); };
  }, [enabled, load, fallback, Page]);
  return Page;
}

function WorkspacePage({ component: Component, ...props }) {
  return <Component {...props} />;
}

function App({ onCommunities, onGuestSignIn, onSignOut, onCommunitySettings, identity, onProfileSaved, onWorkspaceReady, signingInOverlay, publicOnly }) {
  const ballersMobile = useSyncExternalStore(subscribePhone, () => window.matchMedia(phone).matches);
  const [authUser, setAuthUser] = useState(null);
  const isSignedIn = Boolean(authUser) && !publicOnly;
  const brand = useWorkspaceBrand();
  const [route, setRoute] = useState(readMatchdayRoute);
  const navigateMobile = useMobileNavigation();
  const [rankingsView, setRankingsView] = useState("overall");
  const [lastMobileRanking, setLastMobileRanking] = useState(null);
  const [awardsVisited, setAwardsVisited] = useState(false);
  const [mobileAwardSeason, setMobileAwardSeason] = useState(undefined);
  const [mobileAwardHallOpen, setMobileAwardHallOpen] = useState(false);
  const [mobileHallAwardsOpen, setMobileHallAwardsOpen] = useState(false);
  const [navigationId] = useState(() => window.crypto.randomUUID?.() || String(performance.timeOrigin));
  const [adminOpen, setAdminOpen] = useState(false);
  const activeTab = adminOpen ? TABS.ADMIN : route.tab === "clubs" ? TABS.HOME : route.tab;
  const productMode = route.tab === "clubs" ? "clubs" : "matchday";
  const platform = Boolean(onCommunities);
  const journal = platform && route.tab === TABS.HOME && !adminOpen;
  const focusedComparison = platform && route.action === "compare" && !adminOpen;
  const fullRecord = platform && route.tab === TABS.RECORD && route.action === "record" && !adminOpen;
  const [preferences, changeAppearance, desktopTheme, setDesktopTheme] = useAppearance(ballersMobile);
  const [clubsVisited, setClubsVisited] = useState(() => route.tab === "clubs");
  const [newsError, setNewsError] = useState("");
  const [newsRetry, setNewsRetry] = useState(0);
  const mobileHeader = useRef(null);
  const dockViews = useRef(new Map());
  const [clubsAdminEntry, setClubsAdminEntry] = useState(false);
  const groupedClub = platform && route.tab === "clubs" && !clubsAdminEntry && (route.section === "directory" || route.section === "betHistory"
    || clubSections.some(item => item.key === route.section));
  const groupedRankings = platform && !adminOpen && route.tab === "rankings"
    && !["honours", "awards"].includes(route.section);
  const groupedSquad = platform && !adminOpen && route.tab === "players" && !route.player && !route.action;
  const [clubFixtureView, setClubFixtureView] = useState(null);
  const [profileRequestMode, setProfileRequestMode] = useState(null);
  const profileRequestOpener = useRef(null);
  const [openingOwnProfile, setOpeningOwnProfile] = useState(false);
  const [ownProfileError, setOwnProfileError] = useState("");
  const [profileFocusRequest, setProfileFocusRequest] = useState(null);
  const ownProfileRequest = useRef(null);
  const scrollByUrl = useRef(new Map());
  const returnFocus = useRef(new Map());
  const routeHref = useRef(window.location.href);
  const restoreScroll = useRef(null);
  const sectionScroll = useRef(platform && new URLSearchParams(window.location.search).has("section")
    ? { id: groupedTarget(route, ballersMobile), instant: true } : null);
  const focusHomeAfterVote = useRef(false);
  const [voteConfirmation, setVoteConfirmation] = useState(null);
  const [eventMinutes, setEventMinutes] = useState({});
  const [modal, setModal] = useState(null);
  const [passOrigin, setPassOrigin] = useState(null);
  const [mobileAccountFocus, setMobileAccountFocus] = useState("");
  const [mobileAccountSection, setMobileAccountSection] = useState("account");
  const refreshKey = useLiveRevision("matchday");
  const newsRevision = useLiveRevision("news");
  const [overview,setOverview]=useState(null);
  const [homeSelection, setHomeSelection] = useState(null);
  const [latestDayComplete, setLatestDayComplete] = useState(false);
  const [showcaseStatsReady, setShowcaseStatsReady] = useState(false);
  const [archivePage,setArchivePage]=useState(1);
  const [archiveRetry, setArchiveRetry] = useState(0);
  const [archiveError, setArchiveError] = useState("");
  const archivePages = useRef(new Map());
  const [playersError, setPlayersError] = useState("");
  const [archiveDate, setArchiveDate] = useState("");
  const [archiveQuery, setArchiveQuery] = useState("");
  const [rankingPreferences, setRankingPreferences] = useState({});
  const [galleryChoice, setGalleryChoice] = useState({});
  const [directoryView, setDirectoryView] = useState("directory");
  const [directorySearch, setDirectorySearch] = useState("");
  function closeModal() { setModal(null); }
  // Direct inbox links have no underlying tab to restore. Do not load an invisible matchday.
  const inboxOnly = ballersMobile && platform && !publicOnly && inboxTitles[route.panel] &&
    !route.ballot && !route.fixture && window.history.state?.ggBack !== navigationId;
  const fixtureData = useMatchClubs(!inboxOnly);
  const clubMatches = Array.isArray(fixtureData.fixtures.data) ? fixtureData.fixtures.data : [];
  const pendingFixtures = upcomingFixtures(clubMatches);
  const fixture = pendingFixtures.find(item => sameId(item._id, route.fixture));

  function applyRoute(next, fromHistory = false, dockPosition, jump, primary = false) {
    const current = routeHref.current;
    const top = window.scrollY;
    scrollByUrl.current.set(current, top);
    if (ballersMobile && !adminOpen && mobileDestination(route) === "tab" && !route.panel) {
      dockViews.current.set(route.tab, { route, top });
    }
    if (document.activeElement instanceof HTMLElement && document.activeElement !== document.body) {
      const origin = platform && !ballersMobile && next.player && playerOrigin(document.activeElement);
      returnFocus.current.set(current, origin ? { playerOrigin: origin } : document.activeElement);
    }
    const nextHref = window.location.href;
    const sameContent = matchdayUrl({ ...route, panel: next.panel, ballot: next.ballot, detail: next.detail, highlight: next.highlight }).href === nextHref;
    restoreScroll.current = dockPosition ?? (fromHistory ? scrollByUrl.current.get(nextHref) || 0 : sameContent ? top : 0);
    const destination = jump || (fromHistory && platform && !scrollByUrl.current.has(nextHref) && groupedTarget(next, ballersMobile));
    sectionScroll.current = destination ? { id: destination, instant: fromHistory || route.tab !== next.tab } : null;
    const source = mobileDestination(route);
    const target = mobileDestination(next);
    const motion = ballersMobile && platform && isSignedIn && !primary && !adminOpen &&
      source !== "sheet" && target !== "sheet" && current !== nextHref &&
      !(route.match && route.match === next.match && route.panel === next.panel) &&
      (source === "detail" && (fromHistory || target === "tab") ? "back" : target === "detail" ? "push" : null);
    navigateMobile(motion, () => {
      routeHref.current = nextHref;
      setRoute(next);
      setPassOrigin(null);
      const ranking = ballersMobile && (mobileRankingCategory(next) || mobileRankingCategory(route));
      if (ranking) setLastMobileRanking(ranking);
      setAdminOpen(false);
      setModal(null);
      setMobileAccountFocus(next.panel === "account" && (inboxTitles[route.panel] || ["settings", "wrapped-archive"].includes(route.panel)) ? "bl-you-" + route.panel : "");
      if (next.tab === "clubs") setClubsVisited(true);
      if (next.tab !== "clubs") setClubsAdminEntry(false);
    });
  }

  function go(destination, { replace = false, returnable = false, dockPosition, jump, primary = false } = {}) {
    const url = matchdayUrl(destination);
    if (url.href === window.location.href && !adminOpen) {
      if (jump) scrollMatchdaySection(jump);
      else if (dockPosition === 0) window.scrollTo({ top: 0, behavior: "instant" });
      return;
    }
    const from = polishedMobileYou && inboxTitles[route.panel] || (polishedMobileYou && route.panel === "account" ? "You"
      : polishedMobileYou && route.panel === "settings" ? "Settings"
      : route.panel === "wrapped-archive" ? "Wrapped collection"
      : polishedMobileYou && mobileRankingFeatureTitle(route) ? mobileRankingFeatureTitle(route)
      : route.match ? "Match details" : route.tab === "rankings" ? "Rankings"
      : route.tab === "clubs" && route.club && ballersMobile && platform && isSignedIn ? "club" : journal ? "Match centre" : undefined);
    const voteOverlay = destination.ballot && [rankingFeatureTitles.votes, rankingFeatureTitles.awards].includes(from);
    const state = replace ? window.history.state : returnable ? {
      ggBack: navigationId, ggFrom: from,
      ...(ballersMobile && destination.match ? { matchParent: route.player ? "Player" : from === "Match centre" ? "Home"
        : from || (route.section === "calendar" ? "Calendar" : "Matches") } : {}),
      ...(voteOverlay ? { ggFeatureFrom: window.history.state?.ggFrom } : {}),
    } : null;
    // A search result replaces the transient sheet entry, keeping the filtered list one Back away.
    // A newer tap can supersede a detail before the outgoing frame has been captured.
    // Do not leave a Back entry for a page the user never saw.
    const interrupted = ballersMobile && document.documentElement.dataset.ballersMotion && routeHref.current !== window.location.href;
    window.history[replace || interrupted || (window.history.state?.directory && window.history.state.directory !== "ballers-earth") ? "replaceState" : "pushState"](state, "", url);
    applyRoute(readMatchdayRoute(url), false, dockPosition, jump, primary);
  }

  function leaveDetail(destination) {
    if (window.history.state?.ggBack === navigationId) window.history.back();
    else go(destination, { replace: true });
  }

  useTabHistory(() => {
    // A choice sheet handles its own same-URL Back and focus restoration.
    if (ballersMobile && routeHref.current === window.location.href && !document.documentElement.dataset.ballersMotion) return;
    applyRoute(readMatchdayRoute(), true);
  }, true);
  useLayoutEffect(() => {
    if (restoreScroll.current == null && !sectionScroll.current?.id) return;
    const top = restoreScroll.current;
    restoreScroll.current = null;
    let waitForRankingRow;
    let cancelRankingRestore;
    const frame = requestAnimationFrame(() => {
      if (top != null) window.scrollTo({ top, behavior: "instant" });
      if (focusHomeAfterVote.current && !route.ballot) {
        focusHomeAfterVote.current = false;
        (document.getElementById("mobile-home-ballot") || document.getElementById("mobile-home-next")
          || document.getElementById("mobile-home-result"))?.focus({ preventScroll: true });
      } else if (top || (!route.match && !route.player)) {
        const opener = returnFocus.current.get(routeHref.current);
        if (opener?.playerOrigin) {
          if (!ballersMobile) cancelRankingRestore = restorePlayerOrigin(opener.playerOrigin, top);
          return;
        }
        const restored = opener && !opener.isConnected && opener.matches("[data-mobile-home-return], [data-mobile-match-return], [data-mobile-club-return], [data-mobile-you-return], [data-mobile-ranking-return]")
          ? document.getElementById(opener.id)
          : opener;
        restored?.focus({ preventScroll: true });
        if (!restored && opener?.hasAttribute("data-mobile-ranking-return")) {
          const surface = document.querySelector("#matchday-content[data-mobile-ranking-feature]");
          if (!surface || route.ballot) return;
          const interactions = ["pointerdown", "keydown", "wheel"];
          cancelRankingRestore = () => {
            waitForRankingRow.disconnect();
            for (const event of interactions) document.removeEventListener(event, cancelRankingRestore, true);
          };
          waitForRankingRow = new MutationObserver(() => {
            const row = document.getElementById(opener.id);
            if (!row) return;
            cancelRankingRestore();
            if (top != null) window.scrollTo({ top, behavior: "instant" });
            row.focus({ preventScroll: true });
          });
          waitForRankingRow.observe(surface, { childList: true, subtree: true });
          for (const event of interactions) document.addEventListener(event, cancelRankingRestore, { capture: true, passive: true });
        }
      }
    });
    return () => { cancelAnimationFrame(frame); cancelRankingRestore?.(); };
  }, [route, ballersMobile]);

  useEffect(() => {
    const jump = sectionScroll.current;
    if (!jump?.id) return;
    let releaseSection;
    function move() {
      if (sectionScroll.current === jump && scrollMatchdaySection(jump.id, jump.instant)) {
        sectionScroll.current = null;
        watcher.disconnect();
        releaseSection = holdGroupedSectionPosition(jump.id);
      }
    }
    const watcher = new MutationObserver(move);
    const frame = requestAnimationFrame(() => {
      move();
      if (sectionScroll.current === jump) watcher.observe(document.getElementById("root"), {
        childList: true, subtree: true, attributes: true, attributeFilter: ["inert", "hidden"],
      });
    });
    return () => { cancelAnimationFrame(frame); watcher.disconnect(); releaseSection?.(); };
  }, [route]);

  useEffect(() => {
    document.documentElement.dataset.productMode = productMode;
    document.title = brand.name + " · " + ((ballersMobile || platform) && inboxTitles[route.panel] || (route.panel === "wrapped-archive" ? "Wrapped collection" : modal === "chat" ? "Messages" : modal === "account" || modal === "companion" || route.panel === "settings" ? "Account settings" : route.match ? "Match details" :
      route.action === "compare" ? "Compare players" : ({ home: "Match centre", matches: "Matches", players: "Players", rankings: "Rankings", clubs: "Clubs" })[route.tab]));
  }, [brand.name, modal, productMode, route, ballersMobile, platform]);

  useEffect(() => {
    setBackgroundActive(!platform && !ballersMobile && productMode === "matchday", platform || ballersMobile);
    return () => setBackgroundActive(false);
  }, [ballersMobile, platform, productMode]);

  useLayoutEffect(() => {
    const header = mobileHeader.current;
    if (!header) return;
    const shell = header.closest(".mc-shell");
    const measure = () => shell.style.setProperty("--mc-header-height", header.offsetHeight + "px");
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(header);
    return () => { observer.disconnect(); shell.style.removeProperty("--mc-header-height"); };
  }, [ballersMobile, platform, productMode]);

  function navigateMatchdayTab(tab) {
    if (ballersMobile && routeHref.current === window.location.href && route.tab === tab && !adminOpen && mobileDestination(route) === "tab" && !route.panel) return;
    const view = ballersMobile ? dockViews.current.get(tab) : null;
    go(view?.route || { tab }, { dockPosition: view?.top, primary: true });
  }

  function navigateDesktopTab(tab) {
    if (tab === "calendar") browseMatches("calendar");
    else navigateMatchdayTab({ record: TABS.RECORD, leaderboard: TABS.LEADERBOARD }[tab] || tab);
  }

  function switchProductMode(nextMode, destination, adminEntry = false) {
    go(nextMode === "clubs" ? { tab: "clubs", section: destination } : { tab: destination || "home" });
    setClubsAdminEntry(adminEntry);
  }

  function browseMatches(section, filters = {}) { go({ tab: "matches", section, ...filters }); }
  function browseFixtures() { browseMatches("fixtures"); }
  function browseResults() { browseMatches("results"); }

  function openMatchDetail(matchId, detail = null, replace = false) {
    if (ballersMobile && platform && isSignedIn && matchId) {
      // Start reading while the lazy detail view loads. Its resource shares the same request.
      void api(`/matches/${matchId}`).catch(() => {});
    }
    go({ ...(route.tab === "matches" ? route : {}), tab: "matches", match: matchId, detail, action: null, fixture: null, panel: null, ballot: null, highlight: null }, { returnable: true, replace });
  }

  function openFixture(fixtureId) {
    go({ tab: "matches", section: "fixtures", club: ballersMobile ? null : route.club, fixture: fixtureId }, { returnable: true });
  }

  function openHighlight(type, id) {
    go({ tab: "home", highlight: type + ":" + id }, { returnable: true });
  }
  function openBallot(matchId) { go({ ...route, panel: null, highlight: null, ballot: matchId }, { returnable: true }); }
  function closeBallot() { leaveDetail({ ...route, ballot: null }); }

  function setHomeAnalytics(panel) {
    if (panel === null) leaveDetail({ ...route, panel: null });
    else go({ tab: "home", panel: typeof panel === "number" ? "season-" + panel : panel },
      { returnable: true, replace: Boolean(route.panel) });
  }
  function showPlayer(playerId) { go({ tab: "players", player: playerId }, { returnable: true, replace: ballersMobile && Boolean(route.highlight || analyticsPanel) }); }

  function startRecord() {
    resetMatchForm();
    go({ ...route, tab: "matches", action: "record", match: null, fixture: null, panel: null }, { returnable: true });
  }

  function openPublicAccount(event) {
    if (route.panel === "account") return;
    const tile = polishedMobileYou && event?.currentTarget;
    if (tile) tile.focus({ preventScroll: true });
    go({ ...route, panel: "account" }, { returnable: true, primary: true });
    if (tile?.id === "bl-dock-you") setPassOrigin(tile.getBoundingClientRect());
  }
  function showSettings() {
    go({ ...route, panel: "settings" }, polishedMobileYou ? { returnable: true } : { replace: true });
  }
  function backToYou() {
    leaveDetail({ ...route, panel: "account" });
  }
  function openMobileAccountDetails(section, event) {
    setMobileAccountFocus(event.currentTarget.id);
    setMobileAccountSection(section);
    setModal(section === "pass" ? "pass" : "account");
  }
  function editOwnPlayerFromAccount() {
    if (isEditor) void openOwnProfile({ edit: true });
    else {
      closeModal();
      if (polishedMobileYou) setMobileAccountFocus("bl-you-edit-player");
      setProfileRequestMode("edit");
    }
  }
  function signOutFromAccount() {
    go({ ...route, panel: null }, { replace: true });
    void logout();
  }
  function closeAccount() {
    leaveDetail(polishedMobileYou && route.panel === "account" ? { tab: "home" } : { ...route, panel: null });
  }
  function signInForAction() { return onGuestSignIn ? onGuestSignIn() : signIn(); }

  // =========================================================
  // AUTH
  // =========================================================

  const [
    backendUser,
    setBackendUser,
  ] = useState(null);

  const [
    authLoading,
    setAuthLoading,
  ] = useState(
    Boolean(auth) || Boolean(
      import.meta.env.VITE_E2E_TEST_AUTH_SECRET &&
      new URLSearchParams(window.location.search).get("e2eRole") !== "guest",
    ),
  );
  const [signingIn, setSigningIn] = useState(false);
  const [accountSyncError, setAccountSyncError] = useState("");
  const retryAccountSync = useRef(null);

  const [
    message,
    setMessage,
  ] = useState("");

  // =========================================================
  // MAIN DATA
  // =========================================================

  const [
    players,
    setPlayers,
  ] = useState([]);

  const [
    matches,
    setMatches,
  ] = useState([]);

  const [
    news,
    setNews,
  ] = useState([]);

  const [
    leaderboard,
    setLeaderboard,
  ] = useState([]);

  const [
    loadingPlayers,
    setLoadingPlayers,
  ] = useState(true);

  const [
    loadingMatches,
    setLoadingMatches,
  ] = useState(true);

  const [
    newsLoading,
    setNewsLoading,
  ] = useState(true);


  // =========================================================
  // PLAYER PROFILE
  // =========================================================

  const [
    selectedPlayer,
    setSelectedPlayer,
  ] = useState(null);

  const [
    editingProfile,
    setEditingProfile,
  ] = useState(false);

  const [profileSaveError, setProfileSaveError] = useState("");
  function closePlayerEditor() { setEditingProfile(false); }

  const [
    profileSaving,
    setProfileSaving,
  ] = useState(false);

  const [
    profileForm,
    setProfileForm,
  ] = useState({
    name: "",
    profileImage: "",
    height: "",
    weight: "",
    position: "",
    preferredFoot: "",
    jerseyNumber: "",
    dateOfBirth: "",
    bio: "",
    backgroundVideoUrl: "",
  });

  const [
    playerReview,
    setPlayerReview,
  ] = useState(null);

  const [
    playerReviewLoading,
    setPlayerReviewLoading,
  ] = useState(false);

  // =========================================================
  // PLAYERS
  // =========================================================

  const [
    newPlayerName,
    setNewPlayerName,
  ] = useState("");

  const [
    playerActionLoading,
    setPlayerActionLoading,
  ] = useState(false);

  // =========================================================
  // MATCH FORM
  // =========================================================

  const recordingAttempt = useRef(null);
  const editSnapshot = useRef(null);
  const submittingResult = useRef(false);

  const [
    editingMatchId,
    setEditingMatchId,
  ] = useState(null);

  const [
    date,
    setDate,
  ] = useState(
    localDateString()
  );

  const [
    matchName,
    setMatchName,
  ] = useState("");

  const [
    teamALabel,
    setTeamALabel,
  ] = useState("Team A");

  const [
    teamBLabel,
    setTeamBLabel,
  ] = useState("Team B");

  const [
    teams,
    setTeams,
  ] = useState({});

  const [
    goals,
    setGoals,
  ] = useState({});

  const [
    assists,
    setAssists,
  ] = useState({});

  const [
    ownGoals,
    setOwnGoals,
  ] = useState({});

  const [legacyMatchContext,setLegacyMatchContext] = useState(null);
  const [bookedFixture, setBookedFixture] = useState(null);
  const [performanceCodes,setPerformanceCodes] = useState({});

  const [
    savingMatch,
    setSavingMatch,
  ] = useState(false);

  // =========================================================
  // ADMIN
  // =========================================================

  const [
    editorRequests,
    setEditorRequests,
  ] = useState([]);

  // Empty request arrays are meaningful only after the authorized read succeeds.
  const [editorRequestsStatus, setEditorRequestsStatus] = useState("idle");
  const [activeEditorsStatus, setActiveEditorsStatus] = useState("idle");

  const [
    activeEditors,
    setActiveEditors,
  ] = useState([]);

  const [
    adminLoading,
    setAdminLoading,
  ] = useState(false);

  const [
    editorsLoading,
    setEditorsLoading,
  ] = useState(false);

  const [
    adminActionLoading,
    setAdminActionLoading,
  ] = useState(false);

  // =========================================================
  // PERMISSIONS
  // =========================================================

  const polishedMobileYou = ballersMobile && platform && isSignedIn;

  const isAdmin = isSignedIn && backendUser?.role === "admin";

  const linkedPlayerId = isSignedIn ? backendUser?.playerProfile : null;
  const clasicoSide = linkedPlayerId
    ? players.find(player => sameId(player._id, linkedPlayerId))?.clasicoSide ?? backendUser?.clasicoSide
    : "";
  useEffect(() => () => { ownProfileRequest.current = null; }, [backendUser?.id, linkedPlayerId]);

  const isEditor = isSignedIn && (backendUser?.role === "editor" || isAdmin);

  const hasPendingRequest =
    backendUser?.accessRequest ===
    "pending";

  // =========================================================
  // AUTH STATE
  // =========================================================

  useEffect(() => {
    const testSecret = import.meta.env.VITE_E2E_TEST_AUTH_SECRET;
    if (!auth && !testSecret) return;

    let active = true;
    let unsubscribe;
    let testHeaders;
    let lastAccount = null;

    const accountSync = createAccountSync({
      onIdentity(user) {
        lastAccount = null;
        setAuthUser(user);
        setBackendUser(null);
        setAccountSyncError("");
        setAuthLoading(Boolean(user));
      },
      onStart({ background }) {
        if (!background) {
          setAccountSyncError("");
          setAuthLoading(true);
        }
      },
      async load(firebaseUser, signal) {
        if (testHeaders) return fetchMatchdayAccount(matchdayApiBase(), testHeaders, signal);
        async function loadWithToken(forceRefresh) {
          const token = await firebaseUser.getIdToken(forceRefresh);
          signal.throwIfAborted();
          return fetchMatchdayAccount(matchdayApiBase(), { Authorization: `Bearer ${token}` }, signal);
        }
        try {
          return await loadWithToken(false);
        } catch (error) {
          if (error?.status === 401 && !signal.aborted) return loadWithToken(true);
          throw error;
        }
      },
      onResult(user, { recovered, background }) {
        const changedPermissions = lastAccount && (
          lastAccount.role !== user.role || lastAccount.accessRequest !== user.accessRequest ||
          String(lastAccount.playerProfile) !== String(user.playerProfile)
        );
        lastAccount = user;
        setBackendUser(user);
        setAccountSyncError("");
        if (changedPermissions) invalidateResources();
        if (changedPermissions || recovered && !background) refreshLiveTopics(["matchday", "news", "clubs"]);
      },
      onError(_error, { background, terminal: rejected }) {
        if (background && !rejected) return;
        if (rejected) {
          lastAccount = null;
          setBackendUser(null);
          invalidateResources();
        }
        setAccountSyncError(rejected
          ? "We couldn't verify your Matchday account. Try again or sign out and back in."
          : "Matchday is taking longer than expected to sync your account.");
      },
      onSettled({ background }) { if (!background) setAuthLoading(false); },
    });

    function retryWhenAvailable() {
      if (document.hidden) return;
      if (!accountSync.retry({ automatic: true })) void accountSync.refresh();
    }

    if (testSecret) {
      const params = new URLSearchParams(window.location.search);
      const role = params.get("e2eRole") || import.meta.env.VITE_E2E_TEST_ROLE || "viewer";
      const playerId = params.get("e2ePlayerId") || import.meta.env.VITE_E2E_TEST_PLAYER_ID || "";
      if (role === "guest") return;
      testHeaders = {
        "X-E2E-Test-Token": testSecret,
        "X-E2E-Test-Role": role,
        ...(playerId ? { "X-E2E-Test-Player-Id": playerId } : {}),
      };
      void accountSync.sync({ uid: `e2e-test:${role}:${playerId || "unlinked"}`, displayName: `Playwright ${role}` });
    } else {
      unsubscribe = onIdTokenChanged(auth, user => {
        if (active && !accountSync.sync(user) && user) void accountSync.refresh();
      });

      // The Ballers entry handles its own provider return before mounting Matchday.
      if (!platform) void getRedirectResult(auth)
        .then(result => {
          if (active && result?.user && result.user.uid === auth.currentUser?.uid) {
            return accountSync.sync(result.user);
          }
        })
        .catch(error => {
          console.error("Redirect auth result error:", error);
          if (active && !auth.currentUser) {
            setAuthLoading(false);
            setMessage(error?.code === "auth/web-storage-unsupported"
              ? "Google sign-in needs browser storage enabled."
              : `${error?.code || "auth-error"}: ${error?.message || "Google sign-in could not be completed."}`);
          }
        });
    }

    retryAccountSync.current = accountSync.retry;
    window.addEventListener("online", retryWhenAvailable);
    window.addEventListener("focus", retryWhenAvailable);
    document.addEventListener("visibilitychange", retryWhenAvailable);
    return () => {
      active = false;
      accountSync.cancel();
      unsubscribe?.();
      retryAccountSync.current = null;
      window.removeEventListener("online", retryWhenAvailable);
      window.removeEventListener("focus", retryWhenAvailable);
      document.removeEventListener("visibilitychange", retryWhenAvailable);
    };
  }, [platform]);

  const accountId = isSignedIn ? backendUser?.id : null;
  const matchdayActive = productMode === "matchday";
  const primaryTabsActive = matchdayActive && !inboxOnly && activeTab !== TABS.ADMIN;
  const showBallot = Boolean(route.ballot && !signingInOverlay);
  const showFixture = Boolean(route.fixture && route.section === "fixtures" && (!ballersMobile || !showBallot));
  const showPanel = Boolean(route.panel && (!ballersMobile || (!showBallot && !showFixture)));
  // ActiveWorkspace remounts App on a community or account change. Keep drafts in memory only.
  const earth = useEarthEntrance(accountId);
  const inboxCommunity = brand.founding ? "founding" : new URLSearchParams(window.location.search).get("community");
  const wrappedScope = platform && accountId ? JSON.stringify([inboxCommunity, accountId, linkedPlayerId || ""]) : "";
  const inboxMemory = useMemo(() => new Map([["account", accountId], ["role", backendUser?.role], ["community", inboxCommunity]]), [accountId, backendUser?.role, inboxCommunity]);
  const inbox = polishedMobileYou && showPanel && inboxTitles[route.panel];
  const desktopInbox = platform && !ballersMobile && showPanel && !modal && !showBallot && !showFixture && !route.match && inboxTitles[route.panel];
  const analyticsPanel = (platform || ballersMobile) && showPanel && route.tab === "home" && /^(goals|seasons|season-)/.test(route.panel)
    ? route.panel.startsWith("season-") ? Number(route.panel.slice(7)) : route.panel : null;
  const showHighlights = ballersMobile && Boolean(route.highlight) && !showBallot && !showPanel && !modal;
  const blockMobilePage = ballersMobile && Boolean(showHighlights || showBallot || showFixture || showPanel || modal || signingInOverlay || profileRequestMode);

  useEffect(() => {
    if (!authLoading && (ballersMobile || productMode === "clubs" || !loadingMatches || accountSyncError)) onWorkspaceReady?.();
  }, [ballersMobile, authLoading, loadingMatches, accountSyncError, onWorkspaceReady, productMode]);

  useEffect(() => {
    archivePages.current.clear();
  }, [refreshKey]);

  useEffect(() => {
    const changed = event => {
      const path = event.detail?.path;
      if (!path || /^\/(matches|players|admin\/gg|rating-disputes)(\/|$)/.test(path)) {
        refreshLiveTopics(["matchday"]);
      } else if (/^\/news\/(generate\/|[^/]+$)/.test(path)) {
        refreshLiveTopics(["news"]);
      }
    };
    window.addEventListener("gg-data-changed", changed);
    return () => window.removeEventListener("gg-data-changed", changed);
  }, []);

  useEffect(() => {
    if (!accountId) return undefined;
    return subscribeToAccountUpdates();
  }, [accountId]);

  useEffect(() => {
    if (!matchdayActive || inboxOnly) return undefined;
    let active = true;
    api("/players", { publicRead: true }).then(latest => {
      if (!active || !Array.isArray(latest)) return;
      setPlayersError("");
      setPlayers(latest);
      setSelectedPlayer(current => current
        ? latest.find(player => sameId(player._id, current._id)) || null
        : null);
    }).catch(error => { if (active) setPlayersError(error.message || "Could not load players."); })
      .finally(() => { if (active) setLoadingPlayers(false); });
    return () => { active = false; };
  }, [matchdayActive, refreshKey, inboxOnly]);

  useEffect(() => {
    if (!primaryTabsActive) return undefined;
    let active = true;
    const loaded = archivePages.current;
    const pages = Array.from({ length: archivePage }, async (_, index) => {
      const page = index + 1;
      if (loaded.has(page)) return loaded.get(page);
      const matches = await api(`/matches?page=${page}&limit=50`, { publicRead: true });
      if (active) loaded.set(page, matches);
      return matches;
    });
    Promise.all(pages).then(results => {
      if (!active) return;
      setArchiveError("");
      const rows = [...new Map(results.flat().map(match => [match._id, match])).values()];
      setMatches(rows);
      // A full page containing just one UTC day may have more results on the next page.
      const moreToday = rows.length === archivePage * 50 &&
          matchDateKey(rows[0].date) && matchDateKey(rows[0].date) === matchDateKey(rows.at(-1).date);
      setLatestDayComplete(!moreToday);
      if (ballersMobile && platform && isSignedIn && moreToday) {
        setArchivePage(archivePage + 1);
      }
    }).catch(error => {
      if (active) setArchiveError(error.message || "Could not load matches.");
    }).finally(() => {
      if (active) setLoadingMatches(false);
    });
    return () => { active = false; };
  }, [primaryTabsActive, archivePage, archiveRetry, refreshKey, ballersMobile, platform, isSignedIn]);

  useEffect(() => {
    if (!primaryTabsActive) return undefined;
    let active = true;
    api("/stats/overview", { publicRead: true }).then(data => { if (active) setOverview(data); }).catch(() => {});
    return () => { active = false; };
  }, [primaryTabsActive, refreshKey]);

  useEffect(() => {
    if (!primaryTabsActive) return undefined;
    let active = true;
    api(`/news?limit=${platform ? 12 : 6}`, { publicRead: true }).then(data => {
      if (active) {
        setNews(Array.isArray(data) ? data : []);
        setNewsError("");
      }
    }).catch(error => { if (active) setNewsError(error.message); })
      .finally(() => { if (active) setNewsLoading(false); });
    return () => { active = false; };
  }, [primaryTabsActive, platform, newsRevision, newsRetry]);

  useEffect(() => {
    if (!primaryTabsActive) return undefined;
    let active = true;
    api("/stats/leaderboard", { publicRead: true }).then(data => {
      if (active) setLeaderboard(Array.isArray(data.leaderboard) ? data.leaderboard : []);
    }).catch(error => { if (active) console.error(error); })
      .finally(() => { if (active) setShowcaseStatsReady(true); });
    return () => { active = false; };
  }, [primaryTabsActive, refreshKey]);

  // Update open player profiles, roster cards and admin controls without
  // remounting tabs or forcing a full browser reload.
  useEffect(() => {
    let active = true;
    const onProfile = async id => {
      try {
        const updated = await api("/players/" + encodeURIComponent(id));
        if (!active) return;
        setPlayers(current => current.map(player => String(player._id) === String(id) ? updated : player));
        setBackendUser(current => current?.playerProfile && sameId(current.playerProfile, id)
          ? { ...current, clasicoSide: updated.clasicoSide }
          : current);
        setSelectedPlayer(current => current && String(current._id) === String(id) ? updated : current);
      } catch { /* Reconnect reconciliation handles transient errors. */ }
    };
    const unsubscribe = subscribeToProfileUpdates({ onProfile });
    return () => { active = false; unsubscribe(); };
  }, []);



  // =========================================================
  // LOGIN / LOGOUT
  // =========================================================

  async function signIn() {
    if (!auth) {
      setMessage("Sign-in is not configured for this environment yet.");
      return;
    }

    try {
      setMessage("");
      setSigningIn(true);
      setAuthLoading(true);

      // Popup auth works across desktop and mobile Chrome. Firebase
      // recommends it as the alternative when redirect auth is affected
      // by browser storage restrictions.
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      console.error("Google sign-in error:", error);

      let finalError = error;

      const canFallbackToRedirect = [
        "auth/popup-blocked",
        "auth/popup-timeout",
        "auth/operation-not-supported-in-this-environment",
        "auth/cancelled-popup-request",
      ].includes(error?.code);

      if (canFallbackToRedirect) {
        try {
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch (redirectError) {
          console.error(
            "Google redirect fallback error:",
            redirectError,
          );
          setAuthLoading(false);
          finalError = redirectError;
        }
      } else {
        setAuthLoading(false);
      }

      setMessage(
        finalError?.code === "auth/popup-closed-by-user"
          ? "Sign-in cancelled."
          : `${finalError?.code || "auth-error"}: ${finalError?.message || "Google sign-in failed."}`,
      );
    } finally {
      setSigningIn(false);
    }
  }

  async function logout() {
    if (onSignOut) return onSignOut();
    try {
      await signOut(auth);
      closeModal();
      closePlayerEditor();

      setBackendUser(null);

      setAdminOpen(false);
      setMessage(
        "Signed out."
      );
    } catch (error) {
      console.error(error);

      setMessage(
        "Could not sign out."
      );
    }
  }

  // =========================================================
  // EDITOR REQUEST
  // =========================================================

  async function requestEditorAccess() {
    if (!isSignedIn) {
      setMessage(
        "Sign in first."
      );
      return;
    }

    try {
      const response =
        await authenticatedFetch(
          `${API_URL}/auth/request-editor`,
          {
            method:
              "POST",
            headers: {
              "Content-Type":
                "application/json",
            },
          }
        );

      const data =
        await response.json();

      if (!response.ok) {
        throw new Error(
          data.message ||
            "Could not submit request."
        );
      }

      const updated = data.user;
      if (updated) setBackendUser(current => current && sameId(current.id, updated.id ?? updated._id)
        ? { ...current, role: updated.role, accessRequest: updated.accessRequest }
        : current);

      setMessage(
        "Editor access request submitted."
      );
    } catch (error) {
      console.error(error);

      setMessage(
        error.message ||
          "Could not submit editor request."
      );
    }
  }

  // =========================================================
  // PLAYER ACTIONS
  // =========================================================

  async function addPlayer(
    event
  ) {
    event.preventDefault();

    if (platform) return;
    if (!isEditor) {
      setMessage(
        "Editor access required."
      );
      return;
    }

    const name =
      newPlayerName.trim();

    if (!name) {
      setMessage(
        "Enter a player name."
      );
      return;
    }

    try {
      setPlayerActionLoading(
        true
      );

      const created = await api("/players", { method: "POST", body: { name } });
      setPlayers(current => current.some(player => sameId(player._id, created._id))
        ? current
        : [...current, created].sort((a, b) => a.name.localeCompare(b.name)));
      setNewPlayerName("");

      setMessage(
        `${name} added.`
      );
    } catch (error) {
      console.error(error);

      setMessage(
        error.message ||
          "Could not add player."
      );
    } finally {
      setPlayerActionLoading(
        false
      );
    }
  }

  async function deletePlayer(
    playerId
  ) {
    if (!isEditor) {
      setMessage(
        "Editor access required."
      );
      return;
    }

    const player =
      players.find(
        (item) =>
          sameId(
            item._id,
            playerId
          )
      );

    if (!player) return;

    if (
      !window.confirm(
        `Delete ${player.name}?`
      )
    ) {
      return;
    }

    try {
      await api("/players/" + encodeURIComponent(playerId), { method: "DELETE" });
      setPlayers(current => current.filter(player => !sameId(player._id, playerId)));
      setSelectedPlayer(null);
      setPlayerReview(null);

      setMessage(
        `${player.name} deleted.`
      );
    } catch (error) {
      console.error(error);

      setMessage(
        error.message ||
          "Could not delete player."
      );
    }
  }

  // =========================================================
  // PROFILE
  // =========================================================

  async function openOwnProfile({ edit = false } = {}) {
    if (!linkedPlayerId || ownProfileRequest.current) return;
    const request = {};
    ownProfileRequest.current = request;
    setOwnProfileError("");
    setOpeningOwnProfile(true);
    try {
      const player = players.find(entry => sameId(entry._id, linkedPlayerId)) ||
        await api("/players/" + encodeURIComponent(linkedPlayerId));
      if (ownProfileRequest.current !== request) return;
      showPlayer(player._id);
      openPlayerProfile(player);
      if (edit && isEditor) openPlayerEditor();
    } catch (error) {
      if (ownProfileRequest.current === request) {
        setOwnProfileError(error.status === 404 ? "Your linked player profile could not be found." : "Couldn’t open your profile. Try again.");
      }
    } finally {
      if (ownProfileRequest.current === request || !ownProfileRequest.current) setOpeningOwnProfile(false);
      if (ownProfileRequest.current === request) ownProfileRequest.current = null;
    }
  }

  function openPlayerProfile(player) {
    setProfileFocusRequest(previous => ({ version: (previous?.version || 0) + 1 }));
    setSelectedPlayer(
      player
    );

    setEditingProfile(
      false
    );

    setPlayerReview(null);

    setProfileForm({
      name:
        player.name ||
        "",

      profileImage:
        player.profileImage ||
        "",

      height:
        player.height ??
        "",

      weight:
        player.weight ??
        "",

      position:
        player.position ||
        "",

      preferredFoot:
        player.preferredFoot ||
        "",

      jerseyNumber:
        player.jerseyNumber ??
        "",

      dateOfBirth:
        player.dateOfBirth
          ? new Date(
              player.dateOfBirth
            )
              .toISOString()
              .split("T")[0]
          : "",

      bio:
        player.bio ||
        "",
      backgroundVideoUrl:
        player.backgroundVideoUrl ||
        "",
    });


  }

  function openPlayerEditor() {
    if (!isEditor) return;
    setProfileSaveError("");
    setEditingProfile(true);
  }

  async function updatePlayerOvrAttributes(playerId, pace, physical) {
    if (!isAdmin) {
      setMessage("Admin access required.");
      throw new Error("Admin access required.");
    }

    const response = await authenticatedFetch(
      `${API_URL}/players/${playerId}/ovr-attributes`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pace, physical }),
      },
    );

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.message || "Could not update player OVR attributes.");
    }

    setPlayers(current =>
      current.map(player =>
        sameId(player._id, data.player?._id) ? data.player : player,
      ),
    );
    setSelectedPlayer(current =>
      current && sameId(current._id, data.player?._id) ? data.player : current,
    );
    invalidate();
    setMessage("Player OVR attributes updated.");
    return data;
  }

  async function updatePlayerBackgroundVideo(playerId, backgroundVideoUrl) {
    if (!isAdmin) {
      setMessage("Admin access required.");
      throw new Error("Admin access required.");
    }

    const response = await authenticatedFetch(
      `${API_URL}/players/${playerId}/background-video`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ backgroundVideoUrl }),
      },
    );

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.message || "Could not update player background video.");
    }

    setPlayers(current =>
      current.map(player =>
        sameId(player._id, data._id) ? data : player,
      ),
    );

    setSelectedPlayer(current =>
      current && sameId(current._id, data._id) ? data : current,
    );

    invalidate();
    setMessage(backgroundVideoUrl ? "Player background video updated." : "Player background video cleared.");
    return data;
  }

  async function loadPlayerReview(
    playerId
  ) {
    try {
      setPlayerReviewLoading(
        true
      );

      const response =
        await authenticatedFetch(
          `${API_URL}/news/player/${playerId}`,
          {
            method:
              "POST",
            headers: {
              "Content-Type":
                "application/json",
            },
          }
        );

      const data =
        await response.json();

      if (!response.ok) {
        throw new Error(
          data.message ||
            "Could not generate review."
        );
      }

      setPlayerReview(
        data
      );
    } catch (error) {
      console.error(error);

      setMessage(
        error.message ||
          "Could not generate review."
      );
    } finally {
      setPlayerReviewLoading(
        false
      );
    }
  }

  async function savePlayerProfile(
    event
  ) {
    event.preventDefault();
    if (profileSaving) return;

    if (
      !isEditor ||
      !selectedPlayer
    ) {
      setProfileSaveError(
        "Editor access required."
      );
      return;
    }

    try {
      setProfileSaving(true);
      setProfileSaveError("");

      const updated = await api("/players/" + encodeURIComponent(selectedPlayer._id), {
        method: "PUT",
        body: profileForm,
      });
      setPlayers(current => current.map(player => sameId(player._id, updated._id) ? { ...player, ...updated } : player));
      setSelectedPlayer(updated);
      setEditingProfile(false);

      setMessage(
        "Player profile updated."
      );
    } catch (error) {
      console.error(error);

      setProfileSaveError(
        error.message ||
          "Could not update profile."
      );
    } finally {
      setProfileSaving(
        false
      );
    }
  }

  // =========================================================
  // MATCH FORM
  // =========================================================

  function resetMatchForm() {
    recordingAttempt.current = null;
    editSnapshot.current = null;
    setEditingMatchId(null);
    setBookedFixture(null);
    setDate(
      localDateString()
    );
    setMatchName("");
    setTeamALabel("Team A");
    setTeamBLabel("Team B");
    setTeams({});
    setGoals({});
    setAssists({});
    setEventMinutes({});
    setOwnGoals({});
    setLegacyMatchContext(null);
    setPerformanceCodes({});
  }

  function chooseBookedFixture(fixture) {
    setBookedFixture(fixture);
    if (!fixture) return;
    setDate(fixture.date);
    setMatchName("Clubs · " + fixture.clubA + " vs " + fixture.clubB);
    setTeamALabel(fixture.clubA);
    setTeamBLabel(fixture.clubB);
    setTeams({});
    setGoals({});
    setAssists({});
    setEventMinutes({});
    setOwnGoals({});
    setPerformanceCodes({});
  }

  function setPlayerTeam(
    playerId,
    team
  ) {
    const id =
      String(playerId);

    setTeams(
      (current) => {
        if (
          current[id] ===
          team
        ) {
          const next = {
            ...current,
          };

          delete next[id];

          return next;
        }

        return {
          ...current,
          [id]:
            team,
        };
      }
    );
  }

  function changeCount(
    setter,
    playerId,
    amount
  ) {
    const id =
      String(playerId);

    const kind = setter === setGoals ? "goal" : setter === setAssists ? "assist" : null;
    if (kind && amount < 0) {
      const key = id + ":" + kind;
      const count = Math.max(0, ((kind === "goal" ? goals : assists)[id] || 0) + amount);
      setEventMinutes(current => current[key] ? { ...current, [key]: current[key].slice(0, count) } : current);
    }

    setter(
      (current) => ({
        ...current,

        [id]:
          Math.max(
            0,
            (
              current[id] ||
              0
            ) + amount
          ),
      })
    );
  }

  function startEditingMatch(
    match
  ) {
    if (!isEditor) {
      return;
    }

    setPerformanceCodes(Object.fromEntries((match.participants||[]).map(p=>[String(p.player?._id||p.player),Array.isArray(p.performanceCodes)?p.performanceCodes:[]])));
    const nextTeams =
      {};

    const nextGoals =
      {};

    const nextAssists =
      {};

    const nextOwnGoals =
      {};

    for (
      const participant of
        match.participants ||
        []
    ) {
      const id =
        participant.player?._id ||
        participant.player;

      if (id) {
        nextTeams[
          String(id)
        ] =
          participant.team;
        nextOwnGoals[String(id)] = Number(participant.ownGoals || 0);
      }
    }

    for (
      const event of
        match.events ||
        []
    ) {
      const id =
        event.player?._id ||
        event.player;

      if (!id) continue;

      const key =
        String(id);

      if (
        event.type ===
        "goal"
      ) {
        nextGoals[key] =
          (
            nextGoals[key] ||
            0
          ) + 1;
      }

      if (
        event.type ===
        "assist"
      ) {
        nextAssists[key] =
          (
            nextAssists[key] ||
            0
          ) + 1;
      }
    }

    const minutes = {};
    for (const entry of match.events || []) {
      const key = String(entry.player?._id ?? entry.player) + ":" + entry.type;
      (minutes[key] ||= []).push(entry.minute ?? "");
    }
    setEventMinutes(minutes);
    editSnapshot.current = match.updatedAt;
    setEditingMatchId(
      match._id
    );

    setDate(matchDateKey(match.date));

    setMatchName(
      match.name ||
        ""
    );

    setTeamALabel(
      match.teamA?.label ||
        "Team A"
    );

    setTeamBLabel(
      match.teamB?.label ||
        "Team B"
    );

    setTeams(
      nextTeams
    );

    setGoals(
      nextGoals
    );

    setAssists(
      nextAssists
    );

    setOwnGoals(
      nextOwnGoals
    );

    const isLegacyMatch = !(match.events || []).length && !(match.participants || []).some((participant) => Number(participant.ownGoals || 0) > 0);
    setLegacyMatchContext(isLegacyMatch ? {teamA:Number(match.teamA?.score||0),teamB:Number(match.teamB?.score||0),teams:nextTeams} : null);

    go({ ...route, tab: "matches", action: "record", match: null, fixture: null }, { returnable: true });
  }

  const showProfile = useEffectEvent(openPlayerProfile);
  const [profileLoad, setProfileLoad] = useState({ id: null, error: "" });
  const [profileRetry, setProfileRetry] = useState(0);
  const cachedPlayer = players.find(player => sameId(player._id, route.player));
  useEffect(() => {
    const id = route.player;
    if (!id || sameId(id, selectedPlayer?._id)) return;
    let active = true;
    if (cachedPlayer) {
      showProfile(cachedPlayer);
      return;
    }
    api("/players/" + encodeURIComponent(id), { publicRead: true }).then(player => {
      if (active) showProfile(player);
    }).catch(error => {
      if (active) setProfileLoad({ id, error: error.message || "Could not load the player profile." });
    });
    return () => { active = false; };
  }, [route.player, selectedPlayer?._id, cachedPlayer, profileRetry]);

  const teamAPlayers = [];
  const teamBPlayers = [];
  const assignedPlayers = [];
  for (const player of players) {
    const team = teams[String(player._id)];
    if (team === "A") teamAPlayers.push(player);
    else if (team === "B") teamBPlayers.push(player);
    else continue;
    assignedPlayers.push(player);
  }

  const teamANormalScore =
    teamAPlayers.reduce(
      (total, player) =>
        total + (goals[String(player._id)] || 0),
      0
    );

  const teamBNormalScore =
    teamBPlayers.reduce(
      (total, player) =>
        total + (goals[String(player._id)] || 0),
      0
    );

  const teamAOwnGoals =
    teamBPlayers.reduce(
      (total, player) =>
        total + (ownGoals[String(player._id)] || 0),
      0
    );

  const teamBOwnGoals =
    teamAPlayers.reduce(
      (total, player) =>
        total + (ownGoals[String(player._id)] || 0),
      0
    );

  const legacyTeamsUnchanged = legacyMatchContext && players.every((player) => (teams[String(player._id)] || null) === (legacyMatchContext.teams[String(player._id)] || null));
  const legacyEventsUntouched = legacyMatchContext && teamANormalScore + teamBNormalScore + teamAOwnGoals + teamBOwnGoals === 0;
  const legacyScoreActive = Boolean(legacyMatchContext && legacyTeamsUnchanged && legacyEventsUntouched);
  const teamAScore = legacyScoreActive ? legacyMatchContext.teamA : teamANormalScore + teamAOwnGoals;
  const teamBScore = legacyScoreActive ? legacyMatchContext.teamB : teamBNormalScore + teamBOwnGoals;

  const totalGoals =
    teamAScore +
    teamBScore;

  const totalAssists =
    assignedPlayers.reduce(
      (
        total,
        player
      ) =>
        total +
        (
          assists[
            String(
              player._id
            )
          ] ||
          0
        ),
      0
    );

  function buildEvents() {
    const events = [];

    assignedPlayers.forEach(
      (player) => {
        const id =
          String(
            player._id
          );

        const playerGoals =
          goals[id] ||
          0;

        const playerAssists =
          assists[id] ||
          0;

        for (
          let i = 0;
          i <
          playerGoals;
          i += 1
        ) {
          events.push({
            player:
              player._id,
            type:
              "goal",
            minute: eventMinutes[id + ":goal"]?.[i] === "" ? undefined : eventMinutes[id + ":goal"]?.[i],
          });
        }

        for (
          let i = 0;
          i <
          playerAssists;
          i += 1
        ) {
          events.push({
            player:
              player._id,
            type:
              "assist",
            minute: eventMinutes[id + ":assist"]?.[i] === "" ? undefined : eventMinutes[id + ":assist"]?.[i],
          });
        }
      }
    );

    return events;
  }

  async function saveMatch(
    event, detectionVersion
  ) {
    event.preventDefault();

    if (!isEditor) {
      setMessage(
        "Editor access required."
      );
      return;
    }

    if (
      teamAPlayers.length ===
      0 ||
      teamBPlayers.length ===
      0
    ) {
      setMessage(
        "Both sides need at least one player."
      );
      return;
    }

    if (
      totalAssists >
      totalGoals
    ) {
      setMessage(
        "Assists cannot be greater than total goals."
      );
      return;
    }

    if (submittingResult.current) return;
    submittingResult.current = true;
    try {
      setSavingMatch(true);

      const payload = {
        date,
        detectionVersion,
        ...(bookedFixture && !editingMatchId ? { clubFixtureId: bookedFixture.id } : {}),

        name:
          matchName.trim() ||
          "Football Match",

        teamA: {
          label:
            teamALabel.trim() ||
            "Team A",

          score:
            teamAScore,
        },

        teamB: {
          label:
            teamBLabel.trim() ||
            "Team B",

          score:
            teamBScore,
        },

        participants:
          assignedPlayers.map(
            (player) => ({
              player:
                player._id,
              performanceCodes: performanceCodes[String(player._id)] || [],
              ownGoals: ownGoals[String(player._id)] || 0,
              team:
                teams[
                  String(
                    player._id
                  )
                ],
            })
          ),

        events:
          buildEvents(),
      };

      if (editingMatchId) {
        if (editSnapshot.current) payload.expectedUpdatedAt = editSnapshot.current;
      } else {
        // Reuse an intent only while retrying this unchanged form.
        const snapshot = JSON.stringify(payload);
        if (recordingAttempt.current?.snapshot !== snapshot) {
          recordingAttempt.current = { snapshot, id: crypto.randomUUID() };
        }
        payload.submissionId = recordingAttempt.current.id;
      }

      const url =
        editingMatchId
          ? `${API_URL}/matches/${editingMatchId}`
          : `${API_URL}/matches`;

      const method =
        editingMatchId
          ? "PUT"
          : "POST";

      const response =
        await authenticatedFetch(
          url,
          {
            method,

            headers: {
              "Content-Type":
                "application/json",
            },

            body:
              JSON.stringify(
                payload
              ),
          }
        );

      const data =
        await response.json();

      if (!response.ok) {
        throw new Error(
          data.message ||
            "Could not save match."
        );
      }

      const savedMessage = editingMatchId ? "Match updated." : "Match recorded.";
      let clubMessage = "";
      if (data.clubsSyncPending) {
        clubMessage = " Clubs synchronization is pending.";
      } else if (data.clubResult === "booked" || data.clubResult === "unbooked") {
        clubMessage = data.clubResult === "booked"
          ? " The booked Club fixture is complete." : " Saved in Clubs as an unbooked result.";
      } else if (!data.replayed && !data.refreshPending && /\bclubs\b/i.test(payload.name)) {
        clubMessage = " No Club result was linked. Check the Club names and player contracts on the match date.";
      }
      refreshLiveTopics(["matchday", "news"]);
      resetMatchForm();
      if (fullRecord && window.history.state?.ggBack === navigationId && window.history.state?.ggFrom === "Match centre") {
        leaveDetail({ tab: TABS.HOME });
      } else go({ ...route, action: null }, { replace: true });
      setMessage(savedMessage + clubMessage + (data.refreshPending ? " Some match details could not refresh. Check Matches before making changes." : ""));
      return true;
    } catch (error) {
      console.error(error);

      setMessage(
        error.message ||
          "Could not save match."
      );
    } finally {
      submittingResult.current = false;
      setSavingMatch(false);
    }
  }

  async function deleteMatch(
    matchId
  ) {
    if (!isEditor) {
      return;
    }

    if (
      !window.confirm(
        "Delete this match permanently?"
      )
    ) {
      return;
    }

    try {
      const response =
        await authenticatedFetch(
          `${API_URL}/matches/${matchId}`,
          {
            method:
              "DELETE",
          }
        );

      const data =
        await response.json();

      if (!response.ok) {
        throw new Error(
          data.message ||
            "Could not delete match."
        );
      }

      if (
        sameId(
          editingMatchId,
          matchId
        )
      ) {
        resetMatchForm();
      }

      refreshLiveTopics(["matchday", "news"]);
      setMessage(
        "Match deleted."
      );
    } catch (error) {
      console.error(error);

      setMessage(
        error.message ||
          "Could not delete match."
      );
    }
  }

  // =========================================================
  // ADMIN
  // =========================================================

  async function loadEditorRequests() {
    if (!isAdmin) return;

    try {
      setAdminLoading(true);
      setEditorRequestsStatus("loading");

      const response =
        await authenticatedFetch(
          `${API_URL}/auth/admin/requests`
        );

      const data =
        await response.json();

      if (!response.ok) {
        throw new Error(
          data.message ||
            "Could not load requests."
        );
      }

      if (!Array.isArray(data)) throw new Error("Could not verify editor requests.");
      setEditorRequests(data);
      setEditorRequestsStatus("loaded");
    } catch (error) {
      setEditorRequestsStatus("error");
      console.error(error);

      setMessage(
        error.message ||
          "Could not load editor requests."
      );
    } finally {
      setAdminLoading(false);
    }
  }

  async function loadActiveEditors() {
    if (!isAdmin) return;

    try {
      setEditorsLoading(true);
      setActiveEditorsStatus("loading");

      const response =
        await authenticatedFetch(
          `${API_URL}/auth/admin/editors`
        );

      const data =
        await response.json();

      if (!response.ok) {
        throw new Error(
          data.message ||
            "Could not load editors."
        );
      }

      if (!Array.isArray(data)) throw new Error("Could not verify active editors.");
      setActiveEditors(data);
      setActiveEditorsStatus("loaded");
    } catch (error) {
      setActiveEditorsStatus("error");
      console.error(error);

      setMessage(
        error.message ||
          "Could not load editors."
      );
    } finally {
      setEditorsLoading(false);
    }
  }

  useEffect(() => {
    if (
      activeTab ===
        TABS.ADMIN &&
      isAdmin
    ) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Synchronize remote administrative data on tab entry.
      loadEditorRequests();
      loadActiveEditors();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- These loaders use the current Firebase account and stable state setters; entering Admin refreshes them.
  }, [
    activeTab,
    isAdmin,
  ]);

  async function handleEditorRequest(
    userId,
    action
  ) {
    if (!isAdmin) return;

    const label =
      action ===
      "approve"
        ? "approve"
        : "reject";

    if (
      !window.confirm(
        `Are you sure you want to ${label} this request?`
      )
    ) {
      return;
    }

    try {
      setAdminActionLoading(
        true
      );

      const response =
        await authenticatedFetch(
          `${API_URL}/auth/admin/requests/${userId}/${action}`,
          {
            method:
              "POST",
          }
        );

      const data =
        await response.json();

      if (!response.ok) {
        throw new Error(
          data.message ||
            `Could not ${label} request.`
        );
      }

      await Promise.all([
        loadEditorRequests(),
        loadActiveEditors(),
      ]);

      setMessage(
        data.message ||
          `Request ${label}d.`
      );
    } catch (error) {
      console.error(error);

      setMessage(
        error.message ||
          `Could not ${label} request.`
      );
    } finally {
      setAdminActionLoading(
        false
      );
    }
  }

  async function revokeEditor(
    userId
  ) {
    if (!isAdmin) return;

    const editor =
      activeEditors.find(
        (item) =>
          sameId(
            item._id,
            userId
          )
      );

    if (!editor) return;

    if (
      !window.confirm(
        `Remove editor access from ${
          editor.name ||
          editor.email
        }?`
      )
    ) {
      return;
    }

    try {
      setAdminActionLoading(
        true
      );

      const response =
        await authenticatedFetch(
          `${API_URL}/auth/admin/editors/${userId}/revoke`,
          {
            method:
              "POST",
          }
        );

      const data =
        await response.json();

      if (!response.ok) {
        throw new Error(
          data.message ||
            "Could not revoke editor access."
        );
      }

      await loadActiveEditors();

      setMessage(
        data.message ||
          "Editor access revoked."
      );
    } catch (error) {
      console.error(error);

      setMessage(
        error.message ||
          "Could not revoke editor access."
      );
    } finally {
      setAdminActionLoading(
        false
      );
    }
  }

  // =========================================================
  // RANKINGS
  // =========================================================

  // =========================================================
  // HOME
  // =========================================================

  const fitsClub = item => !route.club || [item.clubAId, item.clubBId].some(id => sameId(id, route.club));
  const linkedResults = new Set(clubMatches.filter(fitsClub).map(item => String(item.mainMatchId)));
  const desktopArchive = platform && !ballersMobile && route.tab === "matches" && route.section === "results";
  const seasonMatches = matches.filter(match => (!route.season || matchDateKey(match.date).startsWith(route.season))
    && (!route.club || linkedResults.has(String(match._id))));
  const archiveDates = desktopArchive ? [...new Set(seasonMatches.map(match => matchDateKey(match.date)))].filter(Boolean).sort().reverse() : [];
  const selectedDate = archiveDates.includes(archiveDate) ? archiveDate : "";
  const searchTerm = desktopArchive && archiveQuery.trim().toLowerCase();
  const visibleMatches = selectedDate || searchTerm ? seasonMatches.filter(match =>
    (!selectedDate || matchDateKey(match.date) === selectedDate) &&
    (!searchTerm || [match.name, match.teamA.label, match.teamB.label].some(label => label?.toLowerCase().includes(searchTerm)))
  ) : seasonMatches;
  const visibleFixtures = pendingFixtures.filter(fitsClub);
  const matchStory = route.match && news.find(article => sameId(article.match?._id || article.match, route.match));

  function openPredictions(fixtureId) {
    const destination = { tab: "clubs", section: "betting", fixture: fixtureId };
    if (platform) openFeature(destination);
    else go(destination, { returnable: true });
  }

  function openClubAction(action) {
    const section = action.subsection === "matches" ? "bookings" : action.subsection === "auctions" ? "market"
      : ballersMobile || action.section === "myClub" ? "myClub" : "overview";
    if (platform) openFeature({ tab: "clubs", section });
    else go({ tab: "clubs", section }, { returnable: ballersMobile });
  }

  const latestMatch =
    matches[0] ||
    null;

  const latestGoals =
    latestMatch?.events?.filter(
      (event) =>
        event.type ===
        "goal"
    ) || [];

  const latestScorers =
    Object.values(
      latestGoals.reduce(
        (
          result,
          event
        ) => {
          const id =
            String(
              event.player?._id ||
                event.player
            );

          if (
            !result[id]
          ) {
            result[id] = {
              name:
                event.player?.name ||
                "Player",
              goals:
                0,
            };
          }

          result[id].goals +=
            1;

          return result;
        },
        {}
      )
    ).sort(
      (a, b) =>
        b.goals -
        a.goals
    );

  const latestTopScorer =
    latestScorers[0] ||
    null;

  const totalAllTimeGoals =
    matches.reduce(
      (
        total,
        match
      ) =>
        total +
        toNumber(
          match.teamA?.score
        ) +
        toNumber(
          match.teamB?.score
        ),
      0
    );

  const currentVoteConfirmation = voteConfirmation?.accountId === accountId ? voteConfirmation : null;
  const retryMatches = () => { setArchiveRetry(value => value + 1); refreshLiveTopics(["matchday", "news"]); };
  function updateBallot(matchId, result, closeAfterVote = false) {
    refreshLiveTopics(["matchday"]);
    if (!result.voted) return;
    setVoteConfirmation(previous => ({
      accountId,
      matchIds: new Set([...(previous?.accountId === accountId ? previous.matchIds : []), String(matchId)]),
      message: result.message,
    }));
    if (closeAfterVote && readMatchdayRoute().ballot === route.ballot) {
      focusHomeAfterVote.current = route.tab === "home";
      closeBallot();
    }
  }

  // =========================================================
  // RENDER
  // =========================================================

  const Home = ballersMobile ? TouchlineHome : HomePage;
  const desktopPane = !platform && activeTab === TABS.RECORD && route.section === "calendar" && !route.action ? "calendar" : activeTab;
  const desktopTab = { matches: "record", rankings: "leaderboard" }[desktopPane] || desktopPane;
  const appearance = ballersMobile
    ? <AppearanceSettings preferences={preferences} change={changeAppearance} mobile />
    : <DesktopTheme theme={desktopTheme} onTheme={setDesktopTheme} />;
  const closeRecord = () => leaveDetail({ ...route, action: null });
  const backToJournal = () => leaveDetail({ tab: "home" });
  const openFeature = destination => {
    const jump = groupedTarget(destination, ballersMobile);
    const pageTop = !destination.section && !destination.player && !destination.club && !destination.action && !destination.panel
      && (destination.tab === "home" || Object.hasOwn(groupedSections, destination.tab));
    if (polishedMobileYou && groupedSquad && !route.panel && jump && destination.tab === "players") {
      go(destination, { replace: true, jump, dockPosition: window.scrollY });
      return;
    }
    go(destination, { returnable: true, jump,
      dockPosition: pageTop ? 0 : jump && route.tab === destination.tab ? window.scrollY : undefined });
  };
  const jumpToHome = anchor => {
    const section = anchor.slice(1);
    if (route.panel || !journal || !scrollMatchdaySection(section)) go({ tab: "home", section }, { returnable: true });
  };
  const startComparison = () => go({ tab: "players", action: "compare" }, { returnable: true });
  const openJournal = () => {
    if (!journal || route.panel) go({ tab: "home" });
    else window.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  };

  function loadMoreMatches() {
    setLoadingMatches(true);
    if (archiveError) setArchiveRetry(attempt => attempt + 1);
    else setArchivePage(page => page + 1);
  }

  const rosterPlayers = platform ? players.filter(player => player.rosterMember !== false) : players;
  const recordForm = (
    <Suspense fallback={<p role="status">Loading match form…</p>}>
    <MatchRecordForm
      key={editingMatchId || "new-match"}
      mobile={ballersMobile}
      wizard={ballersMobile || fullRecord}
      onCancelEdit={fullRecord ? closeRecord : resetMatchForm}
      onSubmit={saveMatch}
      bookedFixture={bookedFixture}
      onChooseFixture={chooseBookedFixture}
      fixtureRevision={refreshKey}
      date={date}
      setDate={setDate}
      matchName={matchName}
      setMatchName={setMatchName}
      teamALabel={teamALabel}
      setTeamALabel={setTeamALabel}
      teamBLabel={teamBLabel}
      setTeamBLabel={setTeamBLabel}
      teamAScore={teamAScore}
      teamBScore={teamBScore}
      players={editingMatchId ? players : rosterPlayers}
      teams={teams}
      setPlayerTeam={setPlayerTeam}
      goals={goals}
      setGoals={setGoals}
      assists={assists}
      setAssists={setAssists}
      ownGoals={ownGoals}
      setOwnGoals={setOwnGoals}
      performanceCodes={performanceCodes}
      setPerformanceCodes={setPerformanceCodes}
      assignedPlayers={assignedPlayers}
      totalGoals={totalGoals}
      totalAssists={totalAssists}
      savingMatch={savingMatch}
      editingMatchId={editingMatchId}
      resetMatchForm={resetMatchForm}
      changeCount={changeCount}
    />
    </Suspense>
  );
  const recordAccess = authLoading ? <p role="status">Checking organizer access…</p> : !authUser ? <>
    <p>Sign in so Matchday can check whether you have organizer access.</p>
    <button type="button" className={ballersMobile ? "mc-action" : "secondary-button"}
      onClick={signInForAction} disabled={signingIn}>Sign in</button>
  </> : !isEditor ? <p role="status">Recording a match requires organizer access.</p> : recordForm;
  const clasico = <Suspense fallback={<p role="status">Preparing El Clásico…</p>}>
    <Clasico onPlayer={showPlayer} onMatch={openMatchDetail} refreshKey={refreshKey} isSignedIn={isSignedIn} />
  </Suspense>;
  const theme = readEntryTheme(ballersMobile);
  const polishedVotes = polishedMobileYou && !adminOpen && !route.match && route.section === "votes" &&
    ["rankings", "matches"].includes(route.tab);
  const polishedBallot = polishedVotes || (polishedMobileYou && !adminOpen && !route.match &&
    (route.tab === "matches" || (route.tab === "rankings" && route.section === "awards")));
  const votesSection = <MatchdayVotes linked={Boolean(linkedPlayerId)} revision={refreshKey} onVote={openBallot} onArchive={browseResults}
    polished={polishedVotes} checkingAccount={authLoading} />;
  const directoryProps = {
    players: rosterPlayers, leaderboard, loadingPlayers, playersError, isEditor, newPlayerName, setNewPlayerName, playerActionLoading,
    addPlayer: platform ? undefined : addPlayer, linkedRoster: platform,
    mobile: ballersMobile, ownPlayer: linkedPlayerId, onPlayer: showPlayer, onOpenPlayer: player => showPlayer(player._id),
    onRetry: () => refreshLiveTopics(["matchday"]),
  };
  const polishedClubs = ballersMobile && platform && isSignedIn && !clubsAdminEntry;
  const mobileClubsPage = polishedClubs && productMode === "clubs" && ["overview", "directory"].includes(route.section);
  let clubsContent;
  if (productMode === "clubs" && authLoading && (groupedClub || route.section !== "overview")) {
    clubsContent = <section className="mc-panel"><p role="status">Checking account…</p></section>;
  } else if (productMode === "clubs" || (ballersMobile && clubsVisited)) {
    clubsContent = <ClubsMode key={clubsAdminEntry ? "admin" : "club"} onReturnToMatchday={() => switchProductMode("matchday")}
      sharedShell={ballersMobile} platform={platform} polishedMobile={polishedClubs}
      dockGestures={polishedClubs}
      mobileFooter={mobileClubsPage ? <BallersAppFooter theme={theme} onArena={() => {
        window.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
      }} backLabel="Back to Clubs top" /> : null}
      onCommunities={ballersMobile ? undefined : onCommunities} activeClubId={route.club}
      onClub={club => go({ tab: "clubs", section: platform ? "overview" : undefined, club }, {
        returnable: platform, dockPosition: polishedClubs ? 0 : platform ? window.scrollY : undefined,
      })}
      onCloseClub={() => leaveDetail({ tab: "clubs", section: "overview" })}
      onNavigateSection={section => (platform ? openFeature : go)({ tab: "clubs", section: section === "matches" ? "bookings" : section })}
      onCalendar={() => browseMatches("calendar")} onPublicFixtures={club => browseMatches("fixtures", { club })} onPublicResults={club => browseMatches("results", { club })}
      onPublicPlayer={showPlayer} onOpenFixture={openFixture} onOpenMatch={openMatchDetail}
      touchline={ballersMobile || groupedClub} requestedSection={(platform || ballersMobile) && productMode === "clubs" ? route.section : undefined} bookingView={clubFixtureView} onBookingViewChange={setClubFixtureView}
      fadePage={action => action()}
      renderGrouped={groupedClub ? (renderSection, clubTools, navigationTarget) => <GroupedJournal navigationTarget={ballersMobile ? navigationTarget : undefined} title="Clubs" tab="clubs" brand={brand}
        theme={theme} sections={clubSections} activeSection={!ballersMobile ? route.section : undefined} tools={!ballersMobile && clubTools} onNavigate={openFeature}>
        <GroupedChapters tab="clubs" sections={clubSections} renderSection={key => {
          if (!linkedPlayerId && ["myClub", "playerDesk", "betting"].includes(key)) return <div className="bl-grouped-account">
            <p>Link a player profile to use this Club feature.</p>
            <button className="bl-journal-action" type="button" onClick={openPublicAccount}>Account settings</button>
          </div>;
          return renderSection(key === "bookings" ? "matches" : key);
        }} />
        {ballersMobile && clubTools}
      </GroupedJournal> : undefined}
      onCommunitySettings={onCommunitySettings} authUser={backendUser} isAdmin={isAdmin}
      onRecordFixture={isEditor ? fixture => {
        resetMatchForm();
        chooseBookedFixture(fixture);
        go({ tab: "matches", action: "record" }, { returnable: true });
      } : undefined}
      initialPredictionFixture={route.fixture} adminEntry={clubsAdminEntry} onOpenOwnProfile={linkedPlayerId ? openOwnProfile : null}
      openingOwnProfile={openingOwnProfile} ownProfileError={linkedPlayerId ? ownProfileError : ""} />;
  }
  const polishedMatches = platform && ballersMobile && isSignedIn && route.tab === TABS.RECORD && !route.action && !adminOpen;
  const renderPane = pane => <>
      {pane === TABS.HOME && (
        <Suspense fallback={<p role="status">Opening Home…</p>}><Home embedded={journal}
          key={ballersMobile ? accountId || "guest" : undefined}
          latestMatch={latestMatch}
          latestTopScorer={latestTopScorer}
          leaderboard={leaderboard}
          onHallOfFame={() => setModal("hall")}
          onOpenPlayer={player => showPlayer(player._id)}
          active={matchdayActive && activeTab === TABS.HOME && !route.match}
          onMatch={openMatchDetail}
          onHighlight={openHighlight}
          analyticsPanel={analyticsPanel} onAnalyticsPanel={setHomeAnalytics}
          onFixtures={browseFixtures}
          onFixture={openFixture}
          onClubAction={openClubAction}
          fixtureData={fixtureData}
          showIllustration={preferences.gaffer !== false}
          showGaffer={preferences.gaffer !== false}
          linked={Boolean(linkedPlayerId)}
          onLeaderboard={() => navigateMatchdayTab(TABS.LEADERBOARD)}
          linkedPlayerId={linkedPlayerId}
          onBallot={openBallot}
          savedVotes={currentVoteConfirmation?.matchIds}
          voteNotice={currentVoteConfirmation?.message}
          refreshKey={refreshKey}
          players={players}
          loadingPlayers={loadingPlayers}
          playersError={playersError}
          matches={matches}
          loadingMatches={loadingMatches}
          archiveError={archiveError}
          onRetryArchive={retryMatches}
          overview={overview}
          totalAllTimeGoals={totalAllTimeGoals}
          news={news}
          newsLoading={newsLoading}
          newsError={newsError}
          onPlayer={showPlayer}
          onPlayers={() => navigateMatchdayTab(TABS.PLAYERS)}
          onRecord={journal ? browseResults : () => navigateMatchdayTab(TABS.RECORD)}
        /></Suspense>
      )}

      {/* =====================================================
          RECORD
      ===================================================== */}

      {pane === "calendar" && !ballersMobile && <Calendar mobile={false} active={desktopPane === "calendar" && !route.match}
        canEdit={isEditor} onOpen={openMatchDetail} onFixture={openFixture} onEdit={startEditingMatch} onDelete={deleteMatch}
        onFixtures={() => switchProductMode("clubs", "bookings")} onPredictions={linkedPlayerId ? openPredictions : undefined}
        refreshKey={refreshKey} />}
      {pane === TABS.RECORD && !platform && !ballersMobile && (route.section !== "fixtures" || route.action) &&
          <DesktopRecord brand={brand} isEditor={isEditor} editingMatchId={editingMatchId}
            recordForm={!platform && !route.action && recordForm} recordAction={route.action && recordAccess} onCloseRecord={closeRecord}
            onStartRecord={platform ? startRecord : undefined}
            clasico={route.section === "clasico" && !route.action}
            onRecord={() => browseMatches("results")} onClasico={() => browseMatches("clasico")}
            archive={visibleMatches} total={overview?.matches ?? matches.length} hasMore={matches.length < (overview?.matches || 0)}
            loading={loadingMatches} error={archiveError} onOpenMatch={openMatchDetail} onEditMatch={startEditingMatch}
            onDeleteMatch={deleteMatch} onMore={loadMoreMatches}>
            {clasico}
          </DesktopRecord>}
      {pane === TABS.RECORD && (polishedMatches ? <MobileMatches
        route={route} onBrowse={browseMatches} fixtureData={fixtureData}
        voting={{ onVote: openBallot, revision: refreshKey, saved: currentVoteConfirmation?.matchIds }}
        results={{ items: visibleMatches, loading: loadingMatches, error: archiveError,
          seasons: [...new Set([route.season, ...matches.map(match => matchDateKey(match.date).slice(0, 4))])].filter(Boolean).sort().reverse(),
          hasMore: matches.length < (overview?.matches || 0), onMore: loadMoreMatches }}
        fixtures={{ items: visibleFixtures, loading: fixtureData.fixtures.loading,
          error: fixtureData.fixtures.error, onRetry: () => refreshLiveTopics(["clubs"]) }}
        organizer={isEditor ? { onRecord: startRecord, onEdit: startEditingMatch, onDelete: deleteMatch } : null}
        onMatch={openMatchDetail} onFixture={openFixture}
        onBookings={linkedPlayerId || isEditor ? () => switchProductMode("clubs", "bookings") : undefined}
        calendar={<Calendar mobile polished active={route.section === "calendar" && !route.match}
          canEdit={isEditor} onOpen={openMatchDetail} onFixture={openFixture} onEdit={startEditingMatch} onDelete={deleteMatch}
          onFixtures={() => browseMatches("fixtures", { club: route.club, season: route.season })} onResults={browseResults}
          refreshKey={refreshKey} />}
        clasico={clasico}
      /> : (platform || ballersMobile || (route.section === "fixtures" && !route.action)) && <section className="tab-content mc-matches">
        <div className="mc-page-heading">{!ballersMobile && <p>{brand.name}</p>}<h1>Matches</h1>
          {isEditor && !route.action && <button type="button" className="mc-action" onClick={startRecord}>Record match</button>}
        </div>
        <div className="mc-tabs mc-view-pills" role="group" aria-label="Matches views" data-no-tab-swipe>
          {[["results", "Results"], ["fixtures", "Fixtures"], ["calendar", "Calendar"], ["clasico", "El Clásico"]].map(([view, label]) =>
            <button type="button" key={view} aria-pressed={route.section === view && !route.action}
              onClick={() => browseMatches(view, { club: route.club, season: route.season })}>{label}</button>)}
          {!ballersMobile && platform && <button type="button" onClick={() => browseMatches("votes")}>POTM voting</button>}
        </div>
        {route.action && <section className="mc-panel">
          <div className="mc-card-top"><h2>{editingMatchId ? "Edit match" : "Record match"}</h2>
            <button type="button" className="secondary-button" onClick={closeRecord}>Back to matches</button>
          </div>
          {recordAccess}
        </section>}
        <div hidden={Boolean(route.action) || route.section !== "results"}>
          <section className="section-block">
            <div className="mc-card-top"><h2>{platform && !ballersMobile ? "Match Record" : "Results"}</h2><span className="muted">{overview?.matches ?? matches.length} recorded</span></div>
            <div className="mc-filters">
              <label>Season<select value={route.season} onChange={event => browseMatches("results", { club: route.club, season: event.target.value })}>
                <option value="">All seasons</option>
                {[...new Set([route.season, ...matches.map(match => matchDateKey(match.date).slice(0, 4))])].filter(Boolean).sort().reverse()
                  .map(year => <option key={year}>{year}</option>)}
              </select></label>
              <label>Club<select value={route.club || ""} onChange={event => browseMatches("results", { club: event.target.value, season: route.season })}>
                <option value="">All clubs</option>
                {[...fixtureData.clubs.values()].map(club => <option key={club._id} value={club._id}>{club.name}</option>)}
              </select></label>
              {desktopArchive && <label>Match date
                <select value={selectedDate} onChange={event => setArchiveDate(event.target.value)}>
                  <option value="">All loaded dates</option>
                  {archiveDates.map(day => <option key={day} value={day}>{day}</option>)}
                </select>
              </label>}
              {desktopArchive && <label>Search loaded results
                <input type="search" placeholder="Match or team" value={archiveQuery} onChange={event => setArchiveQuery(event.target.value)} />
              </label>}
            </div>
            {desktopArchive && !route.action && !!archiveDates.length && <ArchiveDays dates={archiveDates}
              value={selectedDate} onChange={setArchiveDate} onCalendar={() => browseMatches("calendar", { club: route.club, season: route.season })}>
              {visibleMatches.length > 0 && <section className="bl-date-result">
                <h3>{selectedDate ? "Selected match" : "Latest match"}</h3>
                <button type="button" onClick={() => openMatchDetail(visibleMatches[0]._id)}>
                  <Scoreboard match={visibleMatches[0]} clubs={fixtureData.clubsForMatch(visibleMatches[0]._id) || []} />
                  <time>{formatDate(visibleMatches[0].date)}</time>
                  <strong>View match →</strong>
                </button>
              </section>}
            </ArchiveDays>}
            {desktopArchive && !route.action && (visibleMatches.length > 0 || (visibleFixtures.length > 0 && !selectedDate && !searchTerm && !route.season)) && (
              <div className="bl-feature-ticket">
                {visibleFixtures.length && !selectedDate && !searchTerm && !route.season
                  ? <FixtureCard fixture={visibleFixtures[0]} teams={fixtureData.teamsFor(visibleFixtures[0])}
                    onOpen={() => openFixture(visibleFixtures[0]._id)} />
                  : visibleMatches.length > 0 && <button type="button" onClick={() => openMatchDetail(visibleMatches[0]._id)}>
                    <span>{selectedDate || searchTerm || route.season ? "Selected result" : "Latest result"} · {formatDate(visibleMatches[0].date)}</span>
                    <Scoreboard pixel match={visibleMatches[0]} clubs={fixtureData.clubsForMatch(visibleMatches[0]._id) || []} />
                    <strong>View match →</strong>
                  </button>}
              </div>
            )}
            {archiveError && <p className="global-message" role="alert">{archiveError}</p>}
            <div className="mc-result-list">
              {visibleMatches.map(match => <MatchHistoryCard key={match._id} match={match} canEdit={isEditor}
                scoreboard={desktopArchive && <Scoreboard match={match} clubs={fixtureData.clubsForMatch(match._id)} />}
                onOpen={() => openMatchDetail(match._id)} onEdit={() => startEditingMatch(match)} onDelete={() => deleteMatch(match._id)} />)}
            </div>
            {!visibleMatches.length && !archiveError && <p className="muted" role="status">{loadingMatches ? "Loading matches…" : "No results for these filters."}</p>}
            {(archiveError || matches.length < (overview?.matches || 0)) && <button type="button" className="secondary-button"
              disabled={loadingMatches} onClick={loadMoreMatches}>
              {loadingMatches ? "Loading matches…" : archiveError ? "Retry loading matches" : "Load more matches"}
            </button>}
          </section>
        </div>
        {!route.action && route.section === "fixtures" && <section className="mc-fixtures">
          <div className="mc-card-top"><h2>Confirmed fixtures</h2>{(!ballersMobile || linkedPlayerId || isEditor) && <button type="button" className="secondary-button"
            onClick={() => switchProductMode("clubs", "bookings")}>Club bookings</button>}</div>
          <label>Club<select value={route.club || ""} onChange={event => browseMatches("fixtures", { club: event.target.value })}>
            <option value="">All clubs</option>
            {[...fixtureData.clubs.values()].map(club => <option key={club._id} value={club._id}>{club.name}</option>)}
          </select></label>
          {fixtureData.fixtures.loading && <p role="status">Loading fixtures…</p>}
          {fixtureData.fixtures.error && <p role="alert">{fixtureData.fixtures.error} <button type="button" className="secondary-button"
            onClick={() => refreshLiveTopics(["clubs"])}>Retry fixtures</button></p>}
          {visibleFixtures.map(item => <FixtureCard key={item._id} fixture={item} teams={fixtureData.teamsFor(item)} onOpen={() => openFixture(item._id)} />)}
          {!visibleFixtures.length && !fixtureData.fixtures.loading && !fixtureData.fixtures.error && <div className="mc-panel">
            <p>{ballersMobile ? "Nothing on the fixture board yet." : "No confirmed fixtures yet."}</p>
            <button type="button" className="text-button" onClick={() => browseMatches("results", { club: route.club })}>See recent results</button>
          </div>}
        </section>}
        <div hidden={Boolean(route.action) || route.section !== "calendar"}>
          {(!platform || ballersMobile || route.section === "calendar") && <Calendar mobile={ballersMobile} desktopFixtures={platform && !ballersMobile ? fixtureData : null} active={activeTab === TABS.RECORD && route.section === "calendar" && !route.match && !route.action}
            canEdit={isEditor} onOpen={openMatchDetail} onFixture={openFixture} onEdit={startEditingMatch} onDelete={deleteMatch}
            onFixtures={() => browseMatches("fixtures")} onPredictions={linkedPlayerId ? openPredictions : undefined} refreshKey={refreshKey} />}
        </div>
        {!route.action && route.section === "clasico" && clasico}
      </section>)}

      {/* =====================================================
          LEADERBOARD
      ===================================================== */}

      {pane === TABS.LEADERBOARD && !ballersMobile && <LeaderboardView mobile={false} onPlayer={showPlayer}
        onAwards={() => setModal("awards")} enabled={journal || activeTab === TABS.LEADERBOARD}
        ownPlayer={linkedPlayerId} refreshKey={refreshKey} />}
      {pane === TABS.LEADERBOARD && ballersMobile && <section className="mc-rankings">
        {!journal && <div className="mc-page-heading"><h1>Rankings</h1></div>}
        <div className="mc-tabs mc-view-pills" role="group" aria-label="Rankings views" data-no-tab-swipe>
          {[["overall", "Overall"], ["offensive", "Attack"], ["defensive", "Defense"], ["awards", "Awards"]].map(([view, label]) =>
            <button type="button" key={view} aria-pressed={rankingsView === view}
              onClick={() => { if (view === "awards") setAwardsVisited(true); setRankingsView(view); }}>{label}</button>)}
        </div>
        <div hidden={rankingsView === "awards"}>
          <LeaderboardView onPlayer={showPlayer} onAwards={() => { setAwardsVisited(true); setRankingsView("awards"); }} view={rankingsView} mobile={ballersMobile}
            enabled={(journal || activeTab === TABS.LEADERBOARD) && rankingsView !== "awards"} ownPlayer={linkedPlayerId} refreshKey={refreshKey} />
        </div>
        {awardsVisited && <div hidden={rankingsView !== "awards"}>
          <Suspense fallback={<p role="status">Loading awards…</p>}>
            <RankingsAwards mobile={ballersMobile} active={(journal || activeTab === TABS.LEADERBOARD) && rankingsView === "awards"} onPlayer={showPlayer} refreshKey={refreshKey} />
          </Suspense>
        </div>}
      </section>}

      {/* =====================================================
          PLAYERS
      ===================================================== */}

      {pane ===
        TABS.PLAYERS && (
        <section className="tab-content">

          <div className="ballers-player-directory" hidden={Boolean(route.player)}>
            <PlayersDirectory
              {...directoryProps} embedded={route.section === "ratings"} showRatings={route.section === "ratings"}
              directory={platform ? { view: directoryView, search: directorySearch, setView: setDirectoryView, setSearch: setDirectorySearch } : undefined}
              onCompare={platform ? startComparison : undefined}
            />
          </div>
          {route.player && !sameId(selectedPlayer?._id, route.player) && <div className="mc-panel">
            <button type="button" className="secondary-button" onClick={() => leaveDetail({ tab: "players" })}>Back to players</button>
            {profileLoad.id === route.player && profileLoad.error ? <p role="alert">{profileLoad.error} <button type="button" onClick={() => {
              setProfileLoad({ id: null, error: "" }); setProfileRetry(value => value + 1);
            }}>Retry</button></p> : <p role="status">Loading player profile…</p>}
          </div>}
          {route.player && sameId(selectedPlayer?._id, route.player) && (
            <PlayerProfile
              desktopProfile={platform && !ballersMobile}
              lockName={platform}
              key={ballersMobile ? selectedPlayer._id + ":" + profileFocusRequest?.version : selectedPlayer._id}
              player={selectedPlayer}
              club={ballersMobile && Array.from(fixtureData.clubs.values()).find(club =>
                club.memberIds?.some(id => sameId(id, selectedPlayer._id)))}
              mobile={ballersMobile}
              polished={ballersMobile && platform && isSignedIn}
              isEditor={isEditor}
              editingProfile={editingProfile}
              profileForm={profileForm}
              onProfileFormChange={setProfileForm}
              onOpenEditor={openPlayerEditor}
              onCloseEditor={closePlayerEditor}
              onSaveProfile={savePlayerProfile}
              profileSaving={profileSaving}
              profileSaveError={profileSaveError}
              playerReview={playerReview}
              playerReviewLoading={playerReviewLoading}
              onLoadPlayerReview={loadPlayerReview}
              onDeletePlayer={deletePlayer}
              onMatch={openMatchDetail}
              refreshKey={refreshKey}
              backLabel={window.history.state?.ggBack === navigationId ? window.history.state.ggFrom || "Players" : "Players"}
              onBack={() => leaveDetail({ tab: "players" })}
              onClearReview={()=>setPlayerReview(null)}
              onRequestEdit={!isEditor && sameId(selectedPlayer._id, linkedPlayerId) ? event => {
                profileRequestOpener.current = event.currentTarget;
                setProfileRequestMode("edit");
              } : null}
              profileFocusRequest={activeTab === TABS.PLAYERS ? profileFocusRequest : null}
              visible={activeTab === TABS.PLAYERS}
            />
          )}
        </section>
      )}

      {/* =====================================================
          ADMIN
      ===================================================== */}
  </>;

  const mobileHome = ballersMobile && matchdayActive && journal && !focusedComparison && !route.match && isSignedIn;
  const mobileMatch = polishedMatches && Boolean(route.match);
  const enteredMatch = mobileMatch && window.history.state?.ggBack === navigationId;
  // Keep the phone shell while the verified community resolves the local role.
  const keepMobileHome = mobileHome || (ballersMobile && identity && !publicOnly && journal && !route.match && !focusedComparison) || enteredMatch && window.history.state.ggFrom === "Match centre";
  const matchPreview = mobileMatch ? matches.find(match => sameId(match._id, route.match)) : undefined;
  const closeMatchDetail = () => leaveDetail({ ...route, match: null, detail: null });
  const MobileYou = useIdlePage(polishedMobileYou && !route.panel, loadMobileYou, DeferredYou);
  const MobileInbox = useIdlePage(polishedMobileYou && route.panel === "account", loadInbox, DeferredInbox);
  const MatchDetail = useIdlePage(mobileHome && !route.panel && latestMatch != null, loadMatchDetail, DeferredDetail);

  const featureChrome = platform && (!route.match || ballersMobile) && <MatchdayChrome route={adminOpen ? null : route} brand={brand} home={journal} theme={theme}
    compactHome={mobileHome} onCommunities={onCommunities} canWrapped={!ballersMobile && Boolean(wrappedScope)}
    signedIn={authUser ? authUser.displayName || authUser.email || "U" : null} avatar={authUser?.photoURL}
    onAccount={openPublicAccount} onHome={openJournal} playerId={linkedPlayerId}
    onNavigate={openFeature} onJump={jumpToHome} />;
  const homeJump = /^journal-(recent-results|matchday-moment|matchday-news|about)$/.test(route.section) ? route.section
    : /^#journal-(recent-results|matchday-moment|matchday-news|about)$/.test(window.location.hash) ? window.location.hash.slice(1) : null;
  const rankingFeatureTitle = polishedMobileYou && !adminOpen && mobileRankingFeatureTitle(route);
  const rankingFeatureOrigin = window.history.state?.ggBack === navigationId &&
    (polishedBallot && route.ballot ? window.history.state.ggFeatureFrom : window.history.state.ggFrom);
  const rankingFeatureBack = rankingFeatureOrigin === "Match centre" ? "Home" : rankingFeatureOrigin || "Rankings";
  const mobileAwardsOptions = rankingFeatureTitle ? {
    voting: { linked: Boolean(linkedPlayerId), onVote: openBallot, saved: currentVoteConfirmation?.matchIds },
    polished: true, season: mobileAwardSeason, onSeason: setMobileAwardSeason,
    hallOpen: mobileAwardHallOpen, onHallOpen: setMobileAwardHallOpen,
  } : {};
  const focusedFeature = platform && !adminOpen && (polishedVotes || route.tab === "matches" && !route.match && route.section === "votes"
    ? { title: rankingFeatureTitles.votes, content: votesSection }
    : route.tab === "rankings" && ["honours", "awards"].includes(route.section)
      ? { title: rankingFeatureTitles[route.section], content: <Suspense fallback={<p role="status">{rankingFeatureTitle ? "Loading honours…" : "Loading rankings…"}</p>}>
        {route.section === "honours" ? <div className="bl-honours-content">
          <HallOfFame embedded gallery={!ballersMobile ? { choice: galleryChoice, onChoose: setGalleryChoice } : null} polished={Boolean(rankingFeatureTitle)} onPlayer={showPlayer} refreshKey={refreshKey} />
          {rankingFeatureTitle ? <details className="bl-ranking-archive-awards" open={mobileHallAwardsOpen}
            onToggle={event => setMobileHallAwardsOpen(event.currentTarget.open)}>
            <summary data-no-tab-swipe>Season awards</summary>
            {mobileHallAwardsOpen && <RankingsAwards mobile active showHall={false} onPlayer={showPlayer}
              refreshKey={refreshKey} {...mobileAwardsOptions} />}
          </details> : <RankingsAwards mobile={ballersMobile} active showHall={false} onPlayer={showPlayer} refreshKey={refreshKey} />}
        </div>
          : <RankingsAwards mobile={ballersMobile} active onPlayer={showPlayer} refreshKey={refreshKey} {...mobileAwardsOptions} />}
      </Suspense> }
      : route.tab === "players" && !route.player && route.section === "squad"
        ? { title: "Squad lineup", content: <Squad players={rosterPlayers} statistics={leaderboard} onPlayer={showPlayer}
          mobile={ballersMobile} ownPlayer={linkedPlayerId} polished={Boolean(rankingFeatureTitle)} /> }
        : null);

  const signedInMobileDock = ballersMobile && platform && isSignedIn;
  const swipeAccount = signedInMobileDock && showPanel && route.panel === "account" && !modal && !signingInOverlay && !profileRequestMode;
  const swipeWorkspace = signedInMobileDock && !blockMobilePage && !fullRecord && !adminOpen && !clubsAdminEntry;
  const mobileRanking = signedInMobileDock && !adminOpen && mobileRankingCategory(route);
  const showMobileDock = signedInMobileDock ||
    (ballersMobile && platform && !fullRecord && !focusedComparison && !adminOpen && !route.match && !route.fixture);
  const mobileDock = showMobileDock && <BallersMobileDock
    active={route.panel === "account" || signedInMobileDock && (["settings", "wrapped-archive"].includes(route.panel) || adminOpen)
      ? "you" : route.tab === "players" ? "rankings" : route.tab}
    signedIn={signedInMobileDock}
    navigate={tab => signedInMobileDock ? navigateMatchdayTab(tab) : openFeature({ tab })}
    swipe={swipeWorkspace || swipeAccount} onAccount={openPublicAccount} />;
  const kickoff = <HomeNextKickoff linkedPlayerId={linkedPlayerId} refreshKey={refreshKey} fixtureData={fixtureData}
    savedVotes={currentVoteConfirmation?.matchIds} voteNotice={currentVoteConfirmation?.message}
    onBallot={openBallot} onClubAction={openClubAction} onFixture={openFixture} onFixtures={browseFixtures} />;
  const homeLeader = leaderboard[0]?.rank === 1 ? leaderboard[0] : null;
  const homeAnalytics = <HomeAnalyticsHub mobile={ballersMobile} active={matchdayActive && (!ballersMobile || mobileHome || analyticsPanel != null)} controlledPanel={analyticsPanel}
    onPanelChange={setHomeAnalytics} players={overview?.players ?? players.length} matches={overview?.matches ?? "—"}
    goals={overview?.goals ?? "—"} onPlayers={() => navigateMatchdayTab(TABS.PLAYERS)} onRecord={browseResults} onPlayer={showPlayer} />;
  const companion = preferences.companion !== false && (!ballersMobile || !preferences.pipDocked) &&
    (!mobileHome || accountId) && <CompanionWorld mobile={ballersMobile}
      enabled={Boolean(accountId)} account={backendUser} clasicoSide={clasicoSide}
      guide={{ workspace: productMode, tab: activeTab, matchView: route.section, leaderboard, selectedPlayer: route.player }}
      onVote={ballersMobile ? openBallot : openMatchDetail} onFixture={openFixture} />;
  const squadChapters = polishedMobileYou ? mobileSquadSections : squadSections;
  const groupedContent = groupedRankings && !mobileRanking && !polishedVotes ? <GroupedJournal key="rankings" title="Rankings" tab="rankings" brand={brand} theme={theme}
    sections={rankingsSections} activeSection={!ballersMobile ? (route.section === "results" ? "overall" : route.section) : undefined} onNavigate={openFeature} tools={!ballersMobile &&
      <div className="bl-honours-links">
        <button type="button" onClick={() => openFeature({ tab: "rankings", section: "honours" })}>Hall of Fame</button>
        <button type="button" onClick={() => openFeature({ tab: "rankings", section: "awards" })}>Awards</button>
        <button type="button" onClick={startComparison}>Compare players</button>
      </div>}>
    {ballersMobile && <div className="bl-phone-quick-links bl-phone-ranking-links">
      <button className="secondary-button" type="button" onClick={() => openFeature({ tab: "players" })}>Squad</button>
      <button className="secondary-button" type="button" onClick={() => openFeature({ tab: "rankings", section: "honours" })}>Hall of Fame</button>
    </div>}
    <GroupedChapters tab="rankings" sections={rankingsSections} renderSection={key => key === "votes" ? votesSection : <>
      {ballersMobile && key === "overall" && <GroupedRankingHighlights ratings={leaderboard} onPlayer={showPlayer} />}
      <LeaderboardView mobile={ballersMobile} embedded view={key} onPlayer={showPlayer}
        desktopFilters={!ballersMobile && rankingPreferences[key]}
        onDesktopFilters={ballersMobile ? undefined : filters => setRankingPreferences(previous => ({ ...previous, [key]: filters }))}
        onAwards={() => openFeature({ tab: "rankings", section: "honours" })}
        ownPlayer={linkedPlayerId} refreshKey={refreshKey} />
    </>} />
  </GroupedJournal> : groupedSquad && (polishedMobileYou || route.section !== "squad") ? <GroupedJournal key="squad" title="Squad" tab="players" brand={brand} theme={theme}
    sections={squadChapters} activeSection={!ballersMobile ? (route.section === "results" ? "roster" : route.section) : undefined} onNavigate={openFeature} polished={Boolean(rankingFeatureTitle)}
    backLabel={rankingFeatureBack} onBack={() => leaveDetail({ tab: "rankings" })}>
    <GroupedChapters tab="players" sections={squadChapters} renderSection={key => {
      if (key === "comparison") return <PlayerComparisons guided players={rosterPlayers} playersLoading={loadingPlayers} playersError={playersError} />;
      if (key === "squad") return <Squad embedded players={rosterPlayers} statistics={leaderboard} onPlayer={showPlayer}
        mobile ownPlayer={linkedPlayerId} ownBallersId={identity?.profile?.username} polished />;
      if (key === "ratings" && !polishedMobileYou) return <GroupedPlayerRatings filters={rankingPreferences.ratings} onFilter={ballersMobile ? undefined : ratings => setRankingPreferences(previous => ({ ...previous, ratings }))} ratings={leaderboard} ratingName={brand.rating} onPlayer={showPlayer} />;
      return <PlayersDirectory {...directoryProps} embedded polished={Boolean(rankingFeatureTitle)} showRatings={polishedMobileYou} ratingName={brand.rating}
        directory={{ view: directoryView, search: directorySearch, sort: rankingPreferences.roster,
          onSort: roster => setRankingPreferences(previous => ({ ...previous, roster })), setView: setDirectoryView, setSearch: setDirectorySearch }}
        onRatings={() => openFeature({ tab: "players", section: "ratings" })}
        onCompare={() => openFeature({ tab: "players", section: "comparison" })} />;
    }} />
  </GroupedJournal> : route.tab === "rankings" && focusedFeature && !rankingFeatureTitle ? <GroupedJournal key={route.section} title={focusedFeature.title}
    tab={route.section} brand={brand} theme={theme} tools={!ballersMobile && route.section === "honours" &&
      <div className="bl-honours-links"><button type="button" onClick={() => openFeature({ tab: "rankings", section: "awards" })}>Season awards →</button>{wrappedScope && <button type="button" onClick={() => go({ ...route, panel: "wrapped-archive" }, { returnable: true })}>Wrapped collection →</button>}</div>}>
    <div className="bl-grouped-honours" data-journal-reveal="">{focusedFeature.content}</div>
  </GroupedJournal> : null;

  const matchdayContent = (
    <main className={"app " + (activeTab === TABS.ADMIN ? "app--admin" : "app--matchday") + (platform ? " bl-workspace-page" : "")
      + (journal || groupedContent || platform && route.player ? " bl-journal-page" : "")} id="matchday-content"
      hidden={ballersMobile && !matchdayActive || undefined}
      data-ballers-tab={ballersMobile ? activeTab : undefined}
      data-mobile-match-detail={mobileMatch || undefined}
      data-mobile-ranking={mobileRanking ? "" : undefined}
      data-mobile-ranking-feature={rankingFeatureTitle || undefined}
      data-mobile-profile={signedInMobileDock && route.player && !adminOpen ? "" : undefined}
      data-page-swipes={!platform && !ballersMobile && activeTab !== TABS.ADMIN ? "" : undefined}>
      {!ballersMobile && <NotificationIndicator accountId={accountId} />}
      {matchdayActive && !mobileHome && !polishedMobileYou && featureChrome}
      <div className="mobile-tab-stage">
      {ballersMobile && platform && journal && !mobileHome && onCommunities && <button type="button"
        className="bl-phone-community-switch" onClick={onCommunities}>Switch community <BallersIcon name="down" /></button>}
      {!platform && !ballersMobile && <DesktopHeader brand={brand} platform={Boolean(onCommunities || onGuestSignIn)}
        theme={desktopTheme} onTheme={setDesktopTheme} authUser={authUser} backendUser={backendUser} identity={identity}
        authLoading={authLoading} accountSyncError={accountSyncError} isEditor={isEditor} isAdmin={isAdmin}
        adminOpen={adminOpen} hasPendingRequest={hasPendingRequest} linkedPlayerId={linkedPlayerId} openingOwnProfile={openingOwnProfile}
        onRetryAccount={() => retryAccountSync.current?.()} onRequestEditor={requestEditorAccess}
        onAdmin={() => { go({ tab: "home" }); setAdminOpen(!adminOpen); window.scrollTo(0, 0); }}
        onProfile={() => openOwnProfile()} onAccount={() => { setOwnProfileError(""); setModal("account"); }}
        onSignIn={signInForAction} onSignOut={logout} onCommunities={onCommunities} onCommunitySettings={onCommunitySettings}
        onClubs={() => switchProductMode("clubs")} onChat={isSignedIn ? () => setModal("chat") : undefined} />}
      {/* MESSAGE */}

      {accountSyncError && <p className="global-message" role="alert">{accountSyncError} <button type="button" onClick={() => retryAccountSync.current?.()}>Retry account sync</button></p>}
      {linkedPlayerId && ownProfileError && <p className="global-message" role="alert">{ownProfileError}</p>}
      {message && (
        <div className="global-message" data-recorded={polishedMobileYou && message.startsWith("Match recorded.") || undefined} role={ballersMobile || fullRecord ? "status" : undefined}>

          <span>
            {message}
          </span>

          <button
            type="button"
            onClick={() => setMessage("")}
          >
            ×
          </button>

        </div>
      )}

      {/* =====================================================
          HOME
      ===================================================== */}

      {signedInMobileDock && (mobileRanking || lastMobileRanking) && <div hidden={!mobileRanking}>
        <LeaderboardView polished mobile embedded view={mobileRanking || lastMobileRanking} onPlayer={showPlayer}
          visible={Boolean(mobileRanking)} refreshKey={refreshKey}
          onCategory={section => go({ tab: "rankings", section }, { dockPosition: 0 })}
          onNavigate={openFeature} />
        {mobileRanking && <BallersAppFooter theme={theme} backLabel="Back to Rankings top" onArena={() => {
          document.getElementById(workspaceSectionId("rankings", mobileRanking))?.focus({ preventScroll: true });
          window.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
        }} />}
      </div>}
      <div hidden={(ballersMobile && Boolean(route.match)) || activeTab === TABS.ADMIN}>
      {mobileRanking ? null : fullRecord ? <FocusedWorkspace title={editingMatchId ? "Edit match" : "Record match"} onBack={closeRecord}
        backLabel={window.history.state?.ggFrom === "Match centre" ? "Back to Matchday" : "Back to matches"}>{recordAccess}</FocusedWorkspace> :
      focusedComparison ? <FocusedWorkspace title="Compare players" onBack={backToJournal}
        backLabel={window.history.state?.ggFrom === "Rankings" ? "Back to Rankings" : "Back to Matchday"}>
        <PlayerComparisons guided players={rosterPlayers} playersLoading={loadingPlayers} playersError={playersError} />
      </FocusedWorkspace> : groupedContent || (focusedFeature && rankingFeatureTitle ? <MobileRankingPage
        headingId={workspaceSectionId(route.tab, route.section)} title={route.section === "squad" ? "Squad" : focusedFeature.title}
        community={route.section === "squad" ? brand.name : undefined} backLabel={rankingFeatureBack}
        onBack={() => leaveDetail({ tab: route.tab === "players" ? "players" : "rankings" })}>{focusedFeature.content}</MobileRankingPage>
        : focusedFeature ? <FocusedWorkspace key={focusedFeature.title} title={focusedFeature.title}
        onBack={backToJournal} backLabel="Back to Matchday">{focusedFeature.content}</FocusedWorkspace> : keepMobileHome ? <MobileMatchdayHome
          header={mobileHome && !polishedMobileYou ? featureChrome : null} brand={brand} theme={theme} jump={mobileHome ? homeJump : undefined}
          matches={matches} leaderboard={leaderboard} onPlayer={showPlayer} selection={homeSelection} onSelect={setHomeSelection}
          active={mobileHome && !blockMobilePage} complete={latestDayComplete && !archiveError}
          showcaseReady={showcaseStatsReady && (latestDayComplete || Boolean(archiveError))}
          loading={loadingMatches} error={archiveError}
          onRetry={() => { retryMatches(); refreshLiveTopics(["clubs"]); }}
          fixtureData={fixtureData} organizer={isEditor} onRecord={startRecord} onFixtures={browseFixtures}
          onSquad={() => openFeature({ tab: "players" })} onRankings={() => openFeature({ tab: "rankings" })}
          onCalendar={() => browseMatches("calendar")}
          onMatch={openMatchDetail} onFixture={openFixture} onArchive={browseResults} onCompare={startComparison}
          onHonours={() => openFeature({ tab: "rankings", section: "honours" })}
          onAwards={() => openFeature({ tab: "rankings", section: "awards" })} onHome={openJournal}
          worldEntrance={ballersMobile && isSignedIn} analytics={homeAnalytics} analyticsOpen={analyticsPanel != null} onBallot={openBallot}
          wrappedScope={wrappedScope}
          linkedPlayerId={linkedPlayerId} refreshKey={refreshKey}
          savedVotes={currentVoteConfirmation?.matchIds} voteNotice={currentVoteConfirmation?.message}
          news={{ stories: news, loading: newsLoading, error: newsError, onStory: id => openHighlight("news", id),
            onRetry: () => { setNewsLoading(true); setNewsRetry(value => value + 1); setNewsError(""); } }}
        /> : journal ? <MatchdayJournal
          brand={brand} theme={theme} jump={homeJump} onHome={openJournal}
          mobile={ballersMobile} kickoff={ballersMobile ? kickoff : undefined} onSquad={() => openFeature({ tab: "players" })}
          organizer={isEditor} onRecord={startRecord} onCompare={startComparison}
          onMatch={openMatchDetail} onArchive={browseResults} onCalendar={() => browseMatches("calendar")}
          moment={{ match: latestMatch, clubs: latestMatch && !ballersMobile ? fixtureData.clubsForMatch(latestMatch._id) || [] : undefined, players, loading: loadingMatches, error: archiveError, onRetry: retryMatches,
            story: latestMatch && news.find(story => matchPlayerId(story.match) === latestMatch._id) }}
          results={{ matches, loading: loadingMatches, error: archiveError, onRetry: retryMatches,
            clubsForMatch: ballersMobile ? undefined : fixtureData.clubsForMatch }}
          news={{ stories: news, loading: newsLoading, error: newsError,
            onRetry: () => { setNewsLoading(true); setNewsRetry(value => value + 1); setNewsError(""); } }}
          community={<div className="bl-editorial-community" data-journal-reveal="">
            <div>
              {!ballersMobile && kickoff}
              {homeLeader ? <section className="bl-editorial-leader" aria-label="Current leader">
                <h3>Current leader</h3>
                <button type="button" className="bl-editorial-link" onClick={() => showPlayer(homeLeader.playerId)}>
                  {homeLeader.name}<BallersIcon name="right" />
                </button>
                <p>{homeLeader.goals} goals · {homeLeader.assists} assists</p>
              </section> : !ballersMobile && <section className="bl-editorial-standings">
                <h3>Rankings</h3>
                <button type="button" className="bl-editorial-link" onClick={() => openFeature({ tab: "rankings" })}>
                  View standings<BallersIcon name="right" />
                </button>
              </section>}
            </div>
            {homeAnalytics}
          </div>}
          destinations={!ballersMobile && wrappedScope && <DesktopDestinations key={wrappedScope} active={matchdayActive && !route.panel} scope={wrappedScope}
            communityName={brand.name} theme={theme} onArchive={() => go({ ...route, panel: "wrapped-archive" }, { returnable: true })} />}
        /> : platform ? <MatchdayPane tab={ballersMobile ? activeTab : desktopPane} render={renderPane} /> :
      <SwipePager id="matchday-pager" tabs={ballersMobile ? TAB_ORDER : DESKTOP_TABS}
        active={ballersMobile ? activeTab : desktopPane} onNavigate={ballersMobile ? navigateMatchdayTab : navigateDesktopTab}
        routeScroll={ballersMobile} onMotionChange={ballersMobile ? undefined : pauseBackgroundForSwipe} renderPane={renderPane} />)}
      </div>
      {platform && route.player && <BallersAppFooter theme={theme} onArena={() => {
        window.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
      }} backLabel="Back to player profile top" />}
      {activeTab === TABS.ADMIN && (
        <Suspense fallback={<section className="tab-content"><div className="loading-panel" role="status">Preparing administration…</div></section>}>
        <AdminPage
          isAdmin={isAdmin}
          mobile={ballersMobile && platform}
          playersAvailable={!loadingPlayers && !playersError}
          onBackToYou={() => { setAdminOpen(false); go({ ...route, panel: "account" }, { replace: true }); }}
          onRecordMatch={isAdmin ? startRecord : null}
          onCommunitySettings={isAdmin ? onCommunitySettings : null}
          activeEditorsStatus={activeEditorsStatus}
          onRetryEditors={loadActiveEditors}
          players={players}
          onUpdatePlayerBackgroundVideo={updatePlayerBackgroundVideo}
          onUpdatePlayerOvrAttributes={updatePlayerOvrAttributes}
          isSignedIn={isSignedIn}
          signIn={signIn}
          editorRequests={editorRequests}
          editorRequestsStatus={editorRequestsStatus}
          onRetryRequests={loadEditorRequests}
          activeEditors={activeEditors}
          adminLoading={adminLoading}
          editorsLoading={editorsLoading}
          adminActionLoading={adminActionLoading}
          handleEditorRequest={handleEditorRequest}
          revokeEditor={revokeEditor}
          onBackToMatchday={() => { setAdminOpen(false); navigateMatchdayTab(TABS.HOME); }}
          onOpenClubsAdmin={() => switchProductMode("clubs", undefined, true)}
          onOpenProfileAdmin={() => setProfileRequestMode("admin")}
        />
        </Suspense>
      )}

      </div>

      {!platform && !ballersMobile && activeTab !== TABS.ADMIN && <DesktopNavigation active={desktopTab} onNavigate={navigateDesktopTab} platform={platform} />}
      {route.match && <Suspense fallback={mobileMatch ? <article className="mc-match-detail" data-polished-detail aria-labelledby="match-opening-title">
        <button type="button" className="text-button mc-detail-back" onClick={closeMatchDetail}>← Back</button>
        <h1 id="match-opening-title">{matchPreview?.name || "Match details"}</h1>
        <p role="status">Opening match…</p>
      </article> : <p role="status">Opening match…</p>}>
        <WorkspacePage component={MatchDetail} key={route.match} matchId={route.match} onClose={closeMatchDetail} initialMatch={matchPreview} enter={enteredMatch}
          matchParent={enteredMatch ? window.history.state.matchParent : "Matches"}
          onPlayer={showPlayer} isSignedIn={isSignedIn} isAdmin={isAdmin} currentPlayerId={linkedPlayerId}
          onUpdated={updateBallot} shareEnabled onSignIn={signInForAction} mobile={ballersMobile} detail={route.detail} story={matchStory}
          polished={polishedMatches} roster={players} desktopReport={platform && !ballersMobile} clubs={polishedMatches || (platform && !ballersMobile) ? fixtureData.clubsForMatch(route.match) : undefined}
          onDetailChange={detail => go({ ...route, detail }, { replace: true })} />
      </Suspense>}
    </main>
  );

  return <div className={[ballersMobile && "mc-shell", platform && "bl-matchday-shell"].filter(Boolean).join(" ") || undefined}
    data-ballers-clubs={platform && productMode === "clubs" || undefined} data-companion-world data-companion-workspace={productMode}
    data-companion-blocked={inbox ? "" : undefined}
    data-polished-clubs={mobileClubsPage || undefined}
    data-ballers-phone-dock={showMobileDock || undefined}
    data-ballers-signed-in-dock={signedInMobileDock || undefined}
    data-mobile-matchday-home={mobileHome || undefined}
    data-companion-view={route.action || (route.tab === "matches" && !route.match && ["calendar", "fixtures"].includes(route.section)
      ? route.section : undefined)}>
    {earth.open && <Suspense fallback={<p role="status">Opening Ballers Earth…</p>}>
      <Earth key={accountId} brand={brand} theme={theme} resume={earth.resume} remember={earth.remember} playerId={linkedPlayerId}
        notices={news} matches={matches} fixtures={pendingFixtures} fixtureData={fixtureData}
        loading={loadingMatches} error={archiveError} revision={refreshKey}
        onNavigate={(type,id)=>{
          earth.hide();
          if(type==="fixture") openFixture(id);
          if(type==="match") openMatchDetail(id);
          if(type==="hall") go({tab:"rankings",section:"honours"},{returnable:true});
          if(type==="clubs") go({tab:"clubs"},{returnable:true});
          if(type==="players") go({tab:"players"},{returnable:true});
          if(type==="manage" && isAdmin) onCommunitySettings?.();
        }} manage={Boolean(isAdmin && onCommunitySettings)} />
    </Suspense>}
    {inbox && <Suspense fallback={<p role="status">Opening {inbox}…</p>}>
      {accountId ? <WorkspacePage component={MobileInbox} key={accountId + backendUser.role} session={inboxMemory} panel={route.panel} isAdmin={isAdmin}
        from={window.history.state?.ggBack === navigationId && window.history.state?.ggFrom}
        onOpen={panel => go({ ...route, panel }, { returnable: true })}
        onTarget={target => go(target, { returnable: true })}
        onBack={() => leaveDetail({ ...route, panel: ["chat", "guide"].includes(route.panel) ? "messages" : "account" })} />
        : accountSyncError ? <div className="bl-state-card" role="alert">
          <p>{accountSyncError}</p>
          <button onClick={() => retryAccountSync.current?.()}>Retry account sync</button>
          <button onClick={closeAccount}>Back</button>
        </div> : <p role="status">Checking account…</p>}
    </Suspense>}
    <div hidden={Boolean(inbox)} inert={blockMobilePage || showBallot || undefined} data-dock-swipe={swipeWorkspace ? "" : undefined}>
      {platform && (!matchdayActive || polishedMobileYou) && !swipeAccount && featureChrome}
      {ballersMobile && !platform && <header className="mc-header" ref={mobileHeader} data-companion-surface="matchday-header">
        <div className="mc-header-inner">
          <button type="button" className="mc-brand" aria-label={brand.name + " Ballers"} onClick={() => navigateMatchdayTab("home")}>
            {ballersMobile && activeTab === TABS.HOME && route.tab === "home" && brand.founding
              ? <span className="mc-home-crest" aria-hidden="true">{brand.monogram}</span>
              : <img src={ballersMark(preferences.gold ? "gold" : "dark")} alt="" />}
            <span><strong>{brand.name}</strong><small>Ballers · {tabLabel[activeTab === TABS.ADMIN ? activeTab : route.tab]}</small></span>
          </button>
          {!fullRecord && <MatchdayNavigation active={route.tab} navigate={navigateMatchdayTab} />}
          <button type="button" className="mc-header-control" aria-label="Appearance" aria-haspopup="dialog"
            onClick={() => go({ ...route, panel: "settings" }, { returnable: true })}><BallersIcon name="appearance" /></button>
          {accountId && preferences.companion !== false && <button type="button" className="mc-header-control"
            aria-label="Dock Pip" aria-pressed={Boolean(preferences.pipDocked)}
            onClick={() => changeAppearance("pipDocked", !preferences.pipDocked)}><BallersIcon name="pip" /></button>}
          <button type="button" className="mc-avatar" data-companion-surface="companion-seat" aria-haspopup="dialog"
            aria-label="Account menu" onClick={openPublicAccount}>
            {authUser?.photoURL ? <img src={authUser.photoURL} alt="" referrerPolicy="no-referrer" /> :
              authUser ? (authUser.displayName || authUser.email || "U").slice(0, 1).toUpperCase() : <BallersIcon name="players" />}
          </button>
        </div>
      </header>}
      {(ballersMobile || productMode === "clubs") && <NotificationIndicator accountId={accountId} />}
      {ballersMobile ? <>
        {!inboxOnly && matchdayContent}
        {!inboxOnly && clubsContent && <div hidden={productMode !== "clubs"}>{clubsContent}</div>}
      </> : matchdayActive ? matchdayContent : clubsContent}
      {platform && productMode === "clubs" && !groupedClub && <BallersAppFooter theme={theme} onArena={() => {
        window.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
      }} backLabel="Back to Clubs top" />}
      {!swipeAccount && mobileDock}
    </div>
    <Suspense fallback={<p role="status">Opening…</p>}>
      {showBallot && <MatchBallotDialog key={route.ballot} matchId={route.ballot}
        isSignedIn={isSignedIn} isAdmin={isAdmin} onSignIn={signInForAction} refreshKey={refreshKey} mobile={ballersMobile}
        polished={polishedBallot} onClose={closeBallot} onUpdated={result => updateBallot(route.ballot, result, !polishedBallot)} />}
      {showFixture && (fixture ? <FixturePreview fixture={fixture}
        teams={fixtureData.teamsFor(fixture)} revision={fixtureData.revision}
        fixturesLabel="All fixtures"
        onClose={() => leaveDetail({ ...route, fixture: null })}
        staticCard={ballersMobile}
        onFixtures={() => ballersMobile ? go({ tab: "matches", section: "fixtures" }, { replace: true }) : leaveDetail({ ...route, fixture: null })}
        onPredictions={linkedPlayerId ? openPredictions : undefined} />
        : (ballersMobile || (!fixtureData.fixtures.loading && !fixtureData.fixtures.error)) && <Modal
          title={fixtureData.fixtures.loading || fixtureData.fixtures.error ? "Fixture preview" : "Fixture unavailable"}
          bottomSheet={ballersMobile} onClose={() => leaveDetail({ ...route, fixture: null })}>
          {fixtureData.fixtures.loading ? <p role="status">Loading fixture…</p> : fixtureData.fixtures.error ?
            <p role="alert">{fixtureData.fixtures.error} <button type="button" className="secondary-button"
              onClick={() => refreshLiveTopics(["clubs"])}>Retry fixture</button></p> :
            <p>This confirmed fixture is no longer on the board.</p>}
        </Modal>)}
      {polishedMobileYou && !signingInOverlay && !modal && !profileRequestMode && showPanel &&
        ["account", "settings", "wrapped-archive"].includes(route.panel) && <WorkspacePage component={MobileYou} key={route.panel} view={route.panel}
          onClose={closeAccount} onSettings={showSettings} onBackToYou={backToYou} initialFocusId={mobileAccountFocus} wrappedScope={wrappedScope}
          header={<MatchdayChrome brand={brand} signedIn={isSignedIn} onCommunities={onCommunities} />}
          dockSwipe={swipeAccount} dock={swipeAccount ? mobileDock : null}
          profile={{
            passOrigin, account: authUser, identity, inboxSession: inboxMemory, accountLoading: authLoading, opening: openingOwnProfile,
            role: backendUser?.role, companion: Boolean(accountId && preferences.companion !== false && !preferences.pipDocked),
            playerId: brand.founding && identity?.linkNeedsReview ? null : linkedPlayerId,
            onWrappedArchive: wrappedScope ? () => go({ ...route, panel: "wrapped-archive" }, { returnable: true }) : null,
            onPlayer: () => openOwnProfile(), onPass: event => openMobileAccountDetails("pass", event),
            onMessages: () => go({ ...route, panel: "messages" }, { returnable: true }),
            onNotifications: () => go({ ...route, panel: "notifications" }, { returnable: true }),
            onCommunities, onClubs: matchdayActive ? () => go({ tab: "clubs" }) : null,
            onCalendar: matchdayActive ? () => browseMatches("calendar") : null,
            onCommunitySettings: onCommunitySettings ? () => {
              go({ ...route, panel: null }, { replace: true });
              onCommunitySettings();
            } : null,
            canRequestEditor: Boolean(backendUser && !isEditor), editorPending: hasPendingRequest,
            onRequestEditor: requestEditorAccess, onAdmin: isAdmin ? () => {
              go({ tab: "home" }); setAdminOpen(true); window.scrollTo(0, 0);
            } : null,
            message: { text: message, error: ownProfileError || accountSyncError, revision: refreshKey },
          }}
          settings={{
            preferences, change: changeAppearance, account: authUser, identity, canCustomize: Boolean(accountId),
            linked: Boolean(linkedPlayerId && !(brand.founding && identity?.linkNeedsReview)), canEdit: isEditor,
            opening: openingOwnProfile, error: ownProfileError,
            onOpenDetails: openMobileAccountDetails, onEditPlayer: editOwnPlayerFromAccount,
            onSignOut: signOutFromAccount,
          }} />}
      {!polishedMobileYou && !signingInOverlay && !modal && showPanel && route.panel === "account" && <Modal title="Account" className="mc-account-sheet mc-account-menu" onClose={closeAccount} showBrand={false} bottomSheet={ballersMobile} dockSwipe={swipeAccount}>
        {!ballersMobile && platform && <div className="bl-account-identity">
          <strong>{identity?.profile.displayName || backendUser?.name || authUser?.displayName || brand.name}</strong>
          <span>{brand.name} · {backendUser?.role || "Viewer"}</span>
        </div>}
        <div className="mc-account-actions">
          {authUser ? <>
            <button type="button" onClick={() => setModal("account")}>My account</button>
            {identity && <button type="button" onClick={() => setModal("pass")}>Lifetime Pass</button>}
            {wrappedScope && <button type="button" onClick={() => go({ ...route, panel: "wrapped-archive" }, { returnable: true })}>Wrapped collection</button>}
            {!ballersMobile && platform && accountId && <button type="button" onClick={() => setModal("companion")}>Companion</button>}
            {linkedPlayerId && <button type="button" onClick={() => openOwnProfile()} disabled={openingOwnProfile}>My player profile</button>}
          </> : <button type="button" onClick={signInForAction} disabled={signingIn}>Sign in</button>}
          <button type="button" onClick={showSettings}>Settings</button>
          {isSignedIn && <button type="button" onClick={() => setModal("chat")}>Messages</button>}
          {onCommunities && <button type="button" onClick={onCommunities}>Communities</button>}
          {platform && matchdayActive && <button type="button" onClick={() => go({ tab: "clubs" })}>Clubs</button>}
          {platform && matchdayActive && <button type="button" onClick={() => browseMatches("calendar")}>Calendar</button>}
          {onCommunitySettings && <button type="button" onClick={() => {
            go({ ...route, panel: null }, { replace: true });
            onCommunitySettings();
          }}>Community settings</button>}
          {backendUser && !isEditor && !hasPendingRequest && <button type="button" onClick={requestEditorAccess}>Request editor access</button>}
          {hasPendingRequest && <p>Editor request pending</p>}
          {isAdmin && <button type="button" onClick={() => {
            go({ tab: "home" }); setAdminOpen(true); window.scrollTo(0, 0);
          }}>Admin</button>}
          {authUser && <button type="button" onClick={signOutFromAccount}>Sign out</button>}
        </div>
        {message && <p role="status">{message}</p>}
        {ownProfileError && <p role="alert">{ownProfileError}</p>}
      </Modal>}
      {!polishedMobileYou && !modal && showPanel && route.panel === "wrapped-archive" && <Modal title="Wrapped collection" onClose={backToYou} showBrand={false}
        className={!ballersMobile ? "bl-desktop-wrapped-collection" : undefined}>
        {wrappedScope ? <MobileWrapped key={wrappedScope} active scope={wrappedScope} communityName={brand.name} archive />
          : <button type="button" onClick={signInForAction}>Sign in to view your season recaps</button>}
      </Modal>}
      {!polishedMobileYou && !modal && showPanel && route.panel === "settings" && <Modal title="Settings" className="mc-account-sheet" onClose={closeAccount} showBrand={false} bottomSheet={ballersMobile}>
        <h3>Appearance</h3>{appearance}
        {platform && accountId && ballersMobile && preferences.companion !== false && <button type="button" className="secondary-button"
          aria-pressed={Boolean(preferences.pipDocked)} onClick={() => changeAppearance("pipDocked", !preferences.pipDocked)}>Dock Pip</button>}
        <h3>Account &amp; privacy</h3>
        {authUser ? <button type="button" className="secondary-button" onClick={() => setModal("account")}>My account</button>
          : <p>Sign in to manage your account and linked player profile.</p>}
        <h3>Help</h3><p>Contact your club or community organizer for membership and recording access.</p>
      </Modal>}
      {(modal === "account" || modal === "pass" || modal === "companion") && authUser && <AccountProfileSettings
        account={authUser} role={backendUser?.role} linked={Boolean(linkedPlayerId)} clasicoSide={clasicoSide}
        initialSection={modal === "pass" ? "pass" : modal === "companion" ? "companion" : polishedMobileYou ? mobileAccountSection : "account"}
        mobilePage={polishedMobileYou && (modal === "account" || modal === "companion")}
        mobileCloseLabel={modal === "companion" ? "Back" : undefined}
        identity={identity} onProfileSaved={profile => {
          onProfileSaved?.(profile);
          invalidate("/players");
        }}
        appearance={polishedMobileYou ? undefined : appearance}
        key={accountId || authUser.uid} companion={backendUser?.companion}
        onCompanionSave={accountId ? companion => setBackendUser(current =>
          current?.id === accountId ? { ...current, companion } : current) : null}
        opening={openingOwnProfile} error={ownProfileError} canEdit={isEditor} onClose={closeModal}
        onOpenPlayer={() => openOwnProfile()}
        onEditPlayer={editOwnPlayerFromAccount} />}
      {modal === "awards" && <Awards onClose={closeModal} onPlayer={id => { closeModal(); showPlayer(id); }} refreshKey={refreshKey} />}
      {modal === "hall" && <HallOfFame onClose={closeModal} onPlayer={id => { closeModal(); showPlayer(id); }} refreshKey={refreshKey} />}
      {modal==='chat'&&isSignedIn&&<Chat onClose={closeModal}/>}
      {desktopInbox && isSignedIn && <Chat key={route.panel} onClose={closeAccount}
        initialSection={route.panel === "guide" ? "overview" : route.panel === "notifications" ? "notifications" : "chat"} />}
      {((profileRequestMode === "admin" && isAdmin) || (profileRequestMode === "edit" && linkedPlayerId)) &&
        <ProfileRequests key={`${backendUser?.id}:${linkedPlayerId}:${profileRequestMode}`} mode={profileRequestMode} legacyLinks={!platform}
          playerId={linkedPlayerId} onClose={() => {
            setProfileRequestMode(null);
            const opener = profileRequestOpener.current;
            profileRequestOpener.current = null;
            if (opener) requestAnimationFrame(() => opener.focus({ preventScroll: true }));
          }} />}
      </Suspense>
    {showHighlights && <Suspense fallback={<StateCard loading>Loading highlights…</StateCard>}>
      <MobileHighlights key={route.highlight} highlight={route.highlight} fullStory={polishedMobileYou}
      news={news} newsLoading={newsLoading} newsError={newsError} refreshKey={refreshKey}
      onClose={() => leaveDetail({ ...route, highlight: null })}
      onMatch={(id, detail) => openMatchDetail(id, detail, true)} onPlayer={showPlayer} />
    </Suspense>}
    {!inboxOnly && companion}
    </div>;
}

export default App;
