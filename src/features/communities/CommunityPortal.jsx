import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { getIdToken, getRedirectResult, isSignInWithEmailLink, onIdTokenChanged, reload, signInWithPopup, signInWithRedirect, signOut } from "firebase/auth";
import { auth, googleProvider } from "../../firebase";
import { invalidateResources, setMatchdayWorkspace } from "../../lib/api";
import { setBallersTitle } from "../../lib/ballersTitle";
import CommunityAccess from "./CommunityAccess";
import CommunityMembership from "./CommunityMembership";
import PlatformEntry, { Destination } from "./EntryPanel";
import { entryUrl, hasInvitation, invalidInvitation } from "./entryDestination";
import InviteForm from "./InviteForm";
import MembershipRequired from "./MembershipRequired";
import CommunitySignIn, { VerifyBallersEmail } from "./CommunitySignIn";
import FootballIdentity from "./FootballIdentity";
import AccountProfileSettings from "../players/AccountProfileSettings";
import PreviousSubmissions from "./PreviousSubmissions";
import Modal from "../../components/Modal";
import { clearMatchdayRoute } from "../../lib/matchdayRoutes";
import { foundingCommunityId } from "../../../shared/foundingCommunity.js";
import { AppearanceSettings } from "../matchday/MatchdayShell";
import { useAppearance } from "../matchday/appearance";
import useBallersMobile from "../ballers/useBallersMobile";
import BallersAtmosphere from "../ballers/BallersAtmosphere";
import BallersLaunch from "../ballers/BallersLaunch";
import BallersLanding from "../ballers/BallersLanding";
import BallersFullscreen from "../ballers/BallersFullscreen";
import useCrestPress from "../ballers/useCrestPress";
import BallersArena from "../ballers/BallersArena";
import BallersArrival, { MobileCommunityHandoff } from "../ballers/BallersArrival";
import BallersAppFooter from "../ballers/BallersAppFooter";
import BallersEntryTheme from "../ballers/BallersEntryTheme";
import BallersHeaderAction from "../ballers/BallersHeaderAction";
import BallersPresence from "../ballers/BallersPresence";
import CommunityPicker from "../ballers/CommunityPicker";
import MobilePickerAccount from "../ballers/MobilePickerAccount";
import { applyEntryTheme, readEntryTheme, saveEntryTheme } from "../ballers/entryAppearance";
import { useBallersPreview, useBallersScenePaint } from "../ballers/useBallersBoot";
import useBallersPresence from "../ballers/useBallersPresence";
import { WorkspaceBrand, foundingBrand, platformBrand } from "./WorkspaceBrand.jsx";
import { communityPages, communityRequest, invitationFromUrl, validCommunityCode } from "./communityApi";
import "./communities.css";
import "../ballers/ballers-entry.css";
import "../ballers/ballers-arena.css";
import "../ballers/mobile-community-room.css";
import "./entry.css";

const testMode = Boolean(import.meta.env.VITE_E2E_TEST_AUTH_SECRET);
const testIdentity = testMode &&
  new URLSearchParams(window.location.search).get("e2eRole") !== "guest";
const redirectErrors = new Set(["auth/popup-blocked", "auth/popup-timeout",
  "auth/operation-not-supported-in-this-environment"]);
const accountRoutes = ["community", "tab", "view", "match", "player", "fixture", "panel", "action", "ballot", "highlight", "club", "communities"];
const workspaceRoutes = accountRoutes.slice(1, -1);
const resumeKey = accountKey => "ballers:last-community:" + accountKey;

function lastCommunity(accountKey) {
  const url = new URL(window.location.href);
  if (url.pathname !== "/" || url.hash ||
      [...accountRoutes, "signin", "joinCommunity", "mode", "section", "detail", "season", "club", "oobCode"].some(key => url.searchParams.has(key))) return null;
  try {
    const id = localStorage.getItem(resumeKey(accountKey));
    return id && validCommunityCode(id) ? id : null;
  } catch {
    return null;
  }
}

function visibleRequest() {
  const id = new URLSearchParams(window.location.search).get("joinCommunity") || "";
  return validCommunityCode(id) ? id : "";
}

