const ResultCorrection = lazy(() => import("../admin/ResultCorrection"));
import "../admin/operations.css";
import { lazy, Suspense } from "react";
const Captaincy = lazy(() => import("./Captaincy"));
import { formationSlots, formationsForSize } from "./clubPitch";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import SwipePager from "../../components/SwipePager";
import Modal from "../../components/Modal";
import { pushTab, readTab, useTabHistory } from "../../lib/tabHistory";
import { api, invalidateResources } from "../../lib/api";
import { useLiveRevision } from "../../lib/liveData";
import ClubPlayerAnalytics from "./ClubPlayerAnalytics";
const ClubContracts = lazy(() => import("./ClubContracts"));
import ClubMatchday from "./ClubMatchday";
import ClubFixtures, { ClubCrest, FixtureTeams } from "./ClubFixtures";
import ClubBetting from "./ClubBetting";
import ClubsPlayerDesk from "./ClubsPlayerDesk";
import ClubsNavigation, { ClubsAdminNavigation } from "./ClubsNavigation";
import useBallersMobile from "../ballers/useBallersMobile";
import { clubDateKey, fixtureDateLabel, upcomingFixtures as confirmedFixtures } from "./clubPresentation";
import { MobileClubDetail, MobileClubsLanding } from "./MobileClubs";
import "./clubs-mode.css";
import "./clubs-workspace.css";
import "./clubs-admin-dashboard.css";

const adminTrackingSections = ["adminDashboard", "adminQueue", "adminActivity"];
const defaultOperationsFilters = { type: "", severity: "", status: "", age: "", club: "", search: "", sort: "priority", page: 1 };
const dashboardMetrics = [
  { label: "Pending approvals", count: "pendingApplications", type: "formation", status: "pendingAdminApproval", alert: "high" },
  { label: "Sync issues", count: "syncFailures", type: "sync", alert: "high" },
  { label: "Pending settlements", count: "pendingSettlements", type: "settlement", alert: "high" },
  { label: "Wallet discrepancies", count: "walletDiscrepancies", type: "wallet-discrepancy", alert: "critical" },
];
const additionalMetrics = [
  { label: "Captain and member decisions", count: "captainAndMemberDecisions" },
  { label: "Contracts due within 7 days", count: "contractsExpiring7Days" },
  { label: "Offers expiring or selected", count: "offersExpiring24Hours" },
  { label: "Stale workflows", count: "staleWorkflows" },
  { label: "Recent failed admin actions", count: "recentFailedAdminActions" },
];
const operationsDate = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
const operationsTime = new Intl.DateTimeFormat(undefined, { timeStyle: "short" });
const operationsLabel = value => String(value || "Unknown").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/-/g, " ");
const auditLabels = {
  "formation-approve": "Formation approval",
  "formation-reject": "Formation rejection",
  adminApproved: "Club approved",
  formed: "Club formed",
  "wallet-starting-balance": "Starting wallet balance",
};

const formationSteps = [
  ["pendingMutualAgreement", "Players selected"],
  ["pendingMutualAgreement", "All members accepted"],
  ["pendingName", "Club name"],
  ["captainVote", "Captain election"],
  ["pendingCaptainDetailsApproval", "Club details"],
  ["pendingAdminApproval", "Admin approval"],
];

function formationProgress(status) {
  if (status === "rejected") return 0;
  if (status === "approved") return formationSteps.length;
  const order = {
    pendingMutualAgreement: 1,
    pendingName: 3,
    pendingCaptainVoteSetup: 4,
    captainVote: 4,
    pendingCaptainDetailsApproval: 5,
    pendingAdminApproval: 6,
  };
  return order[status] || 1;
}

function playerInitials(name = "") {
  return String(name).trim().split(/\s+/g).filter(Boolean).slice(0, 2).map(part => part[0]).join("").toUpperCase() || "GG";
}

function positionCode(position = "") {
  const value = String(position || "").trim().toUpperCase();
  if (value.includes("GK")) return "GK";
  if (value.includes("CB")) return "CB";
  if (value.includes("CDM")) return "CDM";
  if (value.includes("CAM")) return "CAM";
  if (value.includes("ST")) return "ST";
  if (value.includes("CF")) return "CF";
  return value.split(/\s+/g)[0] || "—";
}

function statusLabel(status) {
  return {
    pendingMutualAgreement: "Waiting for all members",
    pendingName: "Ready for club name",
    pendingCaptainVoteSetup: "Captain vote setup",
    captainVote: "Captain vote",
    pendingCaptainDetailsApproval: "Waiting for captain details approval",
    pendingAdminApproval: "Waiting for admin approval",
    approved: "Club approved",
    rejected: "Formation rejected",
  }[status] || status;
}

function formationNextStep(application, playerId) {
  const status = application?.status;
  const approvals = application?.memberApprovals || [];
  const member = approvals.find(item => String(item.playerId) === String(playerId));
  const pending = approvals.filter(item => item.status === "pending").length;
  const voted = (application?.captainVotes || []).some(item => String(item.voterPlayerId) === String(playerId));
  const votesLeft = Math.max(0, (application?.memberIds?.length || 0) - (application?.captainVotes?.length || 0));
  const isCaptain = (application?.electedCaptainIds || []).some(id => String(id) === String(playerId));
  const hasApproved = (application?.detailsApprovedBy || []).some(id => String(id) === String(playerId));
  const outstandingCaptains = (application?.electedCaptainIds || []).filter(id =>
    !(application?.detailsApprovedBy || []).some(approved => String(approved) === String(id)),
  ).length;

  if (status === "pendingMutualAgreement") {
    if (member?.status === "pending" && String(application?.founderPlayerId) !== String(playerId)) {
      return { title: "Your response is needed", description: "Accept or decline this invitation. The Club cannot move forward until every selected member responds." };
    }
    return { title: "Waiting for squad agreement", description: pending
      ? pending + " member" + (pending === 1 ? "" : "s") + " still need to respond before the permanent name and captain vote."
      : "Once all members have accepted, the formation can move to the permanent Club name." };
  }
  if (status === "pendingName") {
    return { title: "Choose a permanent Club name", description: "All members have accepted. Agree on the name carefully; an approved Club name is permanent." };
  }
  if (status === "pendingCaptainVoteSetup") {
    return { title: "Captain election comes next", description: "The two highest-OVR members become candidates. Every current member votes, and a tie creates co-captains." };
  }
  if (status === "captainVote") {
    return voted
      ? { title: "Your vote is recorded", description: votesLeft + " member" + (votesLeft === 1 ? "" : "s") + " still need to vote. The election completes after everyone votes." }
      : { title: "Cast your captain vote", description: "Choose one of the two highest-OVR candidates. Every member has one vote; a tie creates co-captains." };
  }
  if (status === "pendingCaptainDetailsApproval") {
    if (isCaptain && hasApproved) {
      return { title: "Waiting for the other captain approval", description: outstandingCaptains + " elected captain" + (outstandingCaptains === 1 ? "" : "s") + " still need to approve the same non-empty Club details." };
    }
    if (isCaptain) {
      return { title: "Approve the Club details", description: "Review the shared Club identity text and approve it. Any edit resets earlier approvals, so every elected captain must approve the same version." };
    }
    return { title: "Captain details approval is pending", description: "The elected captain or co-captains must approve the same Club details before the application reaches the administrator." };
  }
  if (status === "pendingAdminApproval") {
    return { title: "Waiting for administrator review", description: "All elected captains have approved the Club details. The admin will approve or reject the formation with a reason." };
  }
  if (status === "rejected") {
    return { title: "Review the formation decision", description: application?.rejectionReason || "Read the rejection reason, update the application and resubmit when ready." };
  }
  if (status === "approved") {
    return { title: "Club formation is approved", description: "Your Club is active. Use My Club to manage the squad, fixtures, and the next contract renewal." };
  }
  return null;
}

import { useWorkspaceBrand } from "../communities/WorkspaceBrand.jsx";

