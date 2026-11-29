import { useCallback, useEffect, useLayoutEffect, useState } from "react";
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
import { StartupScreen, WelcomeScreen } from "../../components/StartupExperience";
import { WorkspaceBrand, foundingBrand, platformBrand } from "./WorkspaceBrand.jsx";
import { communityPages, communityRequest, invitationFromUrl, validCommunityCode } from "./communityApi";
import "./communities.css";

const testIdentity = import.meta.env.VITE_E2E_TEST_AUTH_SECRET &&
  new URLSearchParams(window.location.search).get("e2eRole") !== "guest";
const redirectErrors = new Set(["auth/popup-blocked", "auth/popup-timeout",
  "auth/operation-not-supported-in-this-environment", "auth/cancelled-popup-request"]);

function initialTheme() {
  try { return localStorage.getItem("gg-theme") === "golden" ? "golden" : "dark"; }
  catch { return "dark"; }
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
  return validCommunityCode(id) ? id : (params.has("tab") || params.has("view") ? "founding" : null);
}

function ActiveWorkspace({ brand, community, children }) {
  useLayoutEffect(() => {
    setMatchdayWorkspace(brand.founding ? null : community.id);
    return () => { setMatchdayWorkspace(null); };
  }, [brand.founding, community.id]);
  return <WorkspaceBrand.Provider value={brand}>
    <div className="community-app-brand" style={{ "--workspace-monogram": JSON.stringify(brand.monogram) }}>{children}</div>
  </WorkspaceBrand.Provider>;
}

function CommunityHeader({ title, theme, setTheme, actions }) {
  return <header className="topbar community-topbar">
    <div><span className="ballers-wordmark">ballers.</span><h1>{title}</h1></div>
    <div className="community-actions">
      <div className="gg-theme" role="group" aria-label="Theme">
        <button type="button" aria-pressed={theme === "dark"} onClick={() => setTheme("dark")}>Dark</button>
        <button type="button" aria-pressed={theme === "golden"} onClick={() => setTheme("golden")}>Gold</button>
      </div>
      {actions}
    </div>
  </header>;
}

function CommunityHub({ theme, setTheme, logout, Matchday, account }) {
  const [identity, setIdentity] = useState(null);
  const [communities, setCommunities] = useState([]);
  const [selected, setSelected] = useState(null);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState("");
  const [panel, setPanel] = useState(null);
  const [requestId] = useState(visibleRequest);
  const [invitation] = useState(visibleInvite);
  const [initialId, setInitialId] = useState(requestedWorkspace);
  const refresh = () => setRevision(value => value + 1);

  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal };
    let checking = false;
    async function load() {
      if (checking) return;
      checking = true;
      try {
        const me = await communityRequest("/me", options);
        const memberships = await communityPages("/directory", controller.signal);
        if (controller.signal.aborted) return;
        setIdentity(me);
        setCommunities(memberships);
        setError("");
        setSelected(current => {
          const active = current?.id || (initialId === "founding" ? me.foundingCommunityId : initialId);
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
  }, [revision, initialId]);

  useEffect(() => {
    function restore() {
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
    if (icon) icon.href = "/ballers.svg";
    return () => setBallersTitle();
  }, [panel, selected]);

  function select(community) {
    invalidateResources();
    const url = new URL(window.location.href);
    url.searchParams.delete("tab");
    url.searchParams.delete("view");
    url.searchParams.delete("match");
    url.searchParams.delete("joinCommunity");
    if (url.hash.startsWith("#invite=")) url.hash = "";
    if (community) url.searchParams.set("community", community.id);
    else url.searchParams.delete("community");
    window.history.replaceState(null, "", url);
    window.scrollTo(0, 0);
    setInitialId(null);
    setPanel(null);
    setSelected(community);
    setTheme(initialTheme());
  }

  const saveProfile = profile => setIdentity(current => ({ ...current, profile }));
  if (identity && (!identity.profile.username || !identity.profile.displayName)) return <PlatformEntry title="Set up your player profile" onClose={logout} closeLabel="Sign out">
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
          identity={identity} onProfileSaved={saveProfile} />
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
    <CommunityHeader title="Communities" theme={theme} setTheme={setTheme} actions={actions} />
    {error && <p className="card community-panel" role="alert">{error} <button type="button" onClick={refresh}>Retry</button></p>}
    {!identity && !error && <p role="status">Loading your communities…</p>}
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
      {panel === "profile" && <AccountProfileSettings account={account} identity={identity} onProfileSaved={saveProfile}
        theme={theme} onTheme={setTheme} onClose={() => setPanel(null)} />}
    </>}
  </main></WorkspaceBrand.Provider>;
}

export default function CommunityPortal({ Matchday }) {
  const [theme, setTheme] = useState(initialTheme);
  const [stage, setStage] = useState(() => auth && isSignInWithEmailLink(auth, window.location.href) ? "access" : "loading");
  const loaded = useCallback(() => setStage("intro"), []);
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
      setLoading(false);
    }, () => {
      setError("Sign-in could not load. Refresh and try again.");
      setLoading(false);
    });
    void getRedirectResult(auth).then(result => {
      if (active && result?.user) setStage("access");
    }).catch(() => {
      if (active) {
        setError("Sign-in was interrupted. Try again.");
        setStage("access");
      }
    });
    return () => { active = false; unsubscribe(); };
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem("gg-theme", theme); } catch { /* Session-only preference. */ }
  }, [theme]);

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
        setStage("intro");
      }
    } catch { setError("Sign-out was interrupted. Try again."); }
  }

  if (stage === "loading") return <StartupScreen authLoading={loading && !testIdentity} onComplete={loaded} brand={platformBrand} />;
  if (stage === "intro") return <WelcomeScreen brand={platformBrand} onEnter={() => setStage("access")} />;
  if (stage === "guest") return <WorkspaceBrand.Provider value={foundingBrand}>
    <Matchday onGuestSignIn={() => setStage("access")} />
  </WorkspaceBrand.Provider>;
  if (user || testIdentity) return <>
    <CommunityHub key={user?.uid || "test-account"} theme={theme} setTheme={setTheme} logout={logout} Matchday={Matchday} account={user} />
    {error && <p role="alert">{error}</p>}
  </>;

  return <CommunitySignIn busy={busy} loading={loading} error={error} invited={Boolean(visibleRequest() || visibleInvite())}
    onGoogle={login} onGuest={() => setStage("guest")} onClose={() => setStage("intro")} />;
}