function visibleInvite() {
  return invitationFromUrl(new URL(window.location.href));
}

function requestedWorkspace() {
  const params = new URLSearchParams(window.location.search);
  const id = params.get("community");
  if (id === foundingCommunityId) return "founding";
  if (validCommunityCode(id)) return id;
  if (params.has("community")) return "invalid";
  if (params.has("communities") || hasInvitation(new URL(window.location.href))) return null;
  return workspaceRoutes.some(key => params.has(key)) ? "founding" : null;
}

function scrollCommunityPage(showFooter) {
  const section = document.getElementById(showFooter ? "ballers-app" : "ballers-community-arena");
  if (!section) return;
  const behavior = matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth";
  const focusTarget = showFooter ? section : section.querySelector('.bl-community-plate[aria-current="true"]') || section;
  focusTarget.focus({ preventScroll: true });
  if (showFooter) section.scrollIntoView({ block: "start", behavior });
  else window.scrollTo({ top: 0, behavior });
}

function ActiveWorkspace({ brand, community, inert, children }) {
  const workspaceId = community?.id;
  useLayoutEffect(() => {
    setMatchdayWorkspace(brand.founding ? null : workspaceId);
    return () => { setMatchdayWorkspace(null); };
  }, [brand.founding, workspaceId]);
  return <WorkspaceBrand.Provider value={brand}>
    <div className="community-app-brand" inert={inert} style={{ "--workspace-monogram": JSON.stringify(brand.monogram) }}>{children}</div>
  </WorkspaceBrand.Provider>;
}

function CommunityAccountSettings(props) {
  const [preferences, change] = useAppearance();
  return <AccountProfileSettings {...props} appearance={<AppearanceSettings preferences={preferences} change={change} />} />;
}