export default function ClubsMode({
  onReturnToMatchday, onCommunities, onCommunitySettings, authUser, isAdmin = false, adminEntry, onOpenOwnProfile, openingOwnProfile, ownProfileError, onRecordFixture, initialPredictionFixture, transitioning, fadePage,
  sharedShell, activeClubId, onClub, onCloseClub, onNavigateSection, onCalendar, onPublicFixtures, onPublicResults, onPublicPlayer,
  touchline, requestedSection, onOpenFixture, onOpenMatch, bookingView, onBookingViewChange, renderGrouped, platform,
  polishedMobile, mobileFooter, dockGestures,
}) {
  const brand = useWorkspaceBrand();
  const mobile = useBallersMobile();
  const [localPredictionFixture, setLocalPredictionFixture] = useState("");
  const [adminWorkspace, setAdminWorkspace] = useState(Boolean(adminEntry));
  const adminOnlyView = Boolean(isAdmin && (adminWorkspace || (!renderGrouped && !sharedShell && !authUser?.playerProfile)));
  const [clubNavigation, setClubNavigation] = useState(null);
  const grouped = Boolean(renderGrouped && !adminOnlyView);
  const predictionFixture = initialPredictionFixture || localPredictionFixture;
  const [clubs, setClubs] = useState([]);
  const [players, setPlayers] = useState([]);
  const [applications, setApplications] = useState([]);
  const [adminApplications, setAdminApplications] = useState([]);
  const [adminOverview, setAdminOverview] = useState(null);
  const [adminClubs, setAdminClubs] = useState([]);
  const [directoryQuery, setDirectoryQuery] = useState("");
  const [adminClubSearch, setAdminClubSearch] = useState("");
  const [adminClubStatus, setAdminClubStatus] = useState("all");
  const [expandedAdminClubId, setExpandedAdminClubId] = useState(null);
  const [adminMatches, setAdminMatches] = useState([]);
  const [adminMatchSearch, setAdminMatchSearch] = useState("");
  const [adminMatchStatus, setAdminMatchStatus] = useState("all");
  const [adminRejectReasons, setAdminRejectReasons] = useState({});
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [formationLoading, setFormationLoading] = useState(false);
  const [showFormationForm, setShowFormationForm] = useState(false);
  const [showClubGuide, setShowClubGuide] = useState(false);
  const [respondingId, setRespondingId] = useState(null);
  const [nameSavingId, setNameSavingId] = useState(null);
  const [error, setError] = useState("");
  const [myClubError, setMyClubError] = useState("");
  const [myClubLoadKey, setMyClubLoadKey] = useState(0);
  const [selectedPlayers, setSelectedPlayers] = useState(["", "", "", "", ""]);
  const [formation, setFormation] = useState("1-2-1");
  const [clubNameDrafts, setClubNameDrafts] = useState({});
  const [detailDrafts, setDetailDrafts] = useState({});
  const [busyId, setBusyId] = useState(null);
  const [joinRequests, setJoinRequests] = useState([]);
  const [joinRequestsAccount, setJoinRequestsAccount] = useState(null);
  const [mobileDetailView, setMobileDetailView] = useState(null);
  const [offerPlayer, setOfferPlayer] = useState("");
  const [offerAmount, setOfferAmount] = useState("");
  const [offerClub, setOfferClub] = useState("");
  const [activeSection, setActiveSection] = useState(() => {
    if (adminOnlyView) return "adminDashboard";
    const tab = readTab();
    if (tab === "matches") return "overview";
    if (["overview", "players"].includes(tab)) return tab;
    if (authUser?.playerProfile && ["myClub", "betting", "playerDesk", "market", "reviews"].includes(tab)) return tab;
    try {
      const focus = localStorage.getItem("gg-clubs-focus");
      return authUser?.playerProfile && focus === "myClub" ? "myClub" : "overview";
    } catch {
      return "overview";
    }
  });
  const [ultimateSubsection, setUltimateSubsection] = useState(() => readTab() === "matches" ? "matches" : "overview");
  const [myClubSubsection, setMyClubSubsection] = useState("squad");
  const [clubMatches, setClubMatches] = useState([]);
  const [captainRequests, setCaptainRequests] = useState([]);
  const [matchSubmitting, setMatchSubmitting] = useState(false);
  const [fixtureNotice, setFixtureNotice] = useState("");
  const [clubStats, setClubStats] = useState([]);
  const [clubWallet, setClubWallet] = useState(null);
  const [clubHistory, setClubHistory] = useState([]);
  const [playerAttributes, setPlayerAttributes] = useState({});
  const [selectedAnalyticsPlayerId, setSelectedAnalyticsPlayerId] = useState(null);
  const [auctionState, setAuctionState] = useState(null);
  const [auctionLoading, setAuctionLoading] = useState(false);
  const [joinDecisionReason, setJoinDecisionReason] = useState({});
  const [contractsOpen, setContractsOpen] = useState(false);
  const [requestsOpen, setRequestsOpen] = useState(false);
  const [requestsError, setRequestsError] = useState("");
  const [clubReceipt, setClubReceipt] = useState("");
  const [reviewCandidates, setReviewCandidates] = useState([]);
  const [reviewForm, setReviewForm] = useState({ candidateKey: "", stars: 5, observation: "" });
  const [reviewLoading, setReviewLoading] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const [commandCenter, setCommandCenter] = useState(null);
  const [receivedReviews, setReceivedReviews] = useState([]);
  const [clubDiscovery, setClubDiscovery] = useState(null);
  const directoryClubs = grouped && !mobile && directoryQuery.trim()
    ? clubs.filter(club => club.name.toLowerCase().includes(directoryQuery.trim().toLowerCase()) || String(club._id) === activeClubId)
    : clubs;
  const [playerSearch, setPlayerSearch] = useState("");
  const [operationsSummary, setOperationsSummary] = useState(null);
  const [operationsQueue, setOperationsQueue] = useState({ items: [], pagination: { page: 1, pages: 1, total: 0 }, generatedAt: null });
  const [operationsActivity, setOperationsActivity] = useState({ items: [], pagination: { page: 1, hasMore: false }, nextBefore: null });
  const operationsView = activeSection === "adminActivity" ? "activity" : "queue";
  const adminContent = useRef(null);
  const [operationsFilters, setOperationsFilters] = useState(defaultOperationsFilters);
  const [operationsSearchDraft, setOperationsSearchDraft] = useState("");
  const [operationsActivityFilter, setOperationsActivityFilter] = useState({ entityType: "", outcome: "", page: 1 });
  const [operationsLoading, setOperationsLoading] = useState(false);
  const [operationsError, setOperationsError] = useState("");
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [operationsActionId, setOperationsActionId] = useState(null);
  const [expandedOperationsItemId, setExpandedOperationsItemId] = useState(null);
  const [adminRecordId, setAdminRecordId] = useState(null);
  const operationsRequest = useRef({ sequence: 0 });
  const [adminRefresh, setAdminRefresh] = useState(0);

  const announce = message => {
    setAnnouncement("");
    window.setTimeout(() => setAnnouncement(message), 20);
  };

  const clubsRevision = useLiveRevision("clubs", "club-account");

  useEffect(() => {
    try {
      localStorage.removeItem("gg-clubs-focus");
    } catch {
      // Local storage is optional in restricted browser contexts.
    }
  }, []);

  useEffect(() => {
    let active = true;
    const requests = adminOnlyView
      ? [
          api("/clubs/meta"),
          api("/clubs/admin/overview"),
          api("/clubs/admin/clubs"),
          api("/clubs/admin/matches"),
          api("/clubs/admin/applications"),
        ]
      : [
          api("/clubs/meta"),
          api("/clubs"),
          api("/players"),
          api("/clubs/matches"),
          ...(authUser?.playerProfile ? [api("/clubs/formation/me")] : []),
        ];

    function loadJoinRequests() {
      if (!authUser?.playerProfile) return;
      api("/clubs/join-requests/me").then(data => {
        if (active && Array.isArray(data)) {
          setJoinRequests(data);
          setRequestsError("");
          setJoinRequestsAccount(String(authUser.playerProfile));
        }
      }).catch(() => { if (active) setRequestsError("Unable to load join requests."); });
    }

    if (polishedMobile && !adminOnlyView) {
      // The directory and fixture rows can render while the member tools load.
      const showAvailable = (request, update) => { void request.then(data => {
        if (active && Array.isArray(data)) update(data);
      }, () => {}); };
      showAvailable(requests[1], setClubs);
      showAvailable(requests[2], setPlayers);
      showAvailable(requests[3], setClubMatches);
      loadJoinRequests();
    }

    Promise.allSettled(requests)
      .then(settled => {
        if (!active) return;

        const valueAt = index => settled[index]?.status === "fulfilled" ? settled[index].value : null;
        const failed = settled
          .map((result, index) => result.status === "rejected" ? index : -1)
          .filter(index => index >= 0);

        if (settled[0].status === "fulfilled") setMeta(valueAt(0));

        if (adminOnlyView) {
          if (settled[1].status === "fulfilled") setAdminOverview(valueAt(1) || {});
          if (Array.isArray(valueAt(2))) {
            setAdminClubs(valueAt(2));
            setClubs(valueAt(2).filter(club => club.status === "approved"));
          }
          if (Array.isArray(valueAt(3))) {
            setAdminMatches(valueAt(3));
            setClubMatches(valueAt(3));
          }
          if (Array.isArray(valueAt(4))) setAdminApplications(valueAt(4));
          setPlayers([]);
          setApplications([]);

          const adminLabels = ["Clubs configuration", "Admin overview", "Club directory", "Club matches", "Applications"];
          const adminFailures = failed.map(index => adminLabels[index]).filter(Boolean);
          if (adminFailures.length) {
            setError("Couldn’t load " + adminFailures.join(", ").toLowerCase() + ". Use Refresh to retry.");
          } else {
            setError("");
          }
        } else {
          if (Array.isArray(valueAt(1))) setClubs(valueAt(1));
          if (Array.isArray(valueAt(2))) setPlayers(valueAt(2));
          if (Array.isArray(valueAt(3))) setClubMatches(valueAt(3));
          if (!authUser?.playerProfile || Array.isArray(valueAt(4))) setApplications(valueAt(4) || []);

          const viewerLabels = ["Clubs configuration", "Club directory", "Players", "Club matches", "Formation status"];
          const criticalFailures = failed.filter(index => index === 0 || index === 1);
          if (criticalFailures.length) {
            const labels = criticalFailures.map(index => viewerLabels[index]).filter(Boolean);
            setError("Couldn’t load " + labels.join(" or ").toLowerCase() + ". Please refresh.");
          } else {
            // Formation/match data is supplemental. Do not block the whole UI
            // or flash a generic global error when one optional request fails.
            setError("");
          }

          if (!polishedMobile) loadJoinRequests();
        }
      })
      .catch(requestError => {
        if (!active) return;
        setError(requestError.message || "Clubs could not be loaded.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [authUser, adminOnlyView, clubsRevision, adminRefresh, polishedMobile]);

  const respondToAdminApplication = async (applicationId, action) => {
    try {
      setBusyId("admin-" + applicationId);
      await api("/clubs/admin/applications/" + applicationId + "/" + action, {
        method: "POST",
        body: action === "reject"
          ? { reason: adminRejectReasons[applicationId] || "" }
          : undefined,
      });
      const [overviewData, clubData, matchData, applicationData] = await Promise.all([
        api("/clubs/admin/overview"),
        api("/clubs/admin/clubs"),
        api("/clubs/admin/matches"),
        api("/clubs/admin/applications"),
      ]);
      setAdminOverview(overviewData || null);
      setAdminClubs(Array.isArray(clubData) ? clubData : []);
      setAdminMatches(Array.isArray(matchData) ? matchData : []);
      setAdminApplications(Array.isArray(applicationData) ? applicationData : []);
      setClubs(Array.isArray(clubData) ? clubData.filter(club => club.status === "approved") : []);
      await refreshOperationsCenter();
      announce(action === "approve" ? "Club formation approved." : "Club formation rejected.");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyId(null);
    }
  };

  const refreshOperationsCenter = async ({
    filters = operationsFilters,
    activityFilters = operationsActivityFilter,
  } = {}) => {
    if (!isAdmin) return;
    const queueParams = new URLSearchParams({
      page: String(filters.page || 1),
      limit: "25",
      sort: filters.sort || "priority",
    });
    if (filters.type) queueParams.set("type", filters.type);
    if (filters.severity) queueParams.set("severity", filters.severity);
    if (filters.status) queueParams.set("status", filters.status);
    if (filters.age) queueParams.set("age", filters.age);
    if (filters.club) queueParams.set("club", filters.club);
    if (filters.search) queueParams.set("search", filters.search);
    const selectedActivity = operationsView === "activity" ? activityFilters : {};
    const activityParams = new URLSearchParams({
      page: String(selectedActivity.page || 1),
      limit: "20",
    });
    if (selectedActivity.entityType) activityParams.set("entityType", selectedActivity.entityType);
    if (selectedActivity.outcome) activityParams.set("outcome", selectedActivity.outcome);

    const sequence = ++operationsRequest.current.sequence;
    setOperationsLoading(true);
    setOperationsError("");
    const [summary, queue, activity] = await Promise.allSettled([
      api("/clubs/admin/operations/summary"),
      api("/clubs/admin/operations/queue?" + queueParams.toString()),
      api("/clubs/admin/operations/activity?" + activityParams.toString()),
    ]);
    if (operationsRequest.current.sequence !== sequence) return;
    if (summary.status === "fulfilled") setOperationsSummary(summary.value);
    if (queue.status === "fulfilled") setOperationsQueue(queue.value);
    if (activity.status === "fulfilled") setOperationsActivity(activity.value);
    const unavailable = [[summary, "workload counts"], [queue, "action queue"], [activity, "activity"]]
      .filter(([result]) => result.status === "rejected").map(([, label]) => label);
    if (unavailable.length) setOperationsError("Couldn’t refresh " + unavailable.join(", ") + ". Showing the last available records.");
    setOperationsLoading(false);
  };

  const runOperationsAction = async item => {
    if (!item || !["retry-sync", "settle-match", "review-formation"].includes(item.action)) {
      setOperationsError("This item requires inspection in its existing workflow.");
      return;
    }
    if (item.action === "settle-match" && !window.confirm("Settle this completed Club Match using the canonical settlement service? This affects wallet ledgers.")) return;
    setOperationsActionId(item.id);
    setOperationsError("");
    try {
      if (item.action === "retry-sync") {
        const result = await api("/clubs/admin/operations/sync/" + item.entityId + "/retry", { method: "POST" });
        if (!result?.success) setOperationsError(result?.message || "The sync remains unresolved; inspect its updated error before trying again.");
      } else if (item.action === "settle-match") {
        await api("/clubs/matches/" + item.entityId + "/settle", { method: "POST" });
      }
      const [overviewData, clubData, matchData, applicationData] = await Promise.all([
        api("/clubs/admin/overview"),
        api("/clubs/admin/clubs"),
        api("/clubs/admin/matches"),
        api("/clubs/admin/applications"),
      ]);
      setAdminOverview(overviewData || null);
      setAdminClubs(Array.isArray(clubData) ? clubData : []);
      setAdminMatches(Array.isArray(matchData) ? matchData : []);
      setAdminApplications(Array.isArray(applicationData) ? applicationData : []);
      await refreshOperationsCenter();
      announce(item.action === "retry-sync" ? "Canonical Club sync retry attempted." : "Club Match settlement action completed.");
    } catch (requestError) {
      setOperationsError(requestError.message || "The operational action failed. Review the item and audit history.");
      await refreshOperationsCenter();
    } finally {
      setOperationsActionId(null);
    }
  };

  function openAdminSection(section, focus = true) {
    setActiveSection(section);
    adminContent.current?.scrollTo({ top: 0, behavior: "instant" });
    window.scrollTo({ top: 0, behavior: "instant" });
    if (focus) window.requestAnimationFrame(() => adminContent.current?.focus({ preventScroll: true }));
  }

  function openAdminRecord(section, id) {
    setAdminRecordId(id);
    openAdminSection(section, false);
  }

  function openAdminClub(clubId) {
    setAdminClubSearch("");
    setAdminClubStatus("all");
    setExpandedAdminClubId(String(clubId));
    openAdminRecord("adminClubs", clubId);
  }

  useEffect(() => {
    if (!adminRecordId) return;
    const record = document.getElementById("clubs-admin-record-" + adminRecordId);
    if (record) {
      record.focus({ preventScroll: true });
      record.scrollIntoView({ block: "nearest" });
    }
  }, [activeSection, adminRecordId, adminApplications, adminClubs, adminMatches]);

  useEffect(() => {
    if (!adminOnlyView || !adminTrackingSections.includes(activeSection)) return undefined;
    // This section refreshes server-sourced operational data on entry and when its filters change.
    refreshOperationsCenter().catch(() => {});
    const requests = operationsRequest.current;
    return () => { requests.sequence++; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Filter state is the deliberate reload trigger.
  }, [adminOnlyView, activeSection, operationsFilters, operationsActivityFilter, operationsView, clubsRevision]);

  const refreshCommandCenter = async () => {
    if (!authUser?.playerProfile) {
      setCommandCenter(null);
      return null;
    }
    try {
      const data = await api("/clubs/home");
      setCommandCenter(data || null);
      return data || null;
    } catch (e) {
      console.warn("Clubs command center refresh failed:", e.message);
      return null;
    }
  };

  const openCommandAction = action => {
    if (!action) return;
    if (action.type === "join-request") setRequestsOpen(true);
    if (action.type === "renewal") return setContractsOpen(true);
    if (action.section === "myClub" && action.subsection === "auctions") {
      navigatePrimaryTab("market");
    } else if (action.section === "myClub" && !touchline) {
      navigatePrimaryTab("myClub");
      setMyClubSubsection("squad");
    } else if (action.subsection === "matches") {
      navigatePrimaryTab("matches");
    } else if (touchline) {
      navigatePrimaryTab("myClub");
      setMyClubSubsection("squad");
    } else {
      navigatePrimaryTab("overview");
    }
    window.setTimeout(() => {
      const target = document.getElementById(
        action.type === "auction-choose" || action.type === "auction-approve"
            ? "clubs-auction-desk"
            : action.type === "match-today" || action.type === "match-upcoming" || action.type === "match-respond"
              ? "clubs-match-center"
              : action.type === "join-request"
                ? "clubs-join-requests"
                : "clubs-formation-pipeline",
      );
      target?.scrollIntoView({ behavior: touchline ? "auto" : "smooth", block: "start" });
    }, 80);
  };

  const refreshReviews = async () => {
    if (!authUser) return;
    try {
      setReviewLoading(true);
      const [eligible, received] = await Promise.all([
        api("/clubs/reviews/eligible/me"),
        api("/clubs/reviews/player/" + authUser.playerProfile),
      ]);
      setReviewCandidates(Array.isArray(eligible) ? eligible : []);
      setReceivedReviews(Array.isArray(received) ? received : []);
    } catch (e) {
      setError(e.message || "Couldn’t load your Club reviews.");
    } finally {
      setReviewLoading(false);
    }
  };

  const submitReview = async event => {
    event.preventDefault();
    const candidate = reviewCandidates.find(item => item.playerId === reviewForm.candidateKey?.split(":")[0] && item.relationship === reviewForm.candidateKey?.split(":")[1]);
    if (!candidate) {
      setError("Choose an eligible teammate or opponent.");
      return;
    }
    try {
      setBusyId("review");
      await api("/clubs/reviews", {
        method: "POST",
        body: {
          reviewedPlayerId: candidate.playerId,
          relationship: candidate.relationship,
          stars: Number(reviewForm.stars),
          observation: reviewForm.observation,
        },
      });
      setReviewForm({ candidateKey: "", stars: 5, observation: "" });
      await refreshReviews();
      announce("Player review submitted.");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyId(null);
    }
  };

  const refreshClubMatches = async () => {
    const data = await api("/clubs/matches");
    const next = Array.isArray(data) ? data : [];
    setClubMatches(next);
  };

  function reconcileFixture(fixture, notice) {
    const keepOthers = items => items.filter(item => String(item._id) !== String(fixture._id));
    setCaptainRequests(current => fixture.status === "requested" ? [...keepOthers(current), fixture] : keepOthers(current));
    setClubMatches(current => fixture.status === "accepted" ? [...keepOthers(current), fixture] : keepOthers(current));
    setFixtureNotice(notice);
    announce(notice);
    void Promise.allSettled([refreshClubMatches(), refreshCommandCenter()]);
  }

  const refreshAuctionState = async () => {
    if (!authUser) return;
    try {
      setAuctionLoading(true);
      const data = await api("/clubs/auction/me");
      setAuctionState(data || null);
    } catch (e) {
      setError(e.message);
    } finally {
      setAuctionLoading(false);
    }
  };

  const chooseAuctionOffer = async (offerId, decline = false) => {
    if (!window.confirm(decline ? "Decline this signing offer?" : "Choose this club and decline all other offers? Captain approval is still required.")) return;
    setError("");
    setClubReceipt("");
    try {
      setBusyId("auction-" + offerId);
      await api("/clubs/auction/offers/" + offerId + (decline ? "/decline" : "/choose"), { method: "POST" });
      await refreshAuctionState();
      await refreshCommandCenter();
      setClubReceipt(decline ? "Offer declined." : "Offer selected. Waiting for captain approval.");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyId(null);
    }
  };

  const respondToJoinRequest = async (requestId, accept) => {
    setError("");
    setClubReceipt("");
    try {
      setBusyId("join-" + requestId);
      const result = await api("/clubs/join-requests/" + requestId + "/respond", {
        method: "POST",
        body: { accept, reason: joinDecisionReason[requestId] || "" },
      });
      const affected = players.find(p => String(p._id) === String(result.request.playerId))?.name || "Player";
      setClubReceipt(affected + (result.pendingCaptainApproval ? " · Waiting for the other captain." : accept ? " joined the squad." : " · Request declined."));
      const data = await api("/clubs/join-requests/me");
      setJoinRequests(Array.isArray(data) ? data : []);
      const clubsData = await api("/clubs");
      setClubs(Array.isArray(clubsData) ? clubsData : []);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyId(null);
    }
  };

  const approveAuctionOffer = async offerId => {
    setError("");
    setClubReceipt("");
    try {
      setBusyId("auction-" + offerId);
      const result = await api("/clubs/auction/offers/" + offerId + "/approve", { method: "POST" });
      const clubsData = await api("/clubs");
      setClubs(Array.isArray(clubsData) ? clubsData : []);
      await refreshAuctionState();
      await refreshCommandCenter();
      setClubReceipt(result.pendingCaptainApproval ? "Signing awaits the other captain." : "Signing complete. Squad updated.");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyId(null);
    }
  };

  const sendJoinRequest = async clubId => {
    setError("");
    try {
      setBusyId(clubId);
      const request = await api("/clubs/join-requests", { method: "POST", body: { clubId } });
      if (polishedMobile && request?._id) setJoinRequests(previous => [request, ...previous.filter(item => item._id !== request._id)]);
      const data = await api("/clubs/join-requests/me");
      setJoinRequests(Array.isArray(data) ? data : []);
      announce("Join request sent.");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyId(null);
    }
  };

  const makeOffer = async event => {
    event.preventDefault();
    setError("");
    if (!offerClub || !offerPlayer || !offerAmount) {
      setError("Choose a club, player and offer amount.");
      return;
    }
    try {
      setBusyId("offer");
      await api("/clubs/auction/offers", {
        method: "POST",
        body: { clubId: offerClub, playerId: offerPlayer, amount: Number(offerAmount) },
      });
      setOfferPlayer("");
      setOfferAmount("");
      setClubReceipt("Offer sent. The player must choose your club before captain approval.");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyId(null);
    }
  };

  const requestClubMatch = async ({ clubAId, clubBId, fixtureDate }) => {
    setError("");
    setFixtureNotice("");
    if (!clubAId || !clubBId || !fixtureDate) {
      setError("Choose two clubs and a future match date.");
      return false;
    }
    if (clubAId === clubBId) {
      setError("Choose two different clubs.");
      return false;
    }
    try {
      setMatchSubmitting(true);
      const fixture = await api("/clubs/matches", {
        method: "POST",
        body: { clubAId, clubBId, fixtureDate },
      });
      reconcileFixture(fixture, "Fixture request sent.");
      return true;
    } catch (e) {
      setError(e.message);
      return false;
    } finally {
      setMatchSubmitting(false);
    }
  };

  const respondToClubMatch = async (matchId, accept) => {
    setError("");
    setFixtureNotice("");
    try {
      setBusyId(matchId);
      const fixture = await api("/clubs/matches/" + matchId + "/respond", { method: "POST", body: { accept } });
      reconcileFixture(fixture, fixture.status === "requested" ? "Your response is recorded. Waiting for the other captain." :
        fixture.status === "accepted" ? "Fixture confirmed." : "Fixture request declined.");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyId(null);
    }
  };

  const cancelClubMatch = async matchId => {
    if (!window.confirm("Cancel this fixture for both clubs? This decision will be recorded and cannot be undone.")) return;
    setError("");
    setFixtureNotice("");
    try {
      setBusyId(matchId);
      const fixture = await api("/clubs/matches/" + matchId + "/cancel", { method: "POST" });
      reconcileFixture(fixture, "Fixture cancelled.");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyId(null);
    }
  };

  const clubMap = useMemo(() => new Map(clubs.map(club => [String(club._id), club])), [clubs]);
  const clubName = clubId => clubMap.get(String(clubId))?.name || "Unknown club";
  const currentPlayerId = authUser?.playerProfile ? String(authUser.playerProfile) : "";
  const adminClubStatuses = [...new Set(adminClubs.map(club => String(club.status || "unknown")))].sort();
  const filteredAdminClubs = useMemo(() => {
    const query = adminClubSearch.trim().toLowerCase();
    return adminClubs.filter(club => {
      const status = String(club.status || "unknown");
      if (adminClubStatus !== "all" && status !== adminClubStatus) return false;
      if (!query) return true;
      const searchable = [
        club.name, club.description, status,
        ...(club.members || []).map(member => member?.name),
      ].filter(Boolean).join(" ").toLowerCase();
      return searchable.includes(query);
    });
  }, [adminClubs, adminClubSearch, adminClubStatus]);
  const adminClubMemberCount = adminClubs.reduce((total, club) => total + Number(club.memberCount || club.memberIds?.length || 0), 0);
  const adminClubApprovedCount = adminClubs.filter(club => club.status === "approved").length;
  const adminClubTotalBalance = adminClubs.reduce((total, club) => total + Number(club.balance || 0), 0);
  const adminRosterNames = new Map(adminClubs.flatMap(club =>
    (club.members || []).map(member => [String(member._id), member.name]),
  ));
  const adminMatchStatuses = [...new Set(adminMatches.map(match => match.status).filter(Boolean))].sort();
  const matchSearch = adminMatchSearch.trim().toLowerCase();
  const filteredAdminMatches = adminMatches.filter(match =>
    (adminMatchStatus === "all" || match.status === adminMatchStatus) &&
    [match.clubAId?.name, match.clubBId?.name, match.fixtureDate, match._id, match.mainMatchId]
      .some(value => String(value || "").toLowerCase().includes(matchSearch)),
  );
  const currentClub =
    clubs.find(club => club.memberIds?.some(id => String(id) === currentPlayerId)) || null;
  const openApplications = applications.filter(application => !["approved", "rejected"].includes(application.status));
  const activeFormationApplication = openApplications[0] || null;
  const rejectedFormation = !currentClub && applications.find(application => application.status === "rejected");
  const today = clubDateKey();
  const currentClubMatches = currentClub
    ? clubMatches.filter(match => [String(match.clubAId), String(match.clubBId)].includes(String(currentClub._id)))
    : [];
  const nextClubMatch = currentClubMatches
    .filter(match => match.status === "accepted" && (match.fixtureDate || clubDateKey(match.scheduledAt)) >= today)
    .sort((a, b) => new Date(a.scheduledAt || a.fixtureDate || 0) - new Date(b.scheduledAt || b.fixtureDate || 0))[0] || null;
  const upcomingFixtures = clubMatches.filter(match =>
    match.status === "accepted" && (match.fixtureDate || clubDateKey(match.scheduledAt)) >= today,
  );
  const featuredFixture = !touchline && currentClub ? nextClubMatch : upcomingFixtures[0];
  const completedClubMatches = currentClubMatches.filter(match => match.status === "completed");
  const clubTotalBudget = Math.max(0, Number(clubWallet?.club?.balance ?? currentClub?.balance ?? 0));
  const clubCommittedBudget = Math.max(0, Number(clubWallet?.club?.committedBalance ?? currentClub?.committedBalance ?? 0));
  const clubAvailableBudget = Math.max(0, clubTotalBudget - clubCommittedBudget);
  const clubReservedPercent = clubTotalBudget > 0
    ? Math.min(100, Math.round((clubCommittedBudget / clubTotalBudget) * 100))
    : 0;
  const myCaptainClubs = clubs.filter(club =>
    club.memberIds?.some(id => String(id) === currentPlayerId) &&
    club.captainIds?.some(id => String(id) === currentPlayerId),
  );
  const captainClubKey = myCaptainClubs.map(club => String(club._id)).join(",");
  const incomingMatchCount = captainRequests.filter(match =>
    myCaptainClubs.some(club => String(club._id) === String(match.clubBId)) &&
    !match.captainResponses?.some(response => String(response.captainId) === currentPlayerId),
  ).length;
  useEffect(() => {
    if (!captainClubKey || !currentPlayerId) return undefined;
    let active = true;
    api("/clubs/matches/requests/me").then(requests => {
      if (active && Array.isArray(requests)) setCaptainRequests(requests);
    }).catch(() => {});
    return () => { active = false; };
  }, [captainClubKey, currentPlayerId, clubsRevision]);
  const squadSize = currentClub?.memberIds?.length || 4;
  const formations = meta?.["formations" + squadSize] || formationsForSize([4, 5, 6].includes(squadSize) ? squadSize : 4);
  const safeFormation = formations.includes(formation) ? formation : formations[0];

  const navigationItems = adminOnlyView
    ? [
      { key: "adminDashboard", label: "Dashboard", group: "Workspace" },
      { key: "adminApplications", label: "Applications", group: "Club management", badge: adminApplications.length },
      { key: "adminClubs", label: "Clubs", group: "Club management" },
      { key: "adminMatches", label: "Matches", group: "Club management" },
      { key: "adminQueue", label: "Action queue", group: "Tracking" },
      { key: "adminActivity", label: "Activity & audit", group: "Tracking" },
      ...(currentPlayerId ? [{ key: "overview", label: "Club Hub", group: "Player workspace" }] : []),
    ] : [
      { key: "overview", label: "Club Hub" },
      ...(currentPlayerId ? [{ key: "myClub", label: "My Club" }] : []),
      { key: "matches", label: mobile ? "Fixtures" : "Matches", badge: incomingMatchCount },
      ...(currentPlayerId ? [
        { key: "betting", label: "Betting", secondary: mobile }, { key: "playerDesk", label: "My Player", secondary: mobile },
        { key: "market", label: "Market", secondary: !mobile },
      ] : []),
      { key: "players", label: "Players", secondary: Boolean(currentPlayerId) },
      ...(currentPlayerId ? [{ key: "reviews", label: "Reviews", secondary: true }] : []),
      ...(isAdmin ? [{ key: "admin", label: "Admin", secondary: true }] : []),
    ];
  const primaryTabKeys = navigationItems.filter(item => !item.secondary).map(item => item.key);
  const activePrimaryTabKey = adminOnlyView
    ? activeSection
    : activeSection === "overview"
      ? ultimateSubsection === "matches" ? "matches" : "overview"
      : activeSection;
  const navigatePrimaryTab = (key, fromHistory = false) => {
    const item = navigationItems.find(entry => entry.key === key);
    if (!item) return;
    if (mobile && !adminOnlyView && activePrimaryTabKey !== key) {
      fadePage(() => openPrimaryTab(key, fromHistory, item.label));
    } else openPrimaryTab(key, fromHistory, item.label);
  };
  function openPrimaryTab(key, fromHistory, label) {
    if (key === "admin" && isAdmin) {
      setAdminWorkspace(true);
      setActiveSection("adminDashboard");
      window.scrollTo(0, 0);
      return;
    }
    if (adminOnlyView) {
      if (key === "overview") setAdminWorkspace(false);
      setAdminRecordId(null);
      openAdminSection(key);
      return;
    }
    if (key === "overview") {
      setActiveSection("overview");
      setUltimateSubsection("overview");
    } else if (key === "matches") {
      setActiveSection("overview");
      setUltimateSubsection("matches");
    } else {
      setActiveSection(key);
    }
    if ((grouped || activePrimaryTabKey !== key) && !fromHistory) {
      if (onNavigateSection) onNavigateSection(key);
      else pushTab("clubs", key);
    }
    announce("Opened " + label + ".");
  }
  useTabHistory((workspace, tab) => {
    if (workspace !== "clubs" || adminOnlyView) return;
    const destination = navigationItems.some(item => item.key === tab && item.key !== "admin") ? tab : "overview";
    navigatePrimaryTab(destination, true);
  });
  const syncSection = useEffectEvent(section => {
    if (adminOnlyView) return;
    const key = { bookings: "matches", directory: "overview", betHistory: "betting" }[section] || section;
    if (key !== activePrimaryTabKey) navigatePrimaryTab(key, true);
  });
  useEffect(() => {
    if (requestedSection) syncSection(requestedSection);
  }, [requestedSection]);
  useEffect(() => {
    if (polishedMobile && activeClubId || requestedSection !== "directory" || activeSection !== "overview") return;
    const frame = requestAnimationFrame(() => document.getElementById("clubs-official-directory")?.scrollIntoView({ block: "start" }));
    return () => cancelAnimationFrame(frame);
  }, [requestedSection, activeSection, activeClubId, polishedMobile]);
  const currentClubMemberKey = (currentClub?.memberIds || []).map(String).join(",");

  useEffect(() => {
    let active = true;
    if (adminOnlyView || !currentClub?._id) {
      return undefined;
    }

    const memberIds = currentClubMemberKey.split(",").filter(Boolean);

    const requests = [
      api("/clubs/" + currentClub._id + "/stats"),
      api("/clubs/" + currentClub._id + "/history"),
      api("/clubs/" + currentClub._id + "/wallet"),
      ...memberIds.map(playerId =>
        api("/players/" + playerId + "/attributes").catch(() => null),
      ),
    ];

    Promise.allSettled(requests)
      .then(results => {
        if (!active) return;
        const valueAt = index => results[index]?.status === "fulfilled" ? results[index].value : null;
        const [statsResult, historyResult, walletResult] = results;
        const failures = [];
        if (statsResult?.status === "fulfilled") {
          setClubStats(Array.isArray(statsResult.value?.stats) ? statsResult.value.stats : []);
        } else {
          failures.push({ label: "Club statistics", error: statsResult?.reason });
        }
        if (historyResult?.status === "fulfilled") {
          setClubHistory(Array.isArray(historyResult.value) ? historyResult.value : []);
        } else {
          failures.push({ label: "Club history", error: historyResult?.reason });
        }
        if (walletResult?.status === "fulfilled") {
          setClubWallet(walletResult.value || null);
        } else {
          failures.push({ label: "Club wallet", error: walletResult?.reason });
        }

        const nextAttributes = {};
        memberIds.forEach((playerId, index) => {
          const attribute = valueAt(index + 3);
          if (attribute) nextAttributes[playerId] = attribute;
        });
        setPlayerAttributes(nextAttributes);

        if (failures.length) {
          const labels = failures.map(item => item.label);
          const requestId = failures.map(item => item.error?.requestId).find(Boolean);
          const detail = failures[0].error?.message;
          const reference = requestId && !String(detail || "").includes(requestId) ? ` Reference ID: ${requestId}.` : "";
          setMyClubError(`Couldn’t load ${labels.join(", ").toLowerCase()}. ${detail || "Retry to try again."}${reference}`);
        } else {
          setMyClubError("");
        }
      })
      .catch(requestError => {
        if (!active) return;
        setMyClubError(requestError.message || "Club details could not be loaded.");
      });

    return () => {
      active = false;
    };
  }, [adminOnlyView, currentClub?._id, currentClubMemberKey, myClubLoadKey, clubsRevision]);


  const availablePlayers = useMemo(
    () => players.filter(player => String(player._id) !== currentPlayerId),
    [players, currentPlayerId],
  );

  const refreshApplications = async () => {
    if (!authUser) return;
    const data = await api("/clubs/formation/me");
    setApplications(Array.isArray(data) ? data : []);
  };

  const updatePlayerSelection = (slot, value) => {
    setSelectedPlayers(current =>
      current.map((item, index) => index === slot ? value : item),
    );
  };

  const startFormation = async event => {
    event.preventDefault();
    setError("");

    const ids = selectedPlayers.filter(Boolean);
    if (ids.length < 3 || ids.length > 5 || new Set(ids).size !== ids.length) {
      setError("Invite three to five different players to form a 4–6 player Club.");
      return;
    }

    try {
      setFormationLoading(true);
      await api("/clubs/formation", {
        method: "POST",
        body: { playerIds: ids },
      });
      setSelectedPlayers(["", "", "", "", ""]);
      await refreshApplications();
      announce("Club formation invitation sent to the selected players.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setFormationLoading(false);
    }
  };

  const respondToFormation = async (applicationId, accept) => {
    setError("");

    try {
      setRespondingId(applicationId);
      await api("/clubs/formation/" + applicationId + "/respond", {
        method: "POST",
        body: { accept },
      });
      await refreshApplications();
      await refreshCommandCenter();
      announce(accept ? "Club formation invitation accepted." : "Club formation invitation declined.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setRespondingId(null);
    }
  };

  const startCaptainVote = async applicationId => { setError(""); try { setBusyId(applicationId); await api("/clubs/formation/" + applicationId + "/captain/setup", { method: "POST" }); await refreshApplications(); await refreshCommandCenter(); announce("Captain vote is ready."); } catch (e) { setError(e.message); } finally { setBusyId(null); } };

  const captainVote = async (applicationId, candidatePlayerId) => { setError(""); try { setBusyId(applicationId); await api("/clubs/formation/" + applicationId + "/captain/vote", { method: "POST", body: { candidatePlayerId } }); await refreshApplications(); await refreshCommandCenter(); announce("Captain vote recorded."); } catch (e) { setError(e.message); } finally { setBusyId(null); } };

  const submitDetails = async (applicationId, savedDetails = "") => {
    const details = String(detailDrafts[applicationId] ?? savedDetails ?? "").trim();
    if (!details) {
      setError("Add the Club details before approving them.");
      return;
    }
    setError("");
    try {
      setBusyId(applicationId);
      await api("/clubs/formation/" + applicationId + "/details", {
        method: "POST",
        body: { details },
      });
      await refreshApplications();
      announce("Club details approval recorded.");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyId(null);
    }
  };

  const proposeName = async applicationId => {
    const name = String(clubNameDrafts[applicationId] || "").trim();
    setError("");

    if (!name) {
      setError("Enter a club name first.");
      return;
    }

    try {
      setNameSavingId(applicationId);
      await api("/clubs/formation/" + applicationId + "/name", {
        method: "POST",
        body: { name },
      });
      await refreshApplications();
      await refreshCommandCenter();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setNameSavingId(null);
    }
  };

  useEffect(() => {
    if (!authUser?.playerProfile) return undefined;

    let active = true;
    const timer = window.setTimeout(async () => {
      if (!active) return;
      try {
        const data = await api("/clubs/home");
        if (active) setCommandCenter(data || null);
      } catch (error) {
        console.warn("Clubs command center refresh failed:", error?.message || error);
      }
    }, 0);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [authUser, clubsRevision]);

  useEffect(() => {
    if (!authUser || activeSection !== "reviews") return undefined;
    let active = true;
    api("/clubs/reviews/eligible/me").then(data => {
      if (active) setReviewCandidates(Array.isArray(data) ? data : []);
    }).catch(e => {
      if (active) setError(e.message || "Couldn’t load your Club reviews.");
    });
    if (authUser.playerProfile) {
      api("/clubs/reviews/player/" + authUser.playerProfile).then(data => {
        if (active) setReceivedReviews(Array.isArray(data) ? data : []);
      }).catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [authUser, activeSection, clubsRevision]);

  useEffect(() => {
    if (activeSection !== "players") return undefined;
    let active = true;
    api("/clubs/players/discovery").then(data => {
      if (active && Array.isArray(data)) setClubDiscovery(data);
    }).catch(error => {
      if (active) setError(error.message || "Could not load player discovery.");
    });
    return () => { active = false; };
  }, [activeSection, clubsRevision]);

  const discoveryPlayers = (clubDiscovery || players).filter(player =>
    (player.name || "").toLowerCase().includes(playerSearch.trim().toLowerCase()),
  );

  useEffect(() => {
    if (!authUser?.playerProfile || !["market","overview","myClub"].includes(activeSection)) return undefined;
    let active = true;
    api("/clubs/auction/me")
      .then(data => {
        if (active) setAuctionState(data || null);
      })
      .catch(e => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [authUser, activeSection, clubsRevision]);

  const pendingJoinCount = joinRequests.filter(req => req.status === "pending" && String(req.clubId) === String(currentClub?._id)).length;
  const clubOvrValues = (currentClub?.memberIds || [])
    .map(id => Number(playerAttributes[String(id)]?.currentOvr ?? playerAttributes[String(id)]?.ovr))
    .filter(Number.isFinite);
  const squadHasCompleteOvr =
    Boolean(currentClub?.memberIds?.length) &&
    currentClub.memberIds.length >= 4 &&
    currentClub.memberIds.length <= 6 &&
    clubOvrValues.length === currentClub.memberIds.length;
  const clubOvr = squadHasCompleteOvr
    ? Math.round(clubOvrValues.reduce((sum, value) => sum + value, 0) / clubOvrValues.length)
    : null;

  const restriction = (clubId, id) => auctionState?.restrictions?.find(row => String(row.clubId) === String(clubId) && String(row.playerId) === id);
  const signingNotice = !currentClub && auctionState?.ownOffers?.filter(o => ["active","chosenByPlayer"].includes(o.status) && new Date(o.expiresAt) > new Date()).map(o =>
    <section key={o._id} className="cc-actions">
      <small>{o.status === "active" ? "Signing offer" : "Awaiting captain approval"}</small>
      <h3>{clubName(o.clubId)} · {o.amount} credits</h3>
      <p>Expires {new Date(o.expiresAt).toLocaleString()}</p>
      <button className="cc-primary" onClick={() => navigatePrimaryTab("market")}>View offer</button>
    </section>);
  const clubNextAction = <>
    {signingNotice}
      {commandCenter?.nextAction && !["all-clear", "match-upcoming", "match-today"].includes(commandCenter.nextAction.type) && (
        <section className="clubs-hub-next-action" aria-live="polite" data-next-action={commandCenter.nextAction.type}>
          <div className="clubs-hub-next-action-copy">
            <h3>{commandCenter.nextAction.title}</h3>
            <p>{commandCenter.nextAction.description}</p>
          </div>
          <button type="button" className="clubs-secondary-button" onClick={() => openCommandAction(commandCenter.nextAction)}>
            {commandCenter.nextAction.actionLabel || "Open next step"}
          </button>
        </section>
      )}
  </>;

  const clubFormation = <>
      {currentPlayerId && (!currentClub || openApplications.length > 0) && (
        <section id="clubs-formation-pipeline" className="clubs-section clubs-hub-pipeline">
          <div className="clubs-section-heading">
            <div>
              <p className="clubs-eyebrow">FORMATION PIPELINE</p>
              <h2>Your formation progress</h2>
            </div>
            <div className="clubs-hub-pipeline-actions">
              {openApplications.length > 0 && <span>{openApplications.length} active</span>}
              {!currentClub && !activeFormationApplication && <button type="button" className="clubs-primary-button" onClick={() => {
                setShowFormationForm(true);
                window.setTimeout(() => document.getElementById("clubs-formation-form")?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
              }}>＋ Form a Club</button>}
            </div>
          </div>

          {openApplications.length === 0 ? (
            <div className="clubs-empty">
              <strong>No active formation applications.</strong>
              <span>Use Form a Club to invite a squad, or wait for an incoming invitation. Your next action appears here.</span>
            </div>
          ) : (
            <div className="clubs-application-list">
              {openApplications.map(application => {
                const membership = application.memberApprovals?.find(
                  item => String(item.playerId) === currentPlayerId,
                );
                const canRespond =
                  application.status === "pendingMutualAgreement" &&
                  membership?.status === "pending" &&
                  String(application.founderPlayerId) !== currentPlayerId;
                const canName =
                  application.status === "pendingName" &&
                  application.memberApprovals?.every(item => item.status === "accepted");
                const isElectedCaptain = application.electedCaptainIds?.some(
                  id => String(id) === currentPlayerId,
                );
                const hasApprovedDetails = application.detailsApprovedBy?.some(
                  id => String(id) === currentPlayerId,
                );
                const detailsAreComplete = Boolean(String(application.details || "").trim()) &&
                  (application.electedCaptainIds || []).length > 0 &&
                  application.electedCaptainIds.every(id =>
                    application.detailsApprovedBy?.some(approved => String(approved) === String(id)),
                  );
                const canApproveDetails =
                  application.status === "pendingCaptainDetailsApproval" &&
                  isElectedCaptain &&
                  !hasApprovedDetails;
                const waitingForCaptainDetails =
                  application.status === "pendingCaptainDetailsApproval" &&
                  !isElectedCaptain;
                const waitingForCoCaptain =
                  application.status === "pendingCaptainDetailsApproval" &&
                  isElectedCaptain &&
                  hasApprovedDetails;
                const legacyDetailsStage =
                  application.status === "pendingAdminApproval" &&
                  !detailsAreComplete &&
                  isElectedCaptain &&
                  !hasApprovedDetails;
                const nextStep = formationNextStep(application, currentPlayerId);

                return (
                  <article className="clubs-application" key={application._id}>
                    <div className="clubs-formation-application-body">
                      <p className="clubs-eyebrow">{statusLabel(application.status)}</p>
                      <h3>{application.proposedName || "Unnamed club"}</h3>
                      <span>{application.memberIds?.length || 0}/6 members</span>
                      <div className="clubs-formation-stepper" aria-label={"Formation progress: step " + formationProgress(application.status) + " of " + formationSteps.length}>
                        {formationSteps.map(([stepStatus, label], index) => {
                          const step = index + 1;
                          const progress = formationProgress(application.status);
                          const state = application.status === "approved"
                            ? "done"
                            : step < progress ? "done" : step === progress ? "current" : "todo";
                          return <span key={stepStatus + label} data-state={state}><b>{state === "done" ? "✓" : step}</b>{label}</span>;
                        })}
                      </div>
                      <small className="clubs-formation-step-caption">STEP {Math.min(formationProgress(application.status), formationSteps.length)} / {formationSteps.length} · {statusLabel(application.status)}</small>
                      {nextStep && (
                        <div className="clubs-formation-next-step" data-stage={application.status}>
                          <span>WHAT HAPPENS NEXT</span>
                          <strong>{nextStep.title}</strong>
                          <p>{nextStep.description}</p>
                        </div>
                      )}
                      {application.rejectionReason && (
                        <div><small className="clubs-rejection">{application.rejectionReason}</small>

                        </div>
                      )}
                    </div>

                    {canRespond && (
                      <div className="clubs-application-actions">
                        <button
                          type="button"
                          className="clubs-primary-button"
                          disabled={respondingId === application._id}
                          onClick={() => respondToFormation(application._id, true)}
                        >
                          Accept
                        </button>
                        <button
                          type="button"
                          className="clubs-secondary-button"
                          disabled={respondingId === application._id}
                          onClick={() => respondToFormation(application._id, false)}
                        >
                          Decline
                        </button>
                      </div>
                    )}

                    {canName && (
                      <div className="clubs-name-proposal">
                        <input value={clubNameDrafts[application._id] || ""} onChange={event => setClubNameDrafts(current => ({ ...current, [application._id]: event.target.value }))} placeholder="Propose the permanent club name" maxLength={80} />
                        <button type="button" className="clubs-primary-button" disabled={nameSavingId === application._id} onClick={() => proposeName(application._id)}>
                          {nameSavingId === application._id ? "Saving…" : "Propose Name"}
                        </button>
                      </div>
                    )}
                    {application.status === "pendingCaptainVoteSetup" && (
                      <button type="button" className="clubs-primary-button" disabled={busyId === application._id} onClick={() => startCaptainVote(application._id)}>Start Captain Vote</button>
                    )}
                    {application.status === "captainVote" && (
                      <div className="clubs-captain-vote">
                        <div className="clubs-captain-vote-head">
                          <div><p className="clubs-eyebrow">CAPTAIN ELECTION</p><strong>{application.captainVotes?.length || 0}/{application.memberIds?.length || 0} votes cast</strong></div>
                          <span>{application.captainVotes?.some(v => String(v.voterPlayerId) === currentPlayerId) ? "Your vote is recorded" : "Your vote is needed"}</span>
                        </div>
                        <div className="clubs-vote-candidates">
                          {(application.captainCandidates || []).map(candidate => {
                            const member = (application.members || []).find(item => String(item?._id) === String(candidate));
                            const votes = (application.captainVotes || []).filter(v => String(v.candidatePlayerId) === String(candidate)).length;
                            return (
                              <button key={candidate} type="button" className="clubs-vote-candidate" disabled={busyId === application._id || application.captainVotes?.some(v => String(v.voterPlayerId) === currentPlayerId)} onClick={() => captainVote(application._id, candidate)}>
                                <span className="clubs-roster-avatar">{member?.profileImage ? <img src={member.profileImage} alt="" /> : playerInitials(member?.name)}</span>
                                <span><strong>{member?.name || "Captain candidate"}</strong><small>OVR {member?.ovr ?? "—"} · {votes} vote{votes === 1 ? "" : "s"}</small></span>
                                <b>{application.captainVotes?.some(v => String(v.candidatePlayerId) === String(candidate)) ? "VOTED" : "VOTE"}</b>
                              </button>
                            );
                          })}
                        </div>
                        <small className="clubs-captain-vote-note">Candidates are the two highest-OVR players in this formation. Every member must vote; a tie creates co-captains.</small>
                      </div>
                    )}
                    {canApproveDetails && (
                      <div className="clubs-name-proposal">
                        <label className="clubs-field-label" htmlFor={"club-details-" + application._id}>Club details / identity</label>
                        <textarea
                          id={"club-details-" + application._id}
                          value={detailDrafts[application._id] ?? application.details ?? ""}
                          onChange={event => setDetailDrafts(current => ({ ...current, [application._id]: event.target.value }))}
                          placeholder="Describe your Club identity, values, or squad focus"
                          maxLength={500}
                          rows={3}
                        />
                        <small>All elected captain(s) must approve the same non-empty details before admin review.</small>
                        <button type="button" className="clubs-primary-button" disabled={busyId === application._id} onClick={() => submitDetails(application._id, application.details)}>
                          {busyId === application._id ? "Saving…" : "Approve Details"}
                        </button>
                      </div>
                    )}
                    {waitingForCoCaptain && (
                      <p className="clubs-formation-status-note">Your details approval is recorded. Waiting for the other elected captain to approve the same details.</p>
                    )}
                    {waitingForCaptainDetails && (
                      <p className="clubs-formation-status-note">Waiting for the elected captain(s) to confirm the Club details.</p>
                    )}
                    {legacyDetailsStage && (
                      <div className="clubs-name-proposal">
                        <label className="clubs-field-label" htmlFor={"club-details-" + application._id}>Club details / identity</label>
                        <textarea
                          id={"club-details-" + application._id}
                          value={detailDrafts[application._id] ?? application.details ?? ""}
                          onChange={event => setDetailDrafts(current => ({ ...current, [application._id]: event.target.value }))}
                          placeholder="Describe your Club identity, values, or squad focus"
                          maxLength={500}
                          rows={3}
                        />
                        <small>All elected captain(s) must approve the same non-empty details before admin review.</small>
                        <button type="button" className="clubs-primary-button" disabled={busyId === application._id} onClick={() => submitDetails(application._id, application.details)}>Approve Details</button>
                      </div>
                    )}
                    {application.status === "pendingAdminApproval" && detailsAreComplete && (
                      <p className="clubs-formation-status-note">All elected captain(s) approved the details. Waiting for administrator approval.</p>
                    )}
                  </article>
                );
              })}
            </div>
          )}
          {rejectedFormation && (
            <section className="clubs-formation-decision">
              <h3>Previous formation decision</h3>
              <p>{formationNextStep(rejectedFormation, currentPlayerId).description}</p>
              {!activeFormationApplication && rejectedFormation.status === "rejected" && String(rejectedFormation.founderPlayerId) === currentPlayerId &&
                            <button type="button" className="clubs-primary-button" disabled={Boolean(busyId)} onClick={async () => {
                              setBusyId(rejectedFormation._id);
                              try {
                                await api("/clubs/formation/" + rejectedFormation._id + "/resubmit", { method: "POST" });
                                await refreshApplications();
                                await refreshCommandCenter();
                                announce("Formation restarted. Everyone must agree again.");
                              } catch (e) { setError(e.message); } finally { setBusyId(null); }
                            }}>Restart formation</button>}
            </section>
          )}
        </section>
      )}
  </>;

  const clubFormationForm = <>
      {currentPlayerId && !currentClub && !activeFormationApplication && showFormationForm && <section id="clubs-formation-form" className="clubs-section clubs-hub-form-section">
        <div className="clubs-section-heading clubs-hub-form-heading">
          <div><p className="clubs-eyebrow">CREATE A SQUAD</p><h2>Form a 4–6 player Club</h2><p>Choose the players you want to invite. Their acceptance and later approval steps are tracked above.</p></div>
          <button type="button" className="clubs-secondary-button" onClick={() => setShowFormationForm(false)}>Close form</button>
        </div>
          <form className="clubs-create-form" onSubmit={startFormation}>
            <div className="clubs-invite-grid">
              {selectedPlayers.map((_, index) => (
                <label key={index}>
                  <span>PLAYER {index + 2}{index >= 3 ? " · OPTIONAL" : ""}</span>
                  <select
                    value={selectedPlayers[index]}
                    onChange={event => updatePlayerSelection(index, event.target.value)}
                  >
                    <option value="">{index >= 3 ? "Skip this slot" : "Choose a player"}</option>
                    {availablePlayers.map(player => (
                      <option
                        key={player._id}
                        value={player._id}
                        disabled={selectedPlayers.some(
                          (id, selectedIndex) =>
                            selectedIndex !== index && id === player._id,
                        )}
                      >
                        {player.name}{player.position ? " · " + player.position : ""}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>

            <div className="clubs-create-actions clubs-create-actions--single">
              <div className="clubs-create-note">
                <strong>Four is the minimum. Six is the maximum.</strong>
                <span>Invite three required players and up to two more. Everyone in the final squad must accept.</span>
              </div>
              <button type="submit" className="clubs-primary-button" disabled={formationLoading}>
                {formationLoading ? "Sending invites…" : "Start Club Formation"}
              </button>
            </div>
          </form>
      </section>}
  </>;

  const clubJoinRequests = <>
      {authUser && joinRequests.some(request => request.clubId) && (
        <section id="clubs-join-requests" className="clubs-section">
          <div className="clubs-section-heading">
            <div><p className="clubs-eyebrow">CLUB REQUESTS</p><h2>Join requests</h2></div>
            <span>{joinRequests.length}</span>
          </div>
          <div className="clubs-application-list">
            {joinRequests.map(request => {
              const requester = players.find(player => String(player._id) === String(request.playerId));
              const club = clubs.find(item => String(item._id) === String(request.clubId));
              const isCaptain = club?.captainIds?.some(id => String(id) === currentPlayerId);
              const approved = request.captainApprovalIds?.map(String).includes(currentPlayerId);
              return (
                <article className="clubs-application" key={request._id}>
                  <div>
                    <p className="clubs-eyebrow">{isCaptain ? "CAPTAIN ACTION" : "YOUR REQUEST"}</p>
                    <h3>{requester?.name || "Player"} · {club?.name || "Club"}</h3>
                    <span>{isCaptain && request.status === "pending" ? approved ? "Waiting for the other captain." : club.captainIds.some(id => String(id) !== currentPlayerId && !request.captainApprovalIds?.includes(String(id))) ? "Both captains must approve before this player joins." : "Approval adds this player immediately." : request.status}</span>
                  </div>
                  {isCaptain && !approved && request.status === "pending" && (
                    <div className="clubs-application-actions">
                      <input
                        value={joinDecisionReason[request._id] || ""}
                        onChange={event => setJoinDecisionReason(current => ({ ...current, [request._id]: event.target.value }))}
                        placeholder="Optional rejection reason"
                        maxLength={500}
                      />
                      <button type="button" className="clubs-primary-button" disabled={busyId === "join-" + request._id} onClick={() => respondToJoinRequest(request._id, true)}>Approve</button>
                      <button type="button" className="clubs-secondary-button" disabled={busyId === "join-" + request._id} onClick={() => respondToJoinRequest(request._id, false)}>Reject</button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      )}
  </>;


  const clubGuide = <section className="clubs-hub-guide" aria-label="How Ultimate Clubs works">
    <div><span>01</span><strong>Build your squad</strong><small>Choose 4–6 linked player profiles.</small></div>
    <div><span>02</span><strong>Agree as a team</strong><small>Every member accepts, then the squad elects captain(s).</small></div>
    <div><span>03</span><strong>Confirm and approve</strong><small>Captain(s) approve Club details before an administrator creates the official Club.</small></div>
    <p>A newly approved Club starts with <strong>3,000 shared Club credits</strong>. Those funds belong to the Club and are separate from your personal Player Wallet.</p>
  </section>;

  const renderPane = pane => <>
      {pane === "overview" ? (
        <>
      <section className="clubs-hub-spotlight" aria-label="Club and fixtures">
        <div className="clubs-hub-spotlight-copy">
          <p className="clubs-eyebrow">{!touchline && currentClub ? "Your Club" : "Ultimate Clubs"}</p>
          <h2>{(!touchline && currentClub?.name) || "Club football"}</h2>
          <p>{!touchline && currentClub ? `${currentClub.memberIds.length} players · ${myCaptainClubs.length ? "Captain" : "Squad member"}` :
            "Explore squads and follow the next round of fixtures."}</p>
          <button className="clubs-primary-button" type="button" onClick={() => !touchline && currentClub ? navigatePrimaryTab("myClub") :
            document.getElementById("clubs-official-directory")?.scrollIntoView({ block: "start" })}>
            {!touchline && currentClub ? "Open My Club" : "Browse Clubs"}
          </button>
        </div>
        <article className="clubs-hub-fixture-preview">
          <p className="clubs-fixture-meta"><span>Next fixture</span>{featuredFixture && <time>{fixtureDateLabel(featuredFixture)}</time>}</p>
          {featuredFixture ? <FixtureTeams fixture={featuredFixture} clubs={clubMap} /> :
            <strong>{loading ? "Loading fixtures…" : "No upcoming fixtures"}</strong>}
          <button className="clubs-secondary-button" type="button"
            onClick={() => !touchline ? navigatePrimaryTab("matches") : featuredFixture ? onOpenFixture(featuredFixture._id) : onPublicFixtures()}>
            {!touchline ? "View fixtures" : featuredFixture ? "View fixture" : "Browse fixtures"}
          </button>
        </article>
      </section>
      {!touchline && <>{clubNextAction}{clubFormation}</>}
      <section className="clubs-hub-stat-grid" aria-label="Club overview">
        <article className="clubs-hub-stat"><span>OFFICIAL CLUBS</span><strong>{loading ? "—" : clubs.length}</strong><small>Browse available Clubs</small></article>
        <article className="clubs-hub-stat"><span>UPCOMING MATCHES</span><strong>{upcomingFixtures.length}</strong><small>Confirmed fixtures</small></article>
      </section>

      <section className="clubs-hub-discovery-grid" aria-label="Club discovery and help">
        <article className="clubs-hub-discovery-card">
          <div className="clubs-hub-discovery-icon" aria-hidden="true">⌕</div>
          <div className="clubs-hub-discovery-copy"><p className="clubs-eyebrow">DISCOVER</p><h3>Find your Club</h3><p>Browse official Clubs, learn about their squads and explore available opportunities.</p></div>
          <button type="button" className="clubs-secondary-button" onClick={() => window.setTimeout(() => document.getElementById("clubs-official-directory")?.scrollIntoView({ behavior: "smooth", block: "start" }), 40)}>Browse directory →</button>
        </article>
        {!currentClub && <article className="clubs-hub-discovery-card">
          <div className="clubs-hub-discovery-icon" aria-hidden="true">?</div>
          <div className="clubs-hub-discovery-copy"><p className="clubs-eyebrow">NEW TO ULTIMATE CLUBS?</p><h3>Know how it works</h3><p>Formation, member acceptance, captain elections, shared credits and contracts—all in one quick guide.</p></div>
          <button type="button" className="clubs-secondary-button" aria-expanded={showClubGuide} onClick={() => setShowClubGuide(open => !open)}>{showClubGuide ? "Hide guide ↑" : "How it works →"}</button>
        </article>}
      </section>
      {!currentClub && showClubGuide && clubGuide}

      {!touchline && clubFormationForm}
      <section id="clubs-official-directory" className="clubs-section clubs-hub-directory">
        <div className="clubs-section-heading"><div><p className="clubs-eyebrow">OFFICIAL CLUB DIRECTORY</p><h2>Find your next squad</h2><p>Browse approved Clubs and request to join an open squad.</p></div><span>{loading ? "Loading…" : clubs.length + " Clubs"}</span></div>
        {grouped && !mobile && clubs.length > 0 && <label className="bl-club-search">Find club
          <input type="search" value={directoryQuery} onChange={event => setDirectoryQuery(event.target.value)} />
        </label>}
        {!loading && clubs.length > 0 && !directoryClubs.length && <p role="status">No matching clubs.</p>}
        {loading ? <div className="clubs-empty">Loading the official Club directory…</div> : clubs.length === 0 ? (
          touchline ? <div className="clubs-empty clubs-hub-empty-directory"><strong>No official Clubs yet.</strong><span>Approved 4–6 player squads will appear here.</span>{currentPlayerId && <button type="button" className="clubs-secondary-button" onClick={() => navigatePrimaryTab("myClub")}>Open My Club</button>}</div> :
          <div className="clubs-empty clubs-hub-empty-directory"><strong>No official Clubs yet.</strong><span>Approved 4–6 player squads will appear here. You can form one while the directory grows.</span>{authUser && <button type="button" className="clubs-secondary-button" onClick={() => { setShowFormationForm(true); window.setTimeout(() => document.getElementById("clubs-formation-form")?.scrollIntoView({ behavior: "smooth", block: "start" }), 80); }}>Form the first Club →</button>}</div>
        ) : (
          <div className="clubs-grid clubs-hub-club-grid">{directoryClubs.map(club => {
            const isMember = club.memberIds?.some(id => String(id) === currentPlayerId);
            const full = (club.memberIds?.length || 0) >= 6;
            const requested = joinRequests.some(request => String(request.clubId) === String(club._id) && String(request.playerId) === currentPlayerId && request.status === "pending");
            const opened = String(club._id) === activeClubId;
            const detail = opened && <section className="mc-club-detail">
              {isMember && <button type="button" className="secondary-button" onClick={() => setContractsOpen(true)}>Contracts</button>}
              <h4>Squad</h4>
              <ul>{(club.memberIds || []).map(id => <li key={id}><button className="text-button" type="button" onClick={() => onPublicPlayer(id)}>
                {players.find(player => String(player._id) === String(id))?.name || "Player profile"}
              </button>{club.captainIds?.some(captain => String(captain) === String(id)) && <span> · Captain</span>}</li>)}</ul>
              <button type="button" className="secondary-button" onClick={() => onPublicFixtures(club._id)}>Club fixtures</button>
              <button type="button" className="secondary-button" onClick={() => onPublicResults(club._id)}>Club results</button>
            </section>;
            return <article className="club-card clubs-hub-club-card" key={club._id}>
              <ClubCrest club={club} name={club.name} />
              <div className="clubs-hub-club-card-main"><p className="clubs-eyebrow">OFFICIAL CLUB</p><h3>{club.name}</h3><p>{club.description || `A ${brand.name} club with a permanent squad, match history and shared budget.`}</p><span>{club.memberIds?.length || 0}/6 players · {full ? "Squad full" : "Open roster"}</span></div>
              <div className="clubs-hub-club-card-action">{onClub && <button type="button" className="clubs-secondary-button"
                onClick={() => onClub(opened ? null : club._id)} aria-expanded={grouped ? undefined : opened}
                aria-haspopup={grouped ? "dialog" : undefined}>Club details</button>}{isMember ? <span className="clubs-hub-membership-state">Your Club</span> :
                !full && currentPlayerId && !currentClub && (requested ? <span className="clubs-hub-membership-state">Request pending</span> :
                  <button type="button" className="clubs-primary-button" disabled={busyId === club._id} onClick={() => sendJoinRequest(club._id)}>{busyId === club._id ? "Sending…" : "Request to Join"}</button>)}</div>
              {opened && !contractsOpen && (grouped ? <Modal title={club.name} onClose={onCloseClub} showBrand={false} bottomSheet={mobile} className="bl-club-detail-dialog">
                {detail}
              </Modal> : detail)}
            </article>;
          })}</div>
        )}
      </section>

      {!touchline && clubJoinRequests}
        </>
      ) : pane === "matches" ? (
        <ClubFixtures clubs={clubMap} fixtures={clubMatches} currentClub={currentClub} onRecordFixture={onRecordFixture}
          captainClubs={myCaptainClubs} playerId={currentPlayerId} players={players} requests={captainRequests}
          notice={fixtureNotice} busyId={busyId} loading={loading} submitting={matchSubmitting}
          onRequest={requestClubMatch} onRespond={respondToClubMatch} onCancel={cancelClubMatch}
          mobile={mobile} view={bookingView} onViewChange={touchline ? onBookingViewChange : undefined}
          onOpenFixture={touchline ? onOpenFixture : undefined} onOpenMatch={touchline ? onOpenMatch : undefined}
          onPrediction={currentPlayerId ? id => { setLocalPredictionFixture(id); navigatePrimaryTab("betting"); } : undefined}
          onBetting={currentPlayerId ? () => { setLocalPredictionFixture(""); navigatePrimaryTab("betting"); } : undefined} />
      ) : pane === "betting" && currentPlayerId ? (
        <ClubBetting key={`${currentPlayerId}:${requestedSection === "betHistory" ? "history" : "current"}:${predictionFixture}`}
          initialView={requestedSection === "betHistory" ? "settled" : "available"} clubs={clubMap} fixtures={clubMatches} initialFixtureId={predictionFixture}
          limits={meta?.betting} revision={clubsRevision} onWallet={() => navigatePrimaryTab("playerDesk")} />
      ) : pane === "playerDesk" && currentPlayerId ? (
        <ClubsPlayerDesk key={currentPlayerId} player={players.find(player => String(player._id) === currentPlayerId)}
          playerId={currentPlayerId} club={currentClub} revision={clubsRevision} onBetting={() => navigatePrimaryTab("betting")} />
      ) : pane === "players" ? (
        <>
        <section className="clubs-section clubs-players-section">
          <div className="clubs-section-heading">
            <div><h2>Player discovery</h2><p>Browse player cards and Club availability.</p></div>
            <label className="clubs-scout-search"><span>Find a player</span>
              <input type="search" value={playerSearch} onChange={event => setPlayerSearch(event.target.value)} placeholder="Search by name" />
            </label>
          </div>
            <div className="clubs-scout-grid">
              {discoveryPlayers.map(player => {
                const current = String(player._id) === currentPlayerId;
                const canOffer = Boolean(currentClub && myCaptainClubs.length && player.available && !current);
                return (
                  <article className="clubs-scout-card" key={player._id}>
                    <div className="clubs-scout-top">
                      <button
                        type="button"
                        className="clubs-scout-profile"
                        onClick={() => setSelectedAnalyticsPlayerId(String(player._id))}
                        aria-haspopup="dialog"
                        aria-label={"Open player OVR card for " + (player.name || "Player")}
                      >
                        <span className="clubs-scout-avatar">{player.profileImage ? <img src={player.profileImage} alt="" /> : playerInitials(player.name)}</span>
                        <span className="clubs-scout-identity"><p className="clubs-eyebrow">{player.position || "PLAYER"}</p><strong>{player.name}</strong><span>{player.jerseyNumber ? "#" + player.jerseyNumber : "GG PLAYER"}</span><small>View player card ↗</small></span>
                      </button>
                      <strong>{player.currentOvr ?? player.ovrSnapshot?.currentOvr ?? "—"}<small>OVR</small></strong>
                    </div>
                    <div className="clubs-scout-metrics">
                      <span><b>{player.matchesPlayed ?? 0}</b><small>MATCHES</small></span>
                      <span><b>{player.goals ?? 0}</b><small>GOALS</small></span>
                      <span><b>{player.assists ?? 0}</b><small>ASSISTS</small></span>
                      <span><b>{player.formAverage ?? "—"}</b><small>FORM</small></span>
                    </div>
                    <div className="clubs-scout-footer">
                      {typeof player.available === "boolean" && <span data-availability={player.available ? "available" : "contracted"}>{player.available ? "Available for approach" : "Under Club contract"}</span>}
                      {canOffer && <button type="button" className="clubs-secondary-button" onClick={() => {
                        setOfferPlayer(String(player._id));
                        navigatePrimaryTab("market");
                        window.setTimeout(() => document.getElementById("clubs-auction-desk")?.scrollIntoView({ behavior: "smooth", block: "center" }), 120);
                      }}>Make Offer</button>}
                      {current && <span>That’s you</span>}
                    </div>
                  </article>
                );
              })}
            </div>
          {discoveryPlayers.length === 0 && <div className="clubs-empty">No players found.</div>}
        </section>
        </>
      ) : pane === "market" && currentPlayerId ? (
        <>
        {myCaptainClubs.length > 0 && (
        <section id="clubs-auction-desk" className="clubs-section clubs-market-offer-panel">
          <div className="clubs-section-heading"><div><p className="clubs-eyebrow">SIGNING MARKET</p><h2>Send a signing offer</h2></div></div>
          <form className="clubs-create-form" onSubmit={makeOffer}>
            <div className="clubs-invite-grid">
              <label><span>YOUR CLUB</span><select value={offerClub} onChange={e => { setOfferClub(e.target.value); if (restriction(e.target.value, offerPlayer)) setOfferPlayer(""); }}><option value="">Choose club</option>{clubs.filter(c => c.memberIds?.some(id => String(id) === currentPlayerId) && c.captainIds?.some(id => String(id) === currentPlayerId)).map(c => <option key={c._id} value={c._id}>{c.name}</option>)}</select></label>
              <label><span>PLAYER</span><select value={offerPlayer} onChange={e => setOfferPlayer(e.target.value)}><option value="">Choose player</option>{players.filter(p => auctionState?.available?.includes(String(p._id))).map(p => {
                const blocked = restriction(offerClub, String(p._id));
                return <option key={p._id} value={p._id} disabled={Boolean(blocked)}>{p.name}{blocked && " · Return " + new Date(blocked.returnAt).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}</option>;
              })}</select></label>
              <label><span>OFFER</span><input type="number" min="25" step="5" value={offerAmount} onChange={e => setOfferAmount(e.target.value)} placeholder="Min 25 · +5" /></label>
            </div>
            <button className="clubs-primary-button" type="submit" disabled={busyId === "offer"}>{busyId === "offer" ? "Sending…" : "Send Signing Offer"}</button>
          </form>
        </section>
        )}

        <section className="clubs-section">
          <div className="clubs-section-heading"><div><p className="clubs-eyebrow">AUCTION DESK</p><h2>Your signing activity</h2></div><span>{auctionLoading ? "Loading…" : ""}</span></div>
          {!authUser ? <div className="clubs-empty">Sign in to view your signing activity.</div> : auctionLoading ? <div className="clubs-empty">Loading auction activity…</div> : (
            <>
              <section className="clubs-subsection">
                <div className="clubs-section-heading"><div><p className="clubs-eyebrow">YOUR OFFERS</p><h3>Offers made to you</h3></div><span>{auctionState?.ownOffers?.length || 0}</span></div>
                {(auctionState?.ownOffers || []).length === 0 ? <div className="clubs-empty">No active signing offers for you.</div> : (
                  <div className="clubs-application-list">
                    {auctionState.ownOffers.map(offer => (
                      <article className="clubs-application" key={offer._id}>
                        <div><p className="clubs-eyebrow">{offer.status}</p><h3>{offer.amount} credits</h3><span>{clubName(offer.clubId)} · {offer.status === "active" ? "Choosing this club declines other offers and requests captain approval." : offer.status === "approved" ? "Signing complete" : "Waiting for captain approval"}{offer.status !== "approved" && offer.expiresAt && " · Expires " + new Date(offer.expiresAt).toLocaleString()}</span></div>
                        {offer.status === "active" && <button type="button" className="clubs-primary-button" disabled={busyId === "auction-" + offer._id} onClick={() => chooseAuctionOffer(offer._id)}>Choose this club</button>}
                        {offer.status === "active" && <button type="button" disabled={Boolean(busyId)} onClick={() => chooseAuctionOffer(offer._id, true)}>Decline</button>}
                      </article>
                    ))}
                  </div>
                )}
              </section>
              {myCaptainClubs.length > 0 && <section className="clubs-subsection">
                <div className="clubs-section-heading"><div><p className="clubs-eyebrow">CAPTAIN APPROVALS</p><h3>Players who chose your club</h3></div><span>{auctionState?.incomingOffers?.length || 0}</span></div>
                {(auctionState?.incomingOffers || []).length === 0 ? <div className="clubs-empty">No player-selected offers are waiting for captain approval.</div> : (
                  <div className="clubs-application-list">
                    {auctionState.incomingOffers.map(offer => {
                      const player = auctionState.offeredPlayers?.find(item => String(item._id) === String(offer.playerId));
                      const club = auctionState.captainClubs?.find(item => String(item._id) === String(offer.clubId));
                      const approved = (offer.captainApprovalIds || []).some(id => String(id) === currentPlayerId);
                      return <article className="clubs-application" key={offer._id}>
                        <div><p className="clubs-eyebrow">{player?.position || "PLAYER"}</p><h3>{player?.name || "Player"} · {offer.amount} credits</h3><span>{club?.name || clubName(offer.clubId)} · {approved ? "Waiting for the other captain" : club?.captainIds?.some(id => String(id) !== currentPlayerId && !offer.captainApprovalIds?.includes(String(id))) ? "Another captain must also approve" : "Approval adds the player immediately"}{offer.expiresAt && " · Expires " + new Date(offer.expiresAt).toLocaleString()}</span></div>
                        {!approved && <button type="button" className="clubs-primary-button" disabled={busyId === "auction-" + offer._id} onClick={() => approveAuctionOffer(offer._id)}>Approve signing</button>}
                      </article>;
                    })}
                  </div>
                )}
              </section>}
            </>
          )}
        </section>
        </>
      ) : adminOnlyView && adminTrackingSections.includes(pane) ? (
        <section className="clubs-section clubs-admin-dashboard">
          <div className="clubs-admin-hero">
            <div className="clubs-admin-hero-copy">
              <h2>{pane === "adminDashboard" ? "Operations dashboard" : pane === "adminQueue" ? "Action queue" : "Activity & audit"}</h2>
              <p>{pane === "adminDashboard" ? "Review Club approvals, fixtures, and wallet activity." :
                pane === "adminQueue" ? "Find Club records that need attention and open the related workflow." :
                  "Track recorded decisions, Club changes, and wallet events."}</p>
            </div>
            <div className="clubs-dashboard-refresh">
              <span role="status">{operationsLoading ? "Refreshing…" : operationsSummary?.generatedAt ? (
                <>Updated <time dateTime={operationsSummary.generatedAt}>{operationsTime.format(new Date(operationsSummary.generatedAt))}</time></>
              ) : "Waiting for records"}</span>
              <button type="button" className="clubs-secondary-button" disabled={operationsLoading} onClick={() => {
                invalidateResources(["/clubs/admin"]);
                setAdminRefresh(version => version + 1);
                void refreshOperationsCenter();
              }}>Refresh data</button>
            </div>
          </div>
          {operationsError && <div className="clubs-error" role="alert">{operationsError}</div>}
          {pane === "adminDashboard" && adminOverview?.attention?.some(row => ["renewal","leadership"].includes(row.type)) &&
            <section className="ops-inbox"><h3>Squads needing attention</h3>
              {adminOverview.attention.filter(row => ["renewal","leadership"].includes(row.type)).map(row =>
                <button key={row.type + row.entityId} onClick={() => openAdminClub(row.entityId)}><span>{row.title}<br/><small>{row.detail}</small></span><b>{row.subtitle}</b></button>)}
            </section>}
          {pane === "adminDashboard" && <section className="clubs-operations-metric-grid" aria-label="Clubs operational metrics">
            {dashboardMetrics.map(({ label, count, type, status, alert }) => {
              const value = operationsSummary?.counts?.[count];
              return (
                <button type="button" className="clubs-operations-metric" data-alert={Number(value) > 0 ? alert : undefined} key={count}
                  onClick={() => {
                  setOperationsSearchDraft("");
                  setOperationsFilters({ ...defaultOperationsFilters, type, status: status || "" });
                  openAdminSection("adminQueue");
                }}>
                  <span>{label}</span>
                  <strong>{value == null ? "—" : Number(value).toLocaleString("en-IN")}</strong>
                  <small>View queue →</small>
                </button>
              );
            })}
          </section>}
          {pane === "adminDashboard" && <section className="clubs-admin-task-grid" aria-label="Club admin shortcuts">
            {[
              ["adminApplications", "Review applications", "Approve or decline Club formations."],
              ["adminClubs", "Browse Clubs", "Look up squads, captains, and wallets."],
              ["adminMatches", "Track matches", "Find fixtures, results, and Matchday links."],
              ["adminQueue", "Open action queue", "Review tracked work and issues."],
            ].map(([key, label, description]) => (
              <button type="button" key={key} onClick={() => {
                if (key === "adminQueue") { setOperationsFilters(defaultOperationsFilters); setOperationsSearchDraft(""); }
                navigatePrimaryTab(key);
              }}><strong>{label}</strong><span>{description}</span></button>
            ))}
          </section>}
          {pane !== "adminDashboard" && <section className="clubs-subsection clubs-operations-workspace" aria-labelledby="clubs-workload-heading" aria-busy={operationsLoading}>
            <div className="clubs-section-heading">
              <h3 id="clubs-workload-heading" tabIndex={-1}>{operationsView === "queue" ? "Operations queue" : "Activity and audit"}</h3>
              {operationsView === "queue" && operationsQueue.generatedAt &&
                <div className="clubs-operations-queue-count">{operationsQueue.sourceLimitsReached?.length ? "At least " : ""}{operationsQueue.pagination?.totalObserved ?? 0} records</div>}
            </div>
            {operationsView === "queue" ? (
              <>
                <div className="clubs-operations-filters clubs-queue-toolbar">
                  <form className="clubs-operations-search" onSubmit={event => { event.preventDefault(); setOperationsFilters(current => ({ ...current, search: operationsSearchDraft.trim(), page: 1 })); }}>
                    <label htmlFor="clubs-operations-search">Search records</label>
                    <div><input id="clubs-operations-search" value={operationsSearchDraft} maxLength={120} onChange={event => setOperationsSearchDraft(event.target.value)} placeholder="Club, match, player or record ID"/><button type="submit" className="clubs-secondary-button">Search</button></div>
                  </form>
                  <label>Issue type
                    <select value={operationsFilters.type} onChange={event => setOperationsFilters(current => ({ ...current, type: event.target.value, page: 1 }))}>
                      <option value="">All types</option>
                      <option value="formation">Formation</option>
                      <option value="contract">Contracts</option>
                      <option value="auction">Auctions</option>
                      <option value="sync">Match sync</option>
                      <option value="settlement">Settlement</option>
                      <option value="match">Fixtures</option>
                      <option value="wallet-discrepancy">Wallet discrepancy</option>
                      <option value="admin-error">Admin action errors</option>
                    </select>
                  </label>
                  <div className="clubs-filter-actions">
                    <button type="button" className="clubs-secondary-button" aria-expanded={showAdvancedFilters} aria-controls="clubs-extra-filters"
                      onClick={() => setShowAdvancedFilters(show => !show)}>{showAdvancedFilters ? "Fewer filters" : "More filters"}</button>
                    {Object.keys(defaultOperationsFilters).some(key => key !== "page" && operationsFilters[key] !== defaultOperationsFilters[key]) &&
                      <button type="button" className="clubs-secondary-button" onClick={() => {
                        setOperationsSearchDraft("");
                        setOperationsFilters(defaultOperationsFilters);
                      }}>Clear filters</button>}
                  </div>
                </div>
                <div className="clubs-operations-filters" id="clubs-extra-filters" hidden={!showAdvancedFilters}>
                  <label>Severity
                    <select value={operationsFilters.severity} onChange={event => setOperationsFilters(current => ({ ...current, severity: event.target.value, page: 1 }))}>
                      <option value="">All severities</option>
                      <option value="critical">Critical</option>
                      <option value="high">High priority</option>
                      <option value="warning">Warning</option>
                      <option value="info">Informational</option>
                    </select>
                  </label>
                  <label>Status
                    <select value={operationsFilters.status} onChange={event => setOperationsFilters(current => ({ ...current, status: event.target.value, page: 1 }))}>
                      <option value="">All statuses</option>
                      <option value="pending">Pending</option>
                      <option value="processing">Processing</option>
                      <option value="requested">Requested</option>
                      <option value="accepted">Accepted</option>
                      <option value="active">Active</option>
                      <option value="chosenByPlayer">Chosen by player</option>
                      <option value="pendingAdminApproval">Awaiting admin approval</option>
                      <option value="mismatch">Mismatch</option>
                      <option value="failed">Failed</option>
                    </select>
                  </label>
                  <label>Age
                    <select value={operationsFilters.age} onChange={event => setOperationsFilters(current => ({ ...current, age: event.target.value, page: 1 }))}>
                      <option value="">All ages</option>
                      <option value="under24h">Under 24 hours</option>
                      <option value="1to7d">1–7 days</option>
                      <option value="over7d">Over 7 days</option>
                    </select>
                  </label>
                  <label>Sort
                    <select value={operationsFilters.sort} onChange={event => setOperationsFilters(current => ({ ...current, sort: event.target.value, page: 1 }))}>
                      <option value="priority">Priority first</option>
                      <option value="due">Due soonest</option>
                      <option value="oldest">Oldest first</option>
                      <option value="newest">Recently updated</option>
                    </select>
                  </label>
                  <label>Club name or ID
                    <input value={operationsFilters.club} maxLength={120} onChange={event => setOperationsFilters(current => ({ ...current, club: event.target.value.trimStart(), page: 1 }))} placeholder="Optional Club filter"/>
                  </label>
                </div>
                {operationsQueue.sourceLimitsReached?.length > 0 && (
                  <p className="clubs-operations-provenance" role="status">
                    Scan limits reached for {operationsQueue.sourceLimitsReached.join(", ")}.
                  </p>
                )}
                {operationsLoading && !operationsQueue.items?.length ? <div className="clubs-empty">Loading operational records…</div> : operationsError && !operationsQueue.items?.length ? (
                  <div className="clubs-empty"><strong>Operations data unavailable</strong></div>
                ) : !operationsQueue.items?.length ? (
                  <div className="clubs-empty"><strong>No matching operational records.</strong></div>
                ) : (
                  <div className="clubs-operations-list">
                    {operationsQueue.items.map(item => (
                      <article className="clubs-operations-item" data-severity={item.severity} key={item.id}>
                        <div className="clubs-operations-item-summary">
                          <div className="clubs-operations-item-top">
                            <span className="clubs-operations-severity">{operationsLabel(item.severity)}</span>
                            <span className="clubs-operations-type">{operationsLabel(item.type)}</span>
                            <span className="clubs-operations-status">{operationsLabel(item.status)}</span>
                          </div>
                          <h4>{item.title}</h4>
                          {item.type === "contract" && item.dueAt
                            ? <p className="clubs-operations-subtitle">{adminRosterNames.get(String(item.metadata?.playerId)) || "Player contract"}</p>
                            : item.subtitle && <p className="clubs-operations-subtitle">{item.subtitle}</p>}
                          {item.dueAt && <p>Due <time dateTime={item.dueAt}>{operationsDate.format(new Date(item.dueAt))}</time></p>}
                        </div>
                        <div className="clubs-operations-actions">
                          <button type="button" className="clubs-secondary-button" aria-expanded={expandedOperationsItemId === item.id}
                            onClick={() => setExpandedOperationsItemId(current => current === item.id ? null : item.id)}>{expandedOperationsItemId === item.id ? "Hide details" : "Details"}</button>
                          {item.action === "review-formation" && <button type="button" className="clubs-primary-button"
                            onClick={() => openAdminRecord("adminApplications", item.entityId)}>Review application</button>}
                          {item.action === "retry-sync" && <button type="button" className="clubs-primary-button" disabled={operationsActionId === item.id} onClick={() => runOperationsAction(item)}>{operationsActionId === item.id ? "Retrying…" : "Retry canonical sync"}</button>}
                          {item.action === "settle-match" && <button type="button" className="clubs-primary-button" disabled={operationsActionId === item.id} onClick={() => runOperationsAction(item)}>{operationsActionId === item.id ? "Settling…" : "Review & settle"}</button>}
                        </div>
                        {expandedOperationsItemId === item.id && (
                          <div className="clubs-operations-item-detail" role="region" aria-label={"Details for " + item.title}>
                            <h5>Operational details</h5>
                            <p>{item.detail}</p>
                            <dl>
                              <div><dt>Record type</dt><dd>{item.entityType}</dd></div>
                              <div><dt>Record ID</dt><dd>{item.entityId}</dd></div>
                              <div><dt>Created</dt><dd>{item.createdAt ? operationsDate.format(new Date(item.createdAt)) : "Not recorded"}</dd></div>
                              <div><dt>Last updated</dt><dd>{item.updatedAt ? new Date(item.updatedAt).toLocaleString() : "Not recorded"}</dd></div>
                              {item.dueAt && <div><dt>Due / expiry</dt><dd>{new Date(item.dueAt).toLocaleString()}</dd></div>}
                              {item.metadata && Object.entries(item.metadata).filter(([key, value]) => value != null && !/email|secret|token|payload/i.test(key) && ["mainMatchId", "clubId", "playerId", "contractId", "amount", "attempts", "nextAttemptAt", "balance", "committedBalance", "expectedCommittedBalance", "pendingMembers"].includes(key)).map(([key, value]) => (
                                <div key={key}><dt>{key.replace(/([A-Z])/g, " $1")}</dt><dd>{String(value)}</dd></div>
                              ))}
                            </dl>
                            <p className="clubs-operations-detail-next"><strong>Next step:</strong> {item.nextAction || "Inspect the underlying record."}</p>
                            {item.target && item.target !== "adminDashboard" && item.action !== "review-formation" &&
                              <button type="button" className="clubs-secondary-button" onClick={() => item.target === "adminClubs" ? openAdminClub(item.entityId) : openAdminRecord(item.target, item.entityId)}>
                                {item.target === "adminMatches" ? "Open Matches" : "Open Clubs"}
                              </button>}
                          </div>
                        )}
                      </article>
                    ))}
                  </div>
                )}
                {(operationsQueue.pagination?.pagesObserved || 1) > 1 && (
                  <div className="clubs-operations-pagination">
                    <button type="button" className="clubs-secondary-button" disabled={operationsFilters.page <= 1 || operationsLoading} onClick={() => setOperationsFilters(current => ({ ...current, page: Math.max(1, current.page - 1) }))}>Previous</button>
                    <span>Page {operationsQueue.pagination.page} of {operationsQueue.pagination.pagesObserved} · {operationsQueue.pagination.totalObserved} observed items</span>
                    <button type="button" className="clubs-secondary-button" disabled={operationsFilters.page >= operationsQueue.pagination.pagesObserved || operationsLoading} onClick={() => setOperationsFilters(current => ({ ...current, page: current.page + 1 }))}>Next</button>
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="clubs-operations-filters">
                  <label>Event type
                    <select value={operationsActivityFilter.entityType} onChange={event => setOperationsActivityFilter(current => ({ ...current, entityType: event.target.value, page: 1 }))}>
                      <option value="">All event types</option>
                      <option value="formation">Formation</option>
                      <option value="club">Club</option>
                      <option value="clubMatch">Club Match</option>
                      <option value="auctionOffer">Auction offer</option>
                      <option value="wallet">Wallet</option>
                      <option value="syncJob">Sync job</option>
                    </select>
                  </label>
                  <label>Outcome
                    <select value={operationsActivityFilter.outcome} onChange={event => setOperationsActivityFilter(current => ({ ...current, outcome: event.target.value, page: 1 }))}>
                      <option value="">All outcomes</option>
                      <option value="success">Succeeded</option>
                      <option value="failed">Failed</option>
                      <option value="requested">Requested</option>
                    </select>
                  </label>
                </div>
                {operationsActivity.pagination?.reachedRetrievalCap && <p className="clubs-operations-provenance" role="status">The activity view reached its 150-record retrieval cap. Older records may exist beyond this bounded view.</p>}
                {!operationsActivity.items?.length ? <div className="clubs-empty"><strong>{operationsLoading ? "Loading activity…" : "No recorded activity matches."}</strong></div> : (
                  <div className="clubs-operations-activity">
                    {operationsActivity.items.map(event => (
                      <article className="clubs-operations-activity-item" key={event.source + ":" + event.id}>
                        <span className="clubs-operations-activity-marker" data-outcome={event.outcome}/>
                        <div>
                          <div className="clubs-operations-item-top"><span className="clubs-operations-type">{event.source === "admin-audit" ? "Administrator audit" : event.source === "club-wallet-ledger" ? "Wallet ledger" : "Club history"}</span><span className="clubs-operations-status">{event.outcome}</span></div>
                          <h4>{auditLabels[event.action] || operationsLabel(event.action)}</h4>
                          {event.reason && <p>{event.reason}</p>}
                          <small>{event.actor || "Unknown actor"} · {event.createdAt ? operationsDate.format(new Date(event.createdAt)) : "Time not recorded"}</small>
                          {event.metadata?.amount != null && <small>{Number(event.metadata.amount).toLocaleString("en-IN")} credits · Balance after {event.metadata.balanceAfter == null ? "not recorded" : Number(event.metadata.balanceAfter).toLocaleString("en-IN") + " credits"}</small>}
                          <details className="clubs-audit-details">
                            <summary>Record details</summary>
                            <small>{operationsLabel(event.entityType)} · {event.entityId}</small>
                            {event.previousStatus && event.nextStatus && <small>{operationsLabel(event.previousStatus)} → {operationsLabel(event.nextStatus)}</small>}
                            {event.requestId && <small>Request ID {event.requestId}</small>}
                          </details>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
                <div className="clubs-operations-pagination">
                  <button type="button" className="clubs-secondary-button" disabled={operationsActivityFilter.page <= 1 || operationsLoading} onClick={() => setOperationsActivityFilter(current => ({ ...current, page: Math.max(1, current.page - 1) }))}>Previous</button>
                  <span>Page {operationsActivityFilter.page}</span>
                  <button type="button" className="clubs-secondary-button" disabled={!operationsActivity.pagination?.hasMore || operationsLoading} onClick={() => setOperationsActivityFilter(current => ({ ...current, page: current.page + 1 }))}>Next</button>
                </div>
              </>
            )}
          </section>}
          {pane === "adminDashboard" && <aside className="clubs-dashboard-sidebar" aria-label="Clubs monitoring">
            <section className="clubs-subsection clubs-dashboard-activity-preview">
              <h3>Recent activity</h3>
              {operationsActivity.items.length ? (
                <ul>{operationsActivity.items.slice(0, 4).map(event => (
                  <li key={event.source + ":" + event.id}>
                    <span className="clubs-operations-activity-marker" data-outcome={event.outcome} />
                    <div><strong>{auditLabels[event.action] || operationsLabel(event.action)}</strong>
                      {event.createdAt && <time dateTime={event.createdAt}>{operationsDate.format(new Date(event.createdAt))}</time>}
                    </div>
                  </li>
                ))}</ul>
              ) : <p>{operationsLoading ? "Loading activity…" : "No recorded activity yet."}</p>}
              <button type="button" className="clubs-secondary-button" onClick={() => {
                setOperationsActivityFilter({ entityType: "", outcome: "", page: 1 });
                openAdminSection("adminActivity");
              }}>View audit log</button>
            </section>
            <details className="clubs-subsection clubs-dashboard-checks">
              <summary>More workload checks</summary>
              <dl>{additionalMetrics.map(({ label, count }) => (
                <div key={count}><dt>{label}</dt><dd>{operationsSummary?.counts?.[count] ?? "—"}</dd></div>
              ))}</dl>
              <p className="clubs-operations-provenance">These counts cover Clubs records. Provider and backup health are not yet instrumented in this subsystem.</p>
            </details>
          <section className="clubs-subsection clubs-admin-latest">
            <div className="clubs-section-heading">
              <h3>Recently changed Clubs</h3>
            </div>
            {(adminOverview?.recentClubs || []).length === 0 ? (
              <div className="clubs-empty"><strong>No Club changes yet.</strong><span>Approved, archived and recently created Clubs will appear here.</span></div>
            ) : (
              <div className="clubs-admin-latest-grid">
                {(adminOverview?.recentClubs || []).map(club => (
                  <button type="button" className="clubs-admin-club-card" key={String(club._id)} onClick={() => openAdminClub(club._id)}>
                    <span className="clubs-admin-club-copy">
                      <strong>{club.name || "Unnamed Club"}</strong>
                      <span>{club.memberIds?.length || 0}/6 players · {club.captainIds?.length || 0} captain{(club.captainIds?.length || 0) === 1 ? "" : "s"} · updated {club.updatedAt ? new Date(club.updatedAt).toLocaleDateString() : "recently"}</span>
                    </span>
                    <span className="clubs-admin-club-status" data-status={club.status}>{String(club.status || "unknown").replace(/([A-Z])/g, " $1")}</span>
                  </button>
                ))}
              </div>
            )}
          </section>
          </aside>}
        </section>
      ) : adminOnlyView && pane === "adminApplications" ? (
        <section className="clubs-section">
          <div className="clubs-section-heading">
            <div><p className="clubs-eyebrow">PERMISSIONS</p><h2>Club formation approvals</h2></div>
            <span>{loading ? "Loading…" : adminApplications.length + " pending"}</span>
          </div>
          {adminApplications.length === 0 ? (
            <div className="clubs-empty">No Club formations are waiting for admin action.</div>
          ) : (
            <div className="clubs-application-list">
              {adminApplications.map(application => (
                <article className="clubs-application" key={application._id} id={"clubs-admin-record-" + application._id} tabIndex={-1}>
                  <div>
                    <p className="clubs-eyebrow">{statusLabel(application.status)}</p>
                    <h3>{application.proposedName || "Unnamed Club"}</h3>
                    <span>{application.memberCount || application.memberIds?.length || 0}/6 members · every member has completed the mutual-agreement stage</span>
                    <div className="clubs-history-metrics">
                      {(application.members || []).map(member => <span key={String(member?._id)}><b>{member?.name || "Player"}</b><small>OVR {member?.ovr ?? "—"}{member?.isCaptain ? " · CAPTAIN" : ""}</small></span>)}
                    </div>
                    <small>Captain candidates: {(application.captainCandidates || []).map(id => String(id).slice(-6)).join(" · ") || "Not set"} · Elected: {(application.electedCaptainIds || []).map(id => String(id).slice(-6)).join(" · ") || "Not elected"}</small>
                  </div>
                  <div className="clubs-application-actions">
                    <button type="button" className="clubs-primary-button" disabled={busyId === "admin-" + application._id} onClick={() => respondToAdminApplication(application._id, "approve")}>Approve</button>
                    <input
                      value={adminRejectReasons[application._id] || ""}
                      onChange={event => setAdminRejectReasons(current => ({ ...current, [application._id]: event.target.value }))}
                      placeholder="Reason required to reject"
                      maxLength={500}
                      aria-label={"Rejection reason for " + (application.proposedName || "Club application")}
                    />
                    <button type="button" className="clubs-secondary-button" disabled={busyId === "admin-" + application._id || !(adminRejectReasons[application._id] || "").trim()} onClick={() => respondToAdminApplication(application._id, "reject")}>Reject</button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      ) : adminOnlyView && pane === "adminClubs" ? (
        <section className="clubs-section clubs-admin-directory">
          <div className="clubs-section-heading">
            <div>
              <p className="clubs-eyebrow">CLUB DIRECTORY</p>
              <h2>Every Club formed</h2>
              <p className="clubs-admin-directory-intro">Open a Club to inspect its squad. Select any player to view their OVR card and Matchday analytics.</p>
            </div>
            <span>{filteredAdminClubs.length} of {adminClubs.length} Clubs</span>
          </div>

          <div className="clubs-admin-directory-overview" aria-label="Club directory summary">
            <article><span>ALL CLUBS</span><strong>{adminClubs.length}</strong><small>Created in Ultimate Clubs</small></article>
            <article><span>APPROVED</span><strong>{adminClubApprovedCount}</strong><small>Active official Clubs</small></article>
            <article><span>SQUAD PLAYERS</span><strong>{adminClubMemberCount}</strong><small>Across all Club rosters</small></article>
            <article><span>TOTAL TREASURY</span><strong>{adminClubTotalBalance.toLocaleString("en-IN")}</strong><small>Credits across Club wallets</small></article>
          </div>

          <div className="clubs-admin-directory-controls">
            <label>
              <span>SEARCH CLUB OR PLAYER</span>
              <input value={adminClubSearch} onChange={event => setAdminClubSearch(event.target.value)} placeholder="Search Club, player or status…" />
            </label>
            <label>
              <span>CLUB STATUS</span>
              <select value={adminClubStatus} onChange={event => setAdminClubStatus(event.target.value)}>
                <option value="all">All statuses</option>
                {adminClubStatuses.map(status => <option key={status} value={status}>{status.replace(/([A-Z])/g, " $1").replace(/^./, letter => letter.toUpperCase())}</option>)}
              </select>
            </label>
            {(adminClubSearch || adminClubStatus !== "all") && (
              <button type="button" className="clubs-secondary-button clubs-admin-directory-reset" onClick={() => { setAdminClubSearch(""); setAdminClubStatus("all"); }}>Clear filters</button>
            )}
          </div>

          {adminClubs.length === 0 ? (
            <div className="clubs-empty"><strong>No Club records exist yet.</strong><span>Approved Clubs will appear here with their roster, squad OVR and wallet summary.</span></div>
          ) : filteredAdminClubs.length === 0 ? (
            <div className="clubs-empty"><strong>No matching Clubs.</strong><span>Try another Club name, player name or status.</span></div>
          ) : (
            <div className="clubs-admin-directory-grid">
              {filteredAdminClubs.map(club => {
                const clubId = String(club._id);
                const expanded = expandedAdminClubId === clubId;
                const members = Array.isArray(club.members) ? club.members : [];
                return (
                  <article className={"clubs-admin-directory-card" + (expanded ? " is-expanded" : "")}
                    key={clubId} id={"clubs-admin-record-" + clubId} tabIndex={-1}>
                    <button
                      type="button"
                      className="clubs-admin-directory-main"
                      aria-expanded={expanded}
                      aria-controls={"admin-club-roster-" + clubId}
                      onClick={() => setExpandedAdminClubId(expanded ? null : clubId)}
                    >
                      <span className="clubs-admin-directory-mark" aria-hidden="true">{brand.monogram}</span>
                      <span className="clubs-admin-directory-copy">
                        <span className="clubs-admin-directory-meta">
                          <span className="clubs-admin-directory-status" data-status={String(club.status || "unknown")}>{String(club.status || "unknown").replace(/([A-Z])/g, " $1")}</span>
                          <span>{club.memberCount || club.memberIds?.length || 0}/6 players</span>
                        </span>
                        <strong>{club.name || "Unnamed Club"}</strong>
                        <small>{club.description || `A registered ${brand.name} club and its current squad.`}</small>
                        <span className="clubs-admin-directory-captains">{club.captainCount || club.captainIds?.length || 0} captain(s) · Squad OVR {club.squadOvr ?? "—"}</span>
                      </span>
                      <span className="clubs-admin-directory-wallet">
                        <small>CLUB WALLET</small>
                        <strong>{Number(club.balance || 0).toLocaleString("en-IN")}</strong>
                        <span>{expanded ? "Hide squad ↑" : "View squad ↓"}</span>
                      </span>
                    </button>

                    {expanded && (
                      <div className="clubs-admin-directory-expanded" id={"admin-club-roster-" + clubId}>
                        <div className="clubs-admin-directory-expanded-heading">
                          <div><p className="clubs-eyebrow">CURRENT ROSTER</p><h3>{club.name || "Club squad"}</h3></div>
                          <span>{members.length} player(s)</span>
                        </div>
                        <section className="ops-record">
                          <h4>Contracts &amp; captaincy</h4>
                          {club.leadership && <p>{club.leadership.kind} · {club.leadership.count} votes · closes {new Date(club.leadership.deadline).toLocaleString()}</p>}
                          {(club.contracts || []).map(term => <div key={term._id}>
                            <strong>{members.find(p => String(p._id) === String(term.playerId))?.name || "Unknown member"}</strong>
                            <small>{term.releaseAt ? "Scheduled release" : new Date(term.endAt) <= new Date() ? "Overdue" : "Expires"} · {new Date(term.endAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST</small>
                          </div>)}
                        </section>
                        {members.length ? (
                          <div className="clubs-admin-directory-roster">
                            {members.map(member => (
                              <button
                                type="button"
                                className="clubs-admin-directory-player"
                                key={String(member?._id)}
                                onClick={() => setSelectedAnalyticsPlayerId(String(member._id))}
                                aria-haspopup="dialog"
                                aria-label={"Open player OVR card for " + (member?.name || "Player")}
                              >
                                <span className="clubs-admin-directory-player-avatar">
                                  {member?.profileImage ? <img src={member.profileImage} alt="" /> : playerInitials(member?.name)}
                                </span>
                                <span className="clubs-admin-directory-player-copy">
                                  <strong>{member?.name || "Player"}</strong>
                                  <small>{member?.position || "Position not set"}{member?.isCaptain ? " · Captain ★" : ""}</small>
                                </span>
                                <strong className="clubs-admin-directory-player-ovr">{member?.ovr ?? "—"}<small>OVR</small></strong>
                              </button>
                            ))}
                          </div>
                        ) : <p className="clubs-admin-directory-empty-roster">No linked player profiles are available for this Club yet.</p>}
                        <p className="clubs-admin-directory-footnote">Player OVR cards are read-only; opening a card will not change Club membership or wallet data.</p>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      ) : adminOnlyView && pane === "adminMatches" ? (
        <section className="clubs-section">
          <div className="clubs-section-heading"><div><h2>Club Matches</h2><span>Track fixtures, results, and their Matchday records.</span></div><span>{filteredAdminMatches.length} of {adminMatches.length}</span></div>
          <div className="clubs-operations-filters clubs-admin-match-filters">
            <label>Search fixtures<input type="search" value={adminMatchSearch} onChange={event => setAdminMatchSearch(event.target.value)} placeholder="Club, date, or record ID" /></label>
            <label>Fixture status<select value={adminMatchStatus} onChange={event => setAdminMatchStatus(event.target.value)}>
              <option value="all">All statuses</option>
              {adminMatchStatuses.map(status => <option key={status} value={status}>{operationsLabel(status)}</option>)}
            </select></label>
          </div>
          {filteredAdminMatches.length === 0 ? <div className="clubs-empty">{loading ? "Loading Club Matches…" : "No Club Matches match these filters."}</div> : (
            <div className="clubs-application-list">
              {filteredAdminMatches.map(match => (
                <article className="clubs-application clubs-match-card" tabIndex={-1} id={"clubs-admin-record-" + match._id} key={String(match._id)}>
                  <div>
                    <p className="clubs-eyebrow">{String(match.status || "").toUpperCase()} · {String(match.source || "booked").toUpperCase()}</p>
                    <h3>{match.clubAId?.name || "Club"} <span className="clubs-match-vs">vs</span> {match.clubBId?.name || "Club"}</h3>
                    <span>{match.fixtureDate || new Date(match.scheduledAt).toLocaleDateString()} · {match.mainMatchId ? "Linked to Matchday" : "Awaiting Matchday record"}</span>
                  </div>
                  <strong>{match.status === "completed" ? String(match.clubAScore ?? 0) + "–" + String(match.clubBScore ?? 0) : "—"}</strong>
                  {match.mainMatchId && match.settlementStatus === "settled" && <Suspense fallback={<p>Loading review…</p>}><ResultCorrection id={match.mainMatchId}/></Suspense>}
                </article>
              ))}
            </div>
          )}
        </section>
      ) : pane === "reviews" ? (
        <section className="clubs-section">
          <div className="clubs-section-heading">
            <div><p className="clubs-eyebrow">PLAYER REVIEWS</p><h2>Review players you actually played with or against</h2></div>
            <span>{reviewLoading ? "Loading…" : reviewCandidates.length}</span>
          </div>
          {!authUser ? (
            <div className="clubs-empty">Sign in to write player reviews.</div>
          ) : reviewLoading ? (
            <div className="clubs-empty">Loading eligible players…</div>
          ) : reviewCandidates.length === 0 ? (
            <div className="clubs-empty">No eligible reviews right now. Complete a Club Match with another player first.</div>
          ) : (
            <div className="clubs-review-grid">
              <form className="clubs-review-form" onSubmit={submitReview}>
                <div className="clubs-review-form-intro"><p className="clubs-eyebrow">WRITE A REVIEW</p><strong>Keep it useful and match-specific.</strong><span>Reviews are limited to players you actually played with or against in a completed Club Match.</span></div>
                <label>
                  Player
                  <select value={reviewForm.candidateKey} onChange={event => setReviewForm(current => ({ ...current, candidateKey: event.target.value }))} required>
                    <option value="">Choose a player</option>
                    {reviewCandidates.map(candidate => (
                      <option key={candidate.playerId + ":" + candidate.relationship} value={candidate.playerId + ":" + candidate.relationship}>
                        {candidate.player?.name || "Player"} · {candidate.relationship} · {candidate.matchCount} match{candidate.matchCount === 1 ? "" : "es"}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Stars
                  <select value={reviewForm.stars} onChange={event => setReviewForm(current => ({ ...current, stars: Number(event.target.value) }))}>
                    {[1, 2, 3, 4, 5].map(value => <option key={value} value={value}>{"★".repeat(value)} ({value}/5)</option>)}
                  </select>
                </label>
                <label>
                  Observation
                  <textarea value={reviewForm.observation} onChange={event => setReviewForm(current => ({ ...current, observation: event.target.value }))} maxLength={1000} rows={5} placeholder="Example: excellent close control under pressure, kept making progressive passes." required />
                </label>
                <div className="clubs-review-character-count">{reviewForm.observation.length}/1000</div>
                <button type="submit" className="clubs-primary-button" disabled={busyId === "review"}>{busyId === "review" ? "Submitting…" : "Publish review"}</button>
              </form>
              <section className="clubs-review-received">
                <div className="clubs-section-heading"><div><p className="clubs-eyebrow">YOUR REVIEWS</p><h3>What other Club players said</h3></div><span>{receivedReviews.length}</span></div>
                {receivedReviews.length === 0 ? <div className="clubs-empty">No reviews received yet. Complete Club Matches and your feedback history will build here.</div> : (
                  <div className="clubs-received-list">
                    {receivedReviews.slice(0, 8).map(review => (
                      <article className="clubs-received-review" key={String(review._id)}>
                        <div className="clubs-received-review-head"><strong>{review.reviewerPlayerId?.name || "Player"}</strong><span>{"★".repeat(Number(review.stars || 0))}</span></div>
                        <small>{review.relationship} · {new Date(review.createdAt).toLocaleDateString()}</small>
                        <p>{review.observation}</p>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}
        </section>
      ) : pane === "myClub" && currentPlayerId && myClubSubsection === "squad" ? (
        <>
        {touchline && !currentClub && <>{clubNextAction}{clubFormation}{clubFormationForm}{clubJoinRequests}</>}
      <section className="clubs-section clubs-my-club-panel">
          {!currentClub ? (
            <div className="clubs-empty clubs-empty--hero clubs-myclub-empty">
              <span className="clubs-empty-icon">⚽</span>
              {activeFormationApplication ? (
                <>
                  <p className="clubs-eyebrow">FORMATION IN PROGRESS</p>
                  <strong>{activeFormationApplication.proposedName || "Your Club formation"} is not an official Club yet.</strong>
                  <span>Status: {statusLabel(activeFormationApplication.status)}. {touchline ? "Club spending and contracts activate after admin approval." : "Your proposed squad and next action remain available in the Club Hub; Club spending and contracts activate only after admin approval."}</span>
                  <button type="button" className="clubs-primary-button"
                    onClick={() => {
                      if (!touchline) navigatePrimaryTab("overview");
                      window.setTimeout(() => document.getElementById("clubs-formation-pipeline")?.scrollIntoView({ behavior: touchline ? "auto" : "smooth", block: "start" }), 100);
                    }}>View formation progress</button>
                </>
              ) : (
                <>
                  <p className="clubs-eyebrow">YOUR CLUB DASHBOARD</p>
                  <strong>You are not currently under a Club contract.</strong>
                  <span>Your previous Club history remains preserved. Form a squad or browse approved Clubs to get started.</span>
                  <button type="button" className="clubs-primary-button" onClick={() => navigatePrimaryTab("overview")}>Explore Club Hub</button>
                </>
              )}
            </div>
          ) : (
            <>
              <section className="cc-actions" aria-label="Club actions">
                {grouped && !mobile && <h2 className="bl-locker-title">My Club</h2>}
                <div className="cc-club">
                  <ClubCrest club={currentClub} name={currentClub.name} />
                  <div><h2>{currentClub.name}</h2>
                    <p>{myCaptainClubs.length ? "Captain" : "Squad member"} · {squadSize}/6 players</p></div>
                </div>
                {grouped && !mobile && <>
                  <div className="bl-locker-links">
                    <button type="button" onClick={event => {
                      const field = event.currentTarget.closest(".clubs-my-club-panel").querySelector(".clubs-squad-panel");
                      field.focus({ preventScroll: true });
                      field.scrollIntoView({ block: "start" });
                    }}>View squad →</button>
                    <button type="button" onClick={() => setContractsOpen(true)}>Contracts ↗</button>
                  </div>
                  <div ref={setClubNavigation} className="bl-locker-navigation" />
                </>}
                <h3>Squad and contracts</h3>
                <p>{commandCenter?.nextAction?.type === "renewal" ? "Renewal due. Review the squad before confirming." : "Check contract dates and renewal status."}</p>
                <button type="button" className="cc-primary" onClick={() => setContractsOpen(true)}>Contracts</button>
                {squadSize < 4 && <p>Recruit to reach four players before booking fixtures.</p>}
                <Suspense fallback={<p role="status">Loading captaincy…</p>}><Captaincy key={currentClub._id + currentPlayerId} club={currentClub} player={currentPlayerId} players={players}
                  onChange={async () => {
                    setClubs(await api("/clubs", { cache: "no-store" }));
                    setMyClubLoadKey(n => n + 1);
                    await refreshCommandCenter();
                  }} /></Suspense>
                <details open={requestsOpen} onToggle={event => setRequestsOpen(event.currentTarget.open)}>
                  <summary><span>Requests and invitations</span>{pendingJoinCount > 0 && <small> · {pendingJoinCount} pending</small>}</summary>
                  {touchline && <>{clubFormation}{clubFormationForm}{clubJoinRequests}</>}
                  {!touchline && joinRequests.length > 0 && <button type="button" onClick={() => openCommandAction({ type: "join-request" })}>Join requests</button>}
                  {requestsError ? <p role="alert">{requestsError} <button type="button" onClick={() => setAdminRefresh(n => n + 1)}>Retry</button></p>
                    : joinRequestsAccount !== currentPlayerId ? <p role="status">Checking requests…</p>
                    : !joinRequests.some(request => request.status === "pending") && <p>No pending join requests.</p>}
                  <button type="button" onClick={() => navigatePrimaryTab("market")}>{myCaptainClubs.length ? "Signing offers and approvals" : "My signing offers"}</button>
                  <button type="button" onClick={() => navigatePrimaryTab("matches")}>Fixture invitations</button>
                </details>
                <details><summary>Club settings</summary>
                  <p>Squad formation · Changes your field view only.</p>
                  <div className="cc-formations">{formations.map(value => <button type="button" key={value}
                    aria-pressed={safeFormation === value} onClick={() => setFormation(value)}>{value}</button>)}</div>
                </details>
              </section>
              {grouped && !mobile && <ClubMatchday club={currentClub} players={players} attributes={playerAttributes}
                fixtures={completedClubMatches} next={nextClubMatch} clubs={clubMap}
                onPlayer={setSelectedAnalyticsPlayerId} onFixture={onOpenFixture} onMatch={onOpenMatch}
                onResults={onPublicResults} onBookings={() => navigatePrimaryTab("matches")} />}
              {touchline && commandCenter?.nextAction?.type !== "renewal" && clubNextAction}
              <header className="clubs-command-header">
                <p className="clubs-eyebrow">MY CLUB / DASHBOARD</p>
                <div className="clubs-command-balance">
                  <div className="clubs-budget-title-row">
                    <span>AVAILABLE CLUB BUDGET</span>
                    <span className="clubs-wallet-status">Spendable</span>
                  </div>
                  <strong className="clubs-command-balance-available">{clubAvailableBudget.toLocaleString("en-IN")}</strong>
                  <div className="clubs-command-budget-breakdown">
                    <div><span>Reserved for offers</span><strong>{clubCommittedBudget.toLocaleString("en-IN")}</strong></div>
                    <div><span>Total club funds</span><strong>{clubTotalBudget.toLocaleString("en-IN")}</strong></div>
                  </div>
                  <div
                    className="clubs-budget-meter clubs-budget-meter--club"
                    role="progressbar"
                    aria-label="Club budget reserved by active signing offers"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={clubReservedPercent}
                    aria-valuetext={`${clubReservedPercent}% of the Club budget is reserved`}
                  >
                    <span style={{ width: `${clubReservedPercent}%` }} />
                  </div>
                  <small>{clubReservedPercent}% reserved · {clubAvailableBudget.toLocaleString("en-IN")} credits remain available for new offers.</small>
                </div>
              </header>

              <section className="clubs-myclub-overview-grid" aria-label="My Club at a glance">
                <article className="clubs-myclub-overview-stat">
                  <span>ACTIVE SQUAD</span>
                  <strong>{currentClub.memberIds?.length || 0}/6</strong>
                  <small>{currentClub.captainIds?.length || 0} elected captain(s)</small>
                </article>
                <article className="clubs-myclub-overview-stat">
                  <span>TEAM OVR</span>
                  <strong>{clubOvr ?? "—"}</strong>
                  <small>{squadHasCompleteOvr ? "Squad rating available" : "Developing from recorded player data"}</small>
                </article>
                <article className="clubs-myclub-overview-stat">
                  <span>CLUB MATCHES</span>
                  <strong>{completedClubMatches.length}</strong>
                  <small>Completed fixtures and history</small>
                </article>
                <article className="clubs-myclub-overview-stat clubs-myclub-next-fixture">
                  <span>{nextClubMatch ? "NEXT FIXTURE" : "FIXTURE STATUS"}</span>
                  <strong>{nextClubMatch ? (nextClubMatch.clubAName || clubName(nextClubMatch.clubAId)) + " vs " + (nextClubMatch.clubBName || clubName(nextClubMatch.clubBId)) : "No upcoming fixture"}</strong>
                  <small>{nextClubMatch
                    ? (nextClubMatch.fixtureDate || new Date(nextClubMatch.scheduledAt).toLocaleDateString("en-IN")) + " · " + nextClubMatch.status
                    : "Accepted and requested Club matches appear in Matches."}</small>
                </article>
              </section>

              <div className="clubs-myclub-quick-actions">
                <div><p className="clubs-eyebrow">QUICK ACTIONS</p><strong>Manage your Club without hunting through tabs.</strong></div>
                <div className="clubs-myclub-quick-action-buttons">
                  {myCaptainClubs.length > 0 && <button type="button" className="clubs-secondary-button" onClick={() => navigatePrimaryTab("market")}>Manage signings →</button>}
                  <button type="button" className="clubs-secondary-button" onClick={() => navigatePrimaryTab("playerDesk")}>My Player &amp; Wallet</button>
                  <button type="button" className="clubs-secondary-button" onClick={() => { navigatePrimaryTab("matches"); window.setTimeout(() => document.getElementById("clubs-match-center")?.scrollIntoView({ behavior: "smooth", block: "start" }), 100); }}>Club matches →</button>
                </div>
              </div>

              <div className="clubs-command-grid">
                <section className="clubs-squad-panel" tabIndex={grouped && !mobile ? -1 : undefined}>
                  <div className="clubs-squad-panel-head">
                    <div>
                      <p className="clubs-eyebrow">SQUAD VIEW</p>
                      <h3>Your {squadSize}-player field</h3>
                    </div>
                    <span>{squadHasCompleteOvr ? "Squad OVR ready" : "OVR developing…"}</span>
                  </div>

                  <div className="clubs-pitch-wrap">
                    <div className="clubs-pitch">
                      <div className="clubs-pitch-mark clubs-pitch-mark--half"></div>
                      <div className="clubs-pitch-mark clubs-pitch-mark--box clubs-pitch-mark--top"></div>
                      <div className="clubs-pitch-mark clubs-pitch-mark--box clubs-pitch-mark--bottom"></div>
                      <div className="clubs-pitch-circle"></div>
                      <div className="clubs-pitch-dot clubs-pitch-dot--top"></div>
                      <div className="clubs-pitch-dot clubs-pitch-dot--bottom"></div>

                      {(currentClub.memberIds || []).map((playerId, index) => {
                        const player = players.find(item => String(item._id) === String(playerId));
                        const attribute = playerAttributes[String(playerId)];
                        const slot = (formationSlots[safeFormation] || formationSlots["1-2-1"])[index];
                        const stats = attribute?.attributes || {};
                        const statItems = [
                          ["PAC", stats.pace],
                          ["SHO", stats.shooting],
                          ["PAS", stats.passing],
                          ["DRI", stats.dribbling],
                          ["DEF", stats.defending],
                          ["PHY", stats.physical],
                        ];
                        return (
                          <button
                            type="button"
                            className="clubs-field-card"
                            onClick={() => setSelectedAnalyticsPlayerId(String(playerId))}
                            aria-haspopup="dialog"
                            aria-label={"Open player card and analytics for " + (player?.name || "Club player")}
                            key={String(playerId)}
                            style={{
                              "--slot-x": slot?.x + "%",
                              "--slot-y": slot?.y + "%",
                              "--card-index": index,
                            }}
                            title={player?.name || "Club player"}
                          >
                            <span className="clubs-field-card-glow" aria-hidden="true"></span>
                            <span className="clubs-field-card-topline">
                              <strong>{attribute?.currentOvr ?? attribute?.ovr ?? "—"}</strong>
                              {attribute?.confidence != null && (
                                <span
                                  className="clubs-field-card-confidence"
                                  title={`OVR confidence: ${attribute.confidence}%. Based on ${attribute.matchesPlayed || 0} recorded matches.`}
                                  aria-label={`OVR confidence ${attribute.confidence} percent`}
                                >
                                  ⓘ
                                </span>
                              )}
                              <span>{positionCode(player?.position)}</span>
                            </span>
                            <span className="clubs-field-card-face">
                              {player?.profileImage ? (
                                <img src={player.profileImage} alt="" />
                              ) : (
                                <span>{playerInitials(player?.name)}</span>
                              )}
                            </span>
                            <span className="clubs-field-card-name">{player?.name || "Club player"}</span>
                            <span className="clubs-field-card-meta">
                              {player?.jerseyNumber != null ? "#" + player.jerseyNumber : "GG Player"}
                            </span>
                            <span className="clubs-field-card-stats">
                              {statItems.map(([label, value]) => (
                                <span key={label}><b>{value == null ? "—" : Math.round(value)}</b><small>{label}</small></span>
                              ))}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="clubs-formation-control" aria-label="Squad formation view">
                      <div>
                        <span>VIEW FORMATION</span>
                        <strong>{safeFormation}</strong>
                      </div>
                      <div className="clubs-formation-pills">
                        {formations.map(value => (
                          <button
                            type="button"
                            key={value}
                            className={safeFormation === value ? "active" : ""}
                            onClick={() => setFormation(value)}
                            aria-pressed={safeFormation === value}
                          >
                            {value}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </section>

                <aside className="clubs-squad-rail">
                  <div className="clubs-squad-panel-head">
                    <div>
                      <p className="clubs-eyebrow">PLAYER IDENTITY</p>
                      <h3>Squad cards</h3>
                    </div>
                    <span>{currentClub.memberIds?.length || 0}</span>
                  </div>
                  <div className="clubs-roster-premium">
                    {(currentClub.memberIds || []).map(playerId => {
                      const player = players.find(item => String(item._id) === String(playerId));
                      const attribute = playerAttributes[String(playerId)];
                      const stat = clubStats.find(item => String(item.playerId?._id || item.playerId) === String(playerId));
                      const average = stat?.ratedMatches ? (Number(stat.ratingTotal) / Number(stat.ratedMatches)).toFixed(2) : "—";
                      const captain = currentClub.captainIds?.some(id => String(id) === String(playerId));
                      return (
                        <button type="button" className="clubs-roster-premium-row" key={String(playerId)}
                          data-captain={captain ? "true" : "false"} onClick={() => setSelectedAnalyticsPlayerId(String(playerId))}
                          aria-haspopup="dialog" aria-label={"Open player card and analytics for " + (player?.name || "Club player")}>
                          <div className="clubs-roster-avatar">
                            {player?.profileImage ? <img src={player.profileImage} alt="" /> : playerInitials(player?.name)}
                          </div>
                          <div className="clubs-roster-primary">
                            <strong>{player?.name || "Club player"}</strong>
                            <span>{positionCode(player?.position)} {captain ? "· CAPTAIN" : "· PLAYER"}</span>
                          </div>
                          <div className="clubs-roster-ovr">
                            <strong>{attribute?.currentOvr ?? attribute?.ovr ?? "—"}</strong>
                            <span>OVR</span>
                          </div>
                          <div className="clubs-roster-rating">
                            <strong>{average}</strong>
                            <span>AVG</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="clubs-squad-stat-strip">
                    <div><strong>{clubOvr ?? "—"}</strong><span>TEAM OVR</span></div>
                    <div><strong>{clubStats.reduce((sum, row) => sum + Number(row.matches || 0), 0)}</strong><span>MATCHES</span></div>
                    <div><strong>{clubStats.reduce((sum, row) => sum + Number(row.goals || 0), 0)}</strong><span>GOALS</span></div>
                    <div><strong>{clubStats.reduce((sum, row) => sum + Number(row.motm || 0), 0)}</strong><span>MOTM</span></div>
                  </div>
                </aside>
              </div>

              <div className="clubs-myclub-lower-grid">
                <section className="clubs-subsection">
                  <div className="clubs-section-heading">
                    <div><p className="clubs-eyebrow">PERMANENT HISTORY</p><h3>Club timeline</h3></div>
                    <span>{clubHistory.length} events</span>
                  </div>
                  {clubHistory.length === 0 ? (
                    <div className="clubs-empty">No Club history events recorded yet.</div>
                  ) : (
                    <div className="clubs-history-list">
                      {clubHistory.map(event => (
                        <article className="clubs-history-row" key={String(event._id)}>
                          <time dateTime={event.occurredAt}>{new Date(event.occurredAt).toLocaleString()}</time>
                          <div><strong>{event.eventType}</strong><span>{event.description || "Club history event recorded."}</span></div>
                        </article>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            </>
          )}
        </section>
        </>
      ) : null}
  </>;

  const clubDialogs = <>
      {contractsOpen && currentClub && <Suspense fallback={<p role="status">Opening contracts…</p>}><ClubContracts key={currentClub._id + currentPlayerId}
        currentClub={currentClub} playerId={currentPlayerId} players={players}
        onClose={() => setContractsOpen(false)}
        onSaved={async result => {
          if (result?.status === "applied" && !result.retainedPlayerIds.includes(currentPlayerId)) setClubReceipt("Renewal completed for " + currentClub.name + " · " + result.retainedPlayerIds.length + " players kept.");
          const directory = await api("/clubs", { signal: AbortSignal.timeout(15000), cache: "no-store" });
          setClubs(directory);
          setMyClubLoadKey(n => n + 1);
          await refreshCommandCenter();
        }} /></Suspense>}
      {selectedAnalyticsPlayerId && (
        <ClubPlayerAnalytics
          playerId={selectedAnalyticsPlayerId}
          isCaptain={Boolean(currentClub?.captainIds?.some(id => String(id) === String(selectedAnalyticsPlayerId)))}
          onClose={() => setSelectedAnalyticsPlayerId(null)}
        />
      )}
  </>;

  const clubTools = <>
    {clubReceipt && !contractsOpen && <p role="status" className="cc-receipt">{clubReceipt}
      <button type="button" onClick={() => setClubReceipt("")}>Dismiss</button></p>}
    {clubDialogs}
  </>;

  if (polishedMobile && !adminOnlyView && (!requestedSection || ["overview", "directory"].includes(requestedSection))) {
    const detailClub = activeClubId && clubMap.get(String(activeClubId));
    const captain = detailClub && myCaptainClubs.includes(detailClub);
    const member = Boolean(detailClub && detailClub === currentClub);
    const ownRequests = new Map(joinRequests.filter(request => String(request.playerId) === currentPlayerId)
      .map(request => [String(request.clubId), request.status]));
    const canJoin = detailClub && !restriction(activeClubId, currentPlayerId) && !currentClub && currentPlayerId && joinRequestsAccount === currentPlayerId &&
      (detailClub.memberIds?.length || 0) < 6 && ownRequests.get(String(detailClub._id)) !== "pending";
    const pendingRequests = captain ? joinRequests.filter(request => String(request.clubId) === String(detailClub._id)
      && request.status === "pending").length : 0;
    return <main className="clubs-app bl-mobile-clubs" data-companion-world>
      {error && <p className="bl-club-alert" role="alert">{error}</p>}
      <div className="clubs-screen-reader-status" aria-live="polite">{announcement}</div>
      {!activeClubId && signingNotice}
      {activeClubId && restriction(activeClubId, currentPlayerId) && <p>Return from {new Date(restriction(activeClubId, currentPlayerId).returnAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST</p>}
      {activeClubId ? <MobileClubDetail
        club={detailClub} loading={loading} players={players} clubs={clubMap}
        publicFixtures={clubMatches} status={ownRequests.get(String(activeClubId))}
        member={member} captain={captain} organizer={Boolean(onRecordFixture)} canJoin={canJoin}
        joining={busyId === activeClubId} pendingRequests={pendingRequests}
        view={mobileDetailView?.id === activeClubId ? mobileDetailView.view : "squad"}
        onView={view => setMobileDetailView({ id: activeClubId, view })}
        onBack={onCloseClub} onJoin={() => sendJoinRequest(activeClubId)}
        onContracts={() => setContractsOpen(true)}
        onClubTools={() => { setMyClubSubsection("squad"); navigatePrimaryTab("myClub"); }}
        onBookings={() => navigatePrimaryTab("matches")}
        onJoinRequests={() => openCommandAction({ section: "myClub", type: "join-request" })}
        onPlayer={onPublicPlayer} onFixture={onOpenFixture} onMatch={onOpenMatch}
        onPublicFixtures={onPublicFixtures} onPublicResults={onPublicResults} /> :
        <MobileClubsLanding community={brand.name} clubs={clubs} loading={loading} currentClub={currentClub}
          captain={myCaptainClubs.includes(currentClub)} ownRequests={ownRequests}
          nextFixture={confirmedFixtures(currentClubMatches)[0]} clubDirectory={clubMap} onFixture={onOpenFixture}
          nextAction={commandCenter?.nextAction} onContracts={() => setContractsOpen(true)}
          onClub={onClub} onNavigate={navigatePrimaryTab} links={navigationItems}
          form={clubFormationForm} canForm={Boolean(!loading && currentPlayerId && !currentClub && !activeFormationApplication)}
          onForm={() => setShowFormationForm(open => !open)} formOpen={showFormationForm}
          applicationStatus={activeFormationApplication ? statusLabel(activeFormationApplication.status) : null}
          showApplications={Boolean(currentPlayerId && !currentClub)} guide={!currentClub && clubGuide}
        />}
      {clubTools}
      {mobileFooter}
    </main>;
  }

  if (grouped) return <main className="clubs-app bl-grouped-clubs" data-mobile-club-operations={polishedMobile || undefined} data-companion-world>
    {(error || myClubError) && <div className="clubs-error" role="alert">
      {error || myClubError}
      {myClubError && <button className="clubs-error-retry" type="button" onClick={() => {
        setError("");
        setMyClubError("");
        setMyClubLoadKey(key => key + 1);
      }}>Retry Club data</button>}
    </div>}
    <div className="clubs-screen-reader-status" aria-live="polite">{announcement}</div>
    {renderGrouped(renderPane, <div className="bl-grouped-club-tools" role="group" aria-label="Club sections">
      {!mobile && onCalendar && <button type="button" className="secondary-button" onClick={onCalendar}>Calendar</button>}
      {navigationItems.filter(item => ["market", "players", "reviews", "admin"].includes(item.key)).map(item =>
        <button key={item.key} className="secondary-button" type="button" data-primary-tab={item.key}
          onClick={() => navigatePrimaryTab(item.key)}>{item.label}</button>)}
    </div>, mobile ? null : clubNavigation)}
    {clubTools}
  </main>;

  return (
    <main className={"clubs-app clubs-workspace" + (adminOnlyView ? " clubs-workspace--admin" : "")}
      inert={transitioning || undefined} data-page-swipes={adminOnlyView ? undefined : ""} data-mobile-club-operations={polishedMobile && !adminOnlyView || undefined} data-companion-world>
      {sharedShell ? <header className="mc-club-heading"><h1>{adminOnlyView ? "Clubs admin" : touchline && activeSection === "myClub" ? "My Club" : "Clubs"}</h1></header> : <header className="clubs-topbar clubs-compact-header">
        <div className="clubs-header-identity">
          <span><ClubCrest club={currentClub} name={currentClub?.name || brand.monogram} /></span>
          <div><span>{brand.name.toUpperCase()}</span><h1>{adminOnlyView ? "Clubs Admin" : "Club Hub"}</h1></div>
        </div>
        <div className="clubs-header-actions">
          {onCommunities && <button type="button" className="clubs-secondary-button" onClick={onCommunities}>Communities</button>}
          {onCommunitySettings && <button type="button" className="clubs-secondary-button" onClick={onCommunitySettings}>Community settings</button>}
          {onOpenOwnProfile && <button className="clubs-secondary-button" type="button" disabled={openingOwnProfile}
            onClick={onOpenOwnProfile}>{openingOwnProfile ? "Opening…" : "Player Profile"}</button>}
          <button type="button" className="clubs-return-button" onClick={onReturnToMatchday}>← Matchday</button>
        </div>
      </header>}
      <div className="clubs-workspace-layout">
        {adminOnlyView ? <ClubsAdminNavigation items={navigationItems} active={activeSection} onNavigate={navigatePrimaryTab} />
          : sharedShell ? <div className="mc-clubs-nav mc-view-pills" role="group" aria-label="Club sections" data-no-tab-swipe>
            {navigationItems.map(item => <button type="button" className="secondary-button" key={item.key} data-primary-tab={item.key}
              aria-current={activePrimaryTabKey === item.key ? "page" : undefined}
              onClick={() => touchline && item.key === "matches" && !currentPlayerId ? onPublicFixtures() : navigatePrimaryTab(item.key)}>
              {item.key === "matches" ? touchline && !currentPlayerId ? "Fixtures" : "Bookings" : item.label}{item.badge ? ` (${item.badge})` : ""}
            </button>)}
          </div> : <ClubsNavigation items={navigationItems} active={activePrimaryTabKey} onNavigate={navigatePrimaryTab} mobile={mobile} />}
        <div className="clubs-workspace-content" ref={adminContent} tabIndex={adminOnlyView ? 0 : undefined}
          role={adminOnlyView ? "region" : undefined} aria-label={adminOnlyView ? "Clubs admin workspace" : undefined}>
          {adminOnlyView && <p className="clubs-admin-location">
            <span>Clubs Admin</span><span aria-hidden="true">›</span><strong>{navigationItems.find(item => item.key === activeSection)?.label}</strong>
          </p>}

      {ownProfileError && <p className="clubs-error" role="alert">{ownProfileError}</p>}
      {(error || ((grouped || activeSection === "myClub") && myClubError)) && (
        <div className="clubs-error" role="alert">
          <span>{error || myClubError}</span>
          {(grouped || activeSection === "myClub") && myClubError && (
            <button
              type="button"
              className="clubs-error-retry"
              onClick={() => {
                setError("");
                setMyClubError("");
                setMyClubLoadKey(key => key + 1);
              }}
            >
              Retry Club data
            </button>
          )}
        </div>
      )}
      <div className="clubs-screen-reader-status" aria-live="polite" aria-atomic="true">{announcement}</div>

      <SwipePager id={adminOnlyView ? undefined : "clubs-pager"} routeScroll={touchline}
        gestures={!dockGestures}
        immersive={mobile && !adminOnlyView && !touchline}
        tabs={!adminOnlyView && primaryTabKeys.includes(activePrimaryTabKey) ? primaryTabKeys : [activePrimaryTabKey]}
        active={activePrimaryTabKey} onNavigate={navigatePrimaryTab} renderPane={renderPane} />
      {!platform && <footer className="clubs-footer">
        <span>Made by</span>
        <strong>Jeswin</strong>
      </footer>}
        </div>
      </div>
      {clubTools}
    </main>
  );
}
