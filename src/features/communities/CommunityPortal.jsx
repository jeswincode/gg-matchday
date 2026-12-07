import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { getRedirectResult, isSignInWithEmailLink, onAuthStateChanged, signInWithPopup, signInWithRedirect, signOut } from "firebase/auth";
import { auth, googleProvider } from "../../firebase";
import { invalidateResources, setMatchdayWorkspace } from "../../lib/api";
import { setBallersTitle } from "../../lib/ballersTitle";
import CommunityAccess from "./CommunityAccess";
import CommunityMembership from "./CommunityMembership";
import CommunitySignIn, { PlatformEntry } from "./CommunitySignIn";
import FootballIdentity from "./FootballIdentity";
import AccountProfileSettings from "../players/AccountProfileSettings";
import PreviousSubmissions from "./PreviousSubmissions";
import Modal from "../../components/Modal";
import { clearMatchdayRoute } from "../../lib/matchdayRoutes";
import { foundingCommunityId } from "../../../shared/foundingCommunity.js";
import { AppearanceSettings } from "../matchday/MatchdayShell";
import { useAppearance } from "../matchday/appearance";
import useBallersMobile from "../ballers/useBallersMobile";
import { WorkspaceBrand, foundingBrand, platformBrand } from "./WorkspaceBrand.jsx";
import { communityPages, communityRequest, invitationFromUrl, validCommunityCode } from "./communityApi";
import "./communities.css";

const testIdentity = import.meta.env.VITE_E2E_TEST_AUTH_SECRET &&
  new URLSearchParams(window.location.search).get("e2eRole") !== "guest";
const redirectErrors = new Set(["auth/popup-blocked", "auth/popup-timeout",
  "auth/operation-not-supported-in-this-environment", "auth/cancelled-popup-request"]);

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
  return validCommunityCode(id) ? id : (params.has("communities") || visibleRequest() || visibleInvite() ? null : "founding");
}

function ActiveWorkspace({ brand, community, publicOnly, children }) {
  const workspaceId = community?.id;
  useLayoutEffect(() => {
    setMatchdayWorkspace(brand.founding ? null : workspaceId, publicOnly);
    return () => { setMatchdayWorkspace(null); };
  }, [brand.founding, publicOnly, workspaceId]);
  return <WorkspaceBrand.Provider value={brand}>
    <div className="community-app-brand" style={{ "--workspace-monogram": JSON.stringify(brand.monogram) }}>{children}</div>
  </WorkspaceBrand.Provider>;
}

function CommunityHeader({ title, actions }) {
  return <header className="topbar community-topbar">
    <div><span className="ballers-wordmark">Ballers</span><h1>{title}</h1></div>
    <div className="community-actions">{actions}</div>
  </header>;
}

function CommunityAccountSettings(props) {
  const [preferences, change] = useAppearance();
  return <AccountProfileSettings {...props} appearance={<AppearanceSettings preferences={preferences} change={change} />} />;
}