function CommunityHub({ logout, Matchday, account, accountKey, mobile, onReady, onStartupError, active, theme, onTheme, syncTheme, presence }) {
  const crestPress = useCrestPress(() => scrollCommunityPage(false));
  const [identity, setIdentity] = useState(null);
  const [communities, setCommunities] = useState([]);
  const [selected, setSelected] = useState(null);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState("");
  const [panel, setPanel] = useState(() => hasInvitation(new URL(window.location.href)) ? "access" : null);
  const requestId = visibleRequest();
  const invitation = visibleInvite();
  const [initialId, setInitialId] = useState(requestedWorkspace);
  const [resumeId] = useState(() => mobile ? lastCommunity(accountKey) : null);
  const [arrival, setArrival] = useState(null);
  const arrivalRef = useRef(null);
  const roomStage = useRef(null);
  const resumePending = useRef(true);
  const refresh = () => setRevision(value => value + 1);
  const updateArrival = useCallback(next => {
    arrivalRef.current = next;
    setArrival(next);
  }, []);

  const acceptMemberships = useEffectEvent((me, memberships) => {
    setIdentity(me);
    setCommunities(memberships);
    setError("");
    // A membership response can arrive after the user navigates somewhere else.
    const requested = requestedWorkspace();
    const resumed = resumePending.current && !requested &&
      memberships.find(community => community.id === resumeId);
    resumePending.current = false;
    if (resumed) {
      const url = new URL(window.location.href);
      url.searchParams.set("community", resumed.id);
      window.history.replaceState(window.history.state, "", url);
    }
    const active = resumed?.id || (requested === "founding" ? me.foundingCommunityId : requested);
    setSelected(memberships.find(community => community.id === active) || null);
  });

  useEffect(() => {
    const controller = new AbortController();
    let checking = false;
    async function load() {
      if (checking) return;
      checking = true;
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]);
      try {
        // The account read synchronizes founding membership before the directory is queried.
        const me = await communityRequest("/me", { signal });
        const memberships = await communityPages("/directory", signal);
        signal.throwIfAborted();
        acceptMemberships(me, memberships);
      } catch (failure) {
        if (!controller.signal.aborted) setError(signal.aborted || failure.retryable
          ? "Ballers is taking longer to connect. Try again in a moment." : failure.message);
      } finally {
        checking = false;
      }
    }
    void load();
    function check() { if (!document.hidden) void load(); }
    const timer = window.setInterval(check, 20_000);
    window.addEventListener("focus", check);
    window.addEventListener("online", check);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener("focus", check);
      window.removeEventListener("online", check);
    };
  }, [revision]);

  useEffect(() => {
    function restore() {
      const requested = requestedWorkspace();
      const id = requested === "founding" ? identity?.foundingCommunityId : requested;
      if (id && id === selected?.id && !arrivalRef.current) return;
      updateArrival(null);
      resumePending.current = false;
      if (!id) syncTheme();
      setSelected(communities.find(community => community.id === id) || null);
      setPanel(hasInvitation(new URL(window.location.href)) ? "access" : null);
      setInitialId(requested);
    }
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, [communities, identity?.foundingCommunityId, selected?.id, syncTheme, updateArrival]);

  useEffect(() => {
    if (selected) return;
    setBallersTitle(panel === "profile" ? "Account settings" : "Communities");
    return () => setBallersTitle();
  }, [panel, selected]);

  const select = useCallback((community, push = false) => {
    if (!community) syncTheme();
    resumePending.current = false;
    invalidateResources();
    const destination = new URL(window.location.href);
    const resume = community && hasInvitation(destination) && community.id === destination.searchParams.get("community");
    const url = resume ? destination : clearMatchdayRoute(destination);
    url.searchParams.delete("signin");
    if (community) url.searchParams.delete("communities");
    else url.searchParams.set("communities", "1");
    url.searchParams.delete("joinCommunity");
    if (hasInvitation(url)) url.hash = "";
    if (community) url.searchParams.set("community", community.id);
    else url.searchParams.delete("community");
    window.history[push ? "pushState" : "replaceState"](null, "", url);
    window.scrollTo({ top: 0, behavior: "instant" });
    setInitialId(resume ? community.id : null);
    setPanel(null);
    setSelected(community);
  }, [syncTheme]);

  function openPlate(community, layout) {
    if (arrivalRef.current) return;
    if (!mobile && matchMedia("(prefers-reduced-motion: reduce)").matches) return select(community, true);
    if (mobile) {
      updateArrival({ community, mobile: true, phase: "waiting", ready: false });
      select(community, true);
    } else updateArrival({ ...layout, community, phase: "approach", ready: false });
  }

  const advanceArrival = useCallback(phase => {
    const current = arrivalRef.current;
    if (current?.phase !== phase) return;
    if (phase === "approach") {
      updateArrival({ ...current, phase: "cover" });
      select(current.community, true);
    } else if (phase === "cover") {
      updateArrival({ ...current, phase: current.ready ? "exit" : "waiting" });
    } else if (phase === "exit") {
      updateArrival(null);
      requestAnimationFrame(() => document.querySelector(".bl-mobile-home h1, [data-ballers-matchday-hero] h1")?.focus({ preventScroll: true }));
    }
  }, [select, updateArrival]);

  const workspaceReady = useCallback(() => {
    onReady();
    const current = arrivalRef.current;
    if (current && !current.ready && current.phase !== "approach") {
      updateArrival({ ...current, ready: true, phase: current.phase === "waiting" ? "exit" : current.phase });
    }
  }, [onReady, updateArrival]);

  const cancelArrival = useCallback(() => {
    const current = arrivalRef.current;
    if (!current || current.phase === "exit") return;
    if (current.phase === "approach") {
      updateArrival(null);
      requestAnimationFrame(() => current.trigger.focus({ preventScroll: true }));
    } else window.history.back();
  }, [updateArrival]);

  const enteringFounding = (initialId === "founding" || Boolean(resumeId && selected?.id === resumeId)) &&
    selected?.id === identity?.foundingCommunityId;
  const needsProfile = Boolean(identity && !enteringFounding && (!identity.profile.username || !identity.profile.displayName));
  useEffect(() => {
    if (!mobile || !selected || needsProfile || arrival && !arrival.ready) return;
    try { localStorage.setItem(resumeKey(accountKey), selected.id); }
    catch { /* Browsing still works when storage is unavailable. */ }
  }, [accountKey, arrival, mobile, needsProfile, selected]);
  useEffect(() => {
    onStartupError(identity ? "" : error);
    if (identity && (!selected || needsProfile)) onReady(!needsProfile);
  }, [selected, identity, error, needsProfile, onReady, onStartupError]);

  const blocked = identity && !selected && initialId && !hasInvitation(new URL(window.location.href));
  const browsing = Boolean(!blocked && active && identity && !selected && !panel && !arrival && !needsProfile);
  useEffect(() => {
    if (!browsing) return;
    function turnPage(event) {
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      if (event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey ||
        event.target instanceof Element && event.target.closest("input, textarea, select, [contenteditable], [role='dialog']")) return;
      const showFooter = event.key === "ArrowDown";
      if (!showFooter && window.scrollY === 0) return;
      event.preventDefault();
      scrollCommunityPage(showFooter);
    }
    window.addEventListener("keydown", turnPage);
    return () => window.removeEventListener("keydown", turnPage);
  }, [browsing]);

  if (!identity && !error) return null;
  const saveProfile = profile => {
    setIdentity(current => ({ ...current, profile }));
    refresh();
  };
  if (needsProfile) return <PlatformEntry title="Set up your player profile" onClose={logout} closeLabel="Sign out" deferDialog={mobile && !active}>
    <Destination signedIn />
    <p>Your account is ready. Finish your profile to continue.</p>
    <FootballIdentity identity={identity} onSaved={saveProfile} setup />
  </PlatformEntry>;

  if (blocked) return active ? <MembershipRequired key={initialId}
    id={initialId === "founding" ? identity.foundingCommunityId : initialId}
    onReturn={() => select(null)} refresh={refresh} /> : null;

  const roomHandoff = selected && arrival?.mobile ? arrival : null;
  const desktopArrival = arrival && !arrival.mobile && <BallersArrival arrival={arrival} advance={advanceArrival}
    cancel={cancelArrival} theme={theme}
    brand={arrival.community.id === identity?.foundingCommunityId ? foundingBrand : arrival.community.brand} />;
  let workspace = null;
  if (selected && identity) {
    const brand = selected.id === identity.foundingCommunityId ? foundingBrand : {
      ...selected.brand, rating: "Matchday Rating", companion: "Companion", founding: false,
    };
    const canManage = ["admin", "owner"].includes(selected.role);
    workspace = <ActiveWorkspace brand={brand} community={selected} inert={Boolean(arrival) || undefined}>
        <Matchday key={selected.id} onCommunities={() => select(null)} onSignOut={logout}
          onCommunitySettings={canManage ? () => setPanel("membership") : null}
          identity={identity} onProfileSaved={saveProfile} onWorkspaceReady={workspaceReady} />
      {panel === "membership" && <Modal title="Community settings" onClose={() => setPanel(null)}>
        <CommunityAccess community={selected} />
        {!brand.founding && <PreviousSubmissions communityId={selected.id} />}
      </Modal>}
    </ActiveWorkspace>;
  }

  const showPicker = !workspace || roomHandoff;
  const picker = showPicker && <WorkspaceBrand.Provider value={platformBrand}><main className="bl-community-page" data-mobile-picker-page={mobile || undefined} inert={Boolean(arrival) || undefined}>
    <header className="bl-header">
      <div className="bl-header-inner">
        <button type="button" className="bl-wordmark bl-wordmark-button" {...crestPress} aria-label="Top of the community picker">BALLERS<span>.</span></button>
        {mobile ? <>
          <BallersPresence presence={presence} inline />
          <MobilePickerAccount name={identity?.profile.displayName || account?.displayName}
            theme={theme} onTheme={onTheme} onProfile={identity ? () => setPanel("profile") : undefined} onSignOut={logout} />
        </> : <>
          <BallersEntryTheme theme={theme} onTheme={onTheme} />
          <BallersPresence presence={presence} />
          {identity && <>
            <BallersHeaderAction icon="record" label="Create or join a community" dialog onClick={() => setPanel("access")} />
            <BallersHeaderAction icon="profile" label="Account profile settings" dialog onClick={() => setPanel("profile")} />
          </>}
          <BallersHeaderAction icon="signOut" label="Sign out" onClick={logout} />
        </>}
      </div>
    </header>
    <div className="bl-picker-scene" id="ballers-community-arena" tabIndex={-1} data-mobile-room={mobile ? "" : undefined}>
      <BallersArena interactive={!mobile} floorFire={mobile} />
      {error && <p className="bl-picker-error" role="alert">{error} <button type="button" onClick={refresh}>Retry</button></p>}
      {identity && <CommunityPicker communities={communities} active={browsing} theme={theme} onEnter={openPlate}
        arrival={arrival} onAdd={() => setPanel("access")} onFooter={() => scrollCommunityPage(true)} />}
    </div>
    {identity && <>
      <BallersAppFooter theme={theme} onArena={() => scrollCommunityPage(false)} />
      {active && panel === "access" && <Modal title="Create or join a community" showBrand={false}
        className="bl-access-dialog" onClose={() => hasInvitation(new URL(window.location.href)) ? select(null) : setPanel(null)}>
        <CommunityMembership identity={identity} requestId={requestId} invitation={invitation} refresh={refresh} enter={select} />
      </Modal>}
      {panel === "profile" && <CommunityAccountSettings account={account} identity={identity} onProfileSaved={saveProfile}
        onClose={() => { syncTheme(); setPanel(null); }} />}
    </>}
  </main></WorkspaceBrand.Provider>;

  return <>
    {(mobile || roomHandoff) && showPicker ? <div className="bl-mobile-room-stage" ref={roomStage} data-room-phase={roomHandoff ? arrival.phase : undefined}>
      {picker}
      {roomHandoff && <MobileCommunityHandoff name={arrival.community.brand.name} phase={arrival.phase}
        room={roomStage} advance={advanceArrival} cancel={cancelArrival} />}
    </div> : picker}
    {workspace}
    {desktopArrival}
  </>;
}

function needsSignIn() {
  const url = new URL(window.location.href);
  return Boolean(
    hasInvitation(url) || url.searchParams.has("signin") || (auth && isSignInWithEmailLink(auth, url.href)) ||
    accountRoutes.some(key => url.searchParams.has(key))
  );
}

export default function CommunityPortal({ Matchday }) {
  const mobile = useBallersMobile();
  const [theme, setTheme] = useState(() => readEntryTheme(mobile));
  const syncTheme = useCallback(() => setTheme(readEntryTheme(mobile)), [mobile]);
  useLayoutEffect(() => {
    applyEntryTheme(theme);
    return () => { delete document.documentElement.dataset.ballersEntryTheme; };
  }, [theme]);

  function changeTheme(next) {
    saveEntryTheme(next);
    setTheme(next);
  }
  const [accountAttempt, setAccountAttempt] = useState(0);
  const [startupError, setStartupError] = useState("");
  const [readyAccount, setReadyAccount] = useState(null);
  const [badInvite, setBadInvite] = useState(() => invalidInvitation(new URL(window.location.href)));
  const [signInOpen, setSignInOpen] = useState(needsSignIn);
  const [standalone, setStandalone] = useState(needsSignIn);
  const [session, setSession] = useState(null);
  const [verificationSentTo, setVerificationSentTo] = useState(null);
  const [sendingVerification, setSendingVerification] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [shown, setShown] = useState(null);
  const openButton = useRef(null);
  const authTrigger = useRef(null);

  useEffect(() => {
    if (!auth || testMode) return;
    let active = true;
    const timeout = window.setTimeout(() => {
      if (active) setSession({ error: "Ballers couldn’t verify your session. Check your connection and retry." });
    }, 20000);
    const unsubscribe = onIdTokenChanged(auth, value => {
      window.clearTimeout(timeout);
      if (!active) return;
      invalidateResources();
      if (value && isSignInWithEmailLink(auth, window.location.href)) {
        window.history.replaceState(null, "", entryUrl());
      }
      setSession({ user: value });
      if (value) {
        setSignInOpen(false);
        if (window.history.state?.entrySteps || window.history.state?.ballersEntry) {
          window.history.replaceState(null, "", window.location.href);
        }
      }
      else {
        setReadyAccount(null);
        setStartupError("");
        setShown("landing");
      }
    }, () => {
      window.clearTimeout(timeout);
      if (active) setSession({ error: "Sign-in could not load. Try again to reconnect." });
    });
    // The auth observer waits for Firebase's initial redirect and persisted session.
    void getRedirectResult(auth).catch(() => {
      if (active && !auth.currentUser) {
        setSignInOpen(true);
        setError("Sign-in was interrupted. Try again.");
      }
    });
    return () => { active = false; window.clearTimeout(timeout); unsubscribe(); };
  }, []);

  async function login() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      try { await signInWithPopup(auth, googleProvider); }
      catch (failure) {
        if (!redirectErrors.has(failure?.code)) throw failure;
        await signInWithRedirect(auth, googleProvider);
      }
    }
    catch (failure) {
      setError(["auth/popup-closed-by-user", "auth/cancelled-popup-request"].includes(failure?.code)
        ? "Google sign-in was cancelled. Choose a method to try again."
        : failure?.code === "auth/network-request-failed" ? "Check your connection and try again."
        : "Google sign-in was interrupted. Try again.");
    }
    finally { setBusy(false); }
  }

  async function logout() {
    syncTheme();
    try {
      if (testIdentity) {
        const url = new URL(window.location.href);
        url.searchParams.set("e2eRole", "guest");
        window.location.assign(url);
      } else {
        await signOut(auth);
        if (unverifiedUser) { setSignInOpen(true); setStandalone(true); }
        setReadyAccount(null);
        setVerificationSentTo(null);
      }
    } catch { setError("Sign-out was interrupted. Try again."); }
  }

  const sessionReady = testMode || !auth || Boolean(session && !session.error);
  const user = sessionReady ? session?.user : null;
  const unverifiedUser = user && !user.emailVerified ? user : null;
  const accountKey = (user?.emailVerified ? user.uid : null) || (testIdentity ? "test-account" : null);
  const completeVerification = useCallback(verified => {
    if (auth?.currentUser?.uid === verified.uid && verified.emailVerified) {
      setSession(current => current?.user?.uid === verified.uid ? { ...current, user: verified } : current);
    }
  }, []);
  useEffect(() => {
    if (!unverifiedUser) return;
    async function refreshVerification() {
      try {
        await reload(unverifiedUser);
        if (!unverifiedUser.emailVerified) return;
        await getIdToken(unverifiedUser, true);
        completeVerification(unverifiedUser);
      } catch { /* The verification screen still allows retry or sign-out. */ }
    }
    void refreshVerification();
    window.addEventListener("focus", refreshVerification);
    return () => window.removeEventListener("focus", refreshVerification);
  }, [unverifiedUser, completeVerification]);
  const showHub = Boolean(accountKey);
  const accountReady = showHub && readyAccount?.key === accountKey;
  const presence = useBallersPresence(accountReady, accountKey);
  const onHubReady = useCallback((arena = false) => setReadyAccount(current =>
    current?.key === accountKey && current.arena === arena ? current : { key: accountKey, arena }), [accountKey]);
  const showLanding = sessionReady && !accountKey && !unverifiedUser;
  const standaloneEntry = standalone && signInOpen;
  const preview = useBallersPreview(showLanding && !standaloneEntry);
  const scene = accountKey ? "account:" + accountKey
    : unverifiedUser ? "verify:" + unverifiedUser.uid : showLanding ? "landing" : "session";
  const destinationReady = accountReady || Boolean(unverifiedUser);
  const painted = useBallersScenePaint(mobile && destinationReady ? scene : null);
  const ready = destinationReady && (!mobile || painted);
  const progress = ready ? 100 : sessionReady ? 58 : 24;
  const showLaunch = !showLanding && !unverifiedUser && shown !== scene;
  useLayoutEffect(() => {
    if (showLanding || unverifiedUser) document.getElementById("bl-first-frame")?.remove();
  }, [showLanding, unverifiedUser]);
  const launchError = session?.error || startupError;
  const interactive = !showLaunch || (mobile && ready && !launchError);
  const finishLaunch = useCallback(() => {
    if (ready && !launchError) setShown(scene);
  }, [ready, launchError, scene]);

  function retryLaunch() {
    if (!sessionReady) {
      window.location.reload();
      return;
    }
    setError("");
    setStartupError("");
    setAccountAttempt(value => value + 1);
  }

  function openSignIn(event, destination) {
    authTrigger.current = event.nativeEvent?.submitter || event.currentTarget;
    const url = destination || new URL(window.location.href);
    if (!destination) {
      url.searchParams.set("communities", "1");
      url.hash = "";
    }
    window.history.pushState({ ballersEntry: true }, "", url);
    setError("");
    setBadInvite(false);
    setStandalone(false);
    setShown("landing");
    setSignInOpen(true);
  }

  function returnFocus() {
    window.requestAnimationFrame(() => {
      const target = authTrigger.current?.isConnected ? authTrigger.current : openButton.current;
      target?.focus({ preventScroll: true });
    });
  }

  useEffect(() => {
    if (!showLanding) return;
    function restore() {
      const open = needsSignIn();
      setBadInvite(invalidInvitation(new URL(window.location.href)));
      setSignInOpen(open);
      setError("");
      if (!open && signInOpen) returnFocus();
    }
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, [showLanding, signInOpen]);

  function closeSignIn() {
    const state = window.history.state;
    if (!standalone && state?.ballersEntry) {
      window.history.go(-1 - (state.entrySteps || 0));
      return;
    }
    const home = new URL("/", window.location.origin);
    if (testMode) home.searchParams.set("e2eRole", "guest");
    window.history.replaceState(null, "", home);
    setSignInOpen(false);
    setError("");
    returnFocus();
  }
  useEffect(() => {
    if (!accountKey) setBallersTitle(unverifiedUser ? "Verify your email" : signInOpen ? "Sign in" : undefined);
  }, [accountKey, signInOpen, unverifiedUser]);

  return <>
    <BallersFullscreen />
    {showLanding && <div inert={signInOpen || undefined}>
      {!standaloneEntry && <BallersLanding preview={preview} onOpen={openSignIn} openButtonRef={openButton}
        theme={theme} onTheme={changeTheme} />}
    </div>}
    {showHub && <div data-mobile-reveal-target={mobile ? "" : undefined} inert={!interactive || undefined}>
      {!showLaunch && <BallersAtmosphere />}
      <CommunityHub key={`${accountKey}:${accountAttempt}`} logout={logout} active={interactive}
        Matchday={Matchday} account={user} accountKey={accountKey} mobile={mobile}
        onReady={onHubReady} onStartupError={setStartupError} theme={theme} onTheme={changeTheme} syncTheme={syncTheme} presence={presence} />
      {error && <p role="alert">{error}</p>}
    </div>}
    {showLaunch && <BallersLaunch ready={ready} progress={progress} warm={Boolean(shown)} mobile={mobile} onComplete={finishLaunch}
      fallbackArena={Boolean(accountKey && !readyAccount?.arena)}
      status={!sessionReady ? "Checking your Ballers session…"
        : accountKey ? "Loading your Matchday access…" : "Preparing your account verification…"}
      error={launchError && (error || launchError)} onRetry={retryLaunch} onSignOut={showHub ? logout : undefined} />}
    {(mobile || !showLaunch) && unverifiedUser && <VerifyBallersEmail key={unverifiedUser.uid} user={unverifiedUser}
      sending={sendingVerification} sent={verificationSentTo === unverifiedUser.uid} onVerified={completeVerification} onSignOut={logout} deferDialog={showLaunch} />}
    {showLanding && signInOpen && badInvite && <PlatformEntry title="Check your invite" onClose={closeSignIn}>
      <p>This link is incomplete. Paste the full invitation or ask for a new one.</p>
      <InviteForm onOpen={(_, destination) => {
        window.history.replaceState(null, "", destination);
        setBadInvite(false);
      }} />
    </PlatformEntry>}
    {showLanding && signInOpen && !badInvite && <CommunitySignIn busy={busy} error={error}
      standalone={standalone} clearError={() => setError("")} onGoogle={login} onClose={closeSignIn}
      onSendingVerification={setSendingVerification} onVerificationSent={setVerificationSentTo} />}
  </>;
}