function CommunityHub({ logout, Matchday, account, onReady, mobile }) {
  const [identity, setIdentity] = useState(null);
  const [communities, setCommunities] = useState([]);
  const [selected, setSelected] = useState(null);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState("");
  const [panel, setPanel] = useState(null);
  const [requestId] = useState(visibleRequest);
  const [invitation] = useState(visibleInvite);
  const [initialId, setInitialId] = useState(requestedWorkspace);
  const selectionVersion = useRef(0);
  const choseInitialWorkspace = useRef(false);
  const refresh = () => setRevision(value => value + 1);

  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal };
    let checking = false;
    async function load() {
      if (checking) return;
      checking = true;
      const version = selectionVersion.current;
      try {
        const me = await communityRequest("/me", options);
        const memberships = await communityPages("/directory", controller.signal);
        if (controller.signal.aborted) return;
        setIdentity(me);
        setCommunities(memberships);
        setError("");
        const boot = mobile && !choseInitialWorkspace.current && Boolean(me.profile.username && me.profile.displayName);
        if (boot) choseInitialWorkspace.current = true;
        const defaultId = boot && !requestId && !invitation && !initialId && memberships.length === 1 ? memberships[0].id : null;
        if (defaultId && selectionVersion.current === version) {
          const url = new URL(window.location.href);
          url.searchParams.set("community", defaultId);
          window.history.replaceState(null, "", url);
        }
        setSelected(current => {
          if (selectionVersion.current !== version) return current;
          const active = current?.id || (initialId === "founding" ? me.foundingCommunityId : initialId) || defaultId;
          return memberships.find(community => community.id === active) || null;
        });
      } catch (failure) {
        if (!controller.signal.aborted) setError(failure.message);
      } finally {
        checking = false;
      }
    }
    void load();
    function check() { if (!document.hidden) void load(); }
    const timer = window.setInterval(check, 20_000);
    window.addEventListener("focus", check);
    return () => { controller.abort(); window.clearInterval(timer); window.removeEventListener("focus", check); };
  }, [revision, initialId, requestId, invitation, mobile]);

  useEffect(() => {
    function restore() {
      selectionVersion.current += 1;
      const requested = requestedWorkspace();
      const id = requested === "founding" ? identity?.foundingCommunityId : requested;
      setSelected(communities.find(community => community.id === id) || null);
      setPanel(null);
      setInitialId(requested);
    }
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, [communities, identity?.foundingCommunityId]);

  useEffect(() => {
    if (selected) return;
    setBallersTitle(panel === "profile" ? "Account settings" : "Communities");
    const icon = document.getElementById("gg-favicon");
    if (icon) icon.href = "/ballers-mark.png";
    return () => setBallersTitle();
  }, [panel, selected]);

  function select(community) {
    choseInitialWorkspace.current = true;
    selectionVersion.current += 1;
    invalidateResources();
    const url = clearMatchdayRoute(new URL(window.location.href));
    if (community) url.searchParams.delete("communities");
    else url.searchParams.set("communities", "1");
    url.searchParams.delete("joinCommunity");
    if (url.hash.startsWith("#invite=")) url.hash = "";
    if (community) url.searchParams.set("community", community.id);
    else url.searchParams.delete("community");
    window.history.replaceState(null, "", url);
    window.scrollTo(0, 0);
    setInitialId(null);
    setPanel(null);
    setSelected(community);
  }

  useEffect(() => {
    if ((!mobile || !selected) && (identity || error)) onReady();
  }, [selected, identity, error, onReady, mobile]);

  if (!identity && !error) return null;
  const saveProfile = profile => {
    setIdentity(current => ({ ...current, profile }));
    if (mobile && !choseInitialWorkspace.current) refresh();
  };
  if (identity && initialId === "founding" && !selected) return <ActiveWorkspace brand={foundingBrand} publicOnly>
    <Matchday publicOnly onCommunities={() => select(null)} onSignOut={logout} identity={identity}
      onProfileSaved={saveProfile} />
  </ActiveWorkspace>;
  const enteringFounding = initialId === "founding" && selected?.id === identity?.foundingCommunityId;
  if (identity && !enteringFounding && (!identity.profile.username || !identity.profile.displayName)) return <PlatformEntry title="Set up your player profile" onClose={logout} closeLabel="Sign out">
    <FootballIdentity identity={identity} onSaved={saveProfile} setup />
  </PlatformEntry>;

  if (selected && identity) {
    const brand = selected.id === identity.foundingCommunityId ? foundingBrand : {
      ...selected.brand, rating: "Matchday Rating", companion: "Companion", founding: false,
    };
    const canManage = ["admin", "owner"].includes(selected.role);
    return <ActiveWorkspace brand={brand} community={selected}>
        <Matchday key={selected.id} onCommunities={() => select(null)} onSignOut={logout}
          onCommunitySettings={canManage ? () => setPanel("membership") : null}
          identity={identity} onProfileSaved={saveProfile} onWorkspaceReady={mobile ? onReady : undefined} />
      {panel === "membership" && <Modal title="Community settings" onClose={() => setPanel(null)}>
        <CommunityAccess community={selected} />
        {!brand.founding && <PreviousSubmissions communityId={selected.id} />}
      </Modal>}
    </ActiveWorkspace>;
  }

  const actions = <>
    {identity && <button className="secondary-button" type="button" onClick={() => setPanel("profile")}>Account profile settings</button>}
    <button className="secondary-button" type="button" onClick={logout}>Sign out</button>
  </>;
  return <WorkspaceBrand.Provider value={platformBrand}><main className="app community-shell">
    <CommunityHeader title="Communities" actions={actions} />
    {error && <p className="card community-panel" role="alert">{error} <button type="button" onClick={refresh}>Retry</button></p>}
    {identity && <>
      <section className="home-hero community-hero ballers-community-hero">
        <h2>{communities.length ? "Choose your community" : "Start with your community"}</h2>
      </section>
      <div className="ballers-community-layout" data-invited={Boolean(requestId || invitation)}>
        <section className="card community-panel ballers-community-directory" aria-label="Your communities">
          <h2>Your communities</h2>
          {communities.length ? <ul className="ballers-community-list">
            {communities.map(community => <li key={community.id}>
              <button type="button" className="ballers-community-open" aria-label={"Open " + community.brand.name}
                onClick={() => select(community)}>
                <span className="community-crest" aria-hidden="true">{community.brand.monogram}</span>
                <span className="community-card-name"><strong>{community.brand.name}</strong><small>{community.role}</small></span>
                <span aria-hidden="true">→</span>
              </button>
            </li>)}
          </ul> : <p className="muted">Create a community for your group or join one with an invitation.</p>}
        </section>
        <CommunityMembership identity={identity} requestId={requestId} invitation={invitation} refresh={refresh} enter={select} />
      </div>
      {panel === "profile" && <CommunityAccountSettings account={account} identity={identity} onProfileSaved={saveProfile}
        onClose={() => setPanel(null)} />}
    </>}
  </main></WorkspaceBrand.Provider>;
}

export default function CommunityPortal({ Matchday }) {
  const mobile = useBallersMobile();
  const [readyAccount, setReadyAccount] = useState(null);
  const [signInOpen, setSignInOpen] = useState(() => Boolean(auth && isSignInWithEmailLink(auth, window.location.href)));
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(auth));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!auth || testIdentity) return;
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, value => {
      invalidateResources();
      setUser(value);
      if (value) { setSignInOpen(false); }
      setLoading(false);
    }, () => {
      setError("Sign-in could not load. Refresh and try again.");
      setLoading(false);
    });
    void getRedirectResult(auth).then(result => {
      if (active && result?.user) setSignInOpen(false);
    }).catch(() => {
      if (active) {
        setError("Sign-in was interrupted. Try again.");
      }
    });
    return () => { active = false; unsubscribe(); };
  }, []);

  async function login() {
    setBusy(true);
    setError("");
    try {
      try { await signInWithPopup(auth, googleProvider); }
      catch (failure) {
        if (!redirectErrors.has(failure?.code)) throw failure;
        await signInWithRedirect(auth, googleProvider);
      }
    }
    catch { setError("Sign-in was interrupted. Try again."); }
    finally { setBusy(false); }
  }

  async function logout() {
    try {
      if (testIdentity) {
        const url = new URL(window.location.href);
        url.searchParams.set("e2eRole", "guest");
        window.location.assign(url);
      } else {
        await signOut(auth);
        setReadyAccount(null);
      }
    } catch { setError("Sign-out was interrupted. Try again."); }
  }

  const accountKey = user?.uid || (testIdentity ? "test-account" : null);
  const showHub = Boolean(accountKey);
  const onHubReady = useCallback(() => setReadyAccount(accountKey), [accountKey]);
  const requested = requestedWorkspace();
  const publicEntry = requested === "founding" && !visibleRequest() && !visibleInvite();
  const showGuest = !showHub && publicEntry;
  const showSignIn = !showHub && (signInOpen || !publicEntry);
  function browsePublic() {
    setSignInOpen(false);
    if (publicEntry) return;
    const url = clearMatchdayRoute(new URL(window.location.href));
    for (const key of ["community", "joinCommunity", "communities"]) url.searchParams.delete(key);
    if (url.hash.startsWith("#invite=")) url.hash = "";
    window.location.assign(url);
  }
  return <>
    {showGuest && <div inert={showSignIn || undefined}><WorkspaceBrand.Provider value={foundingBrand}>
      <Matchday onGuestSignIn={() => setSignInOpen(true)} signingInOverlay={signInOpen} />
    </WorkspaceBrand.Provider></div>}
    {showHub && <>
      <CommunityHub key={accountKey} logout={logout} mobile={mobile}
        Matchday={Matchday} account={user} onReady={onHubReady} />
      {readyAccount !== accountKey && <p className="mc-portal-status" role="status">Opening your community…</p>}
      {error && <p role="alert">{error}</p>}
    </>}
    {showSignIn && <CommunitySignIn busy={busy} loading={loading} error={error} invited={Boolean(visibleRequest() || visibleInvite())}
      onGoogle={login} onGuest={browsePublic} onClose={browsePublic} compact={showGuest} />}
  </>;
}
