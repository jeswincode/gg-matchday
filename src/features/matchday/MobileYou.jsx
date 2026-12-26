import { ActionRow as Row, BackBar } from "../ballers/MobileUI";
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { useLiveRevision } from "../../lib/liveData";
import { chatStorage, hasUnreadChat } from "./chatReadState";
import Modal from "../../components/Modal";
import useResource from "../../components/useResource";
import PlayerSeasonSnapshot from "../players/PlayerSeasonSnapshot";
import { useWorkspaceBrand } from "../communities/WorkspaceBrand";
import { readEntryTheme } from "../ballers/entryAppearance";
import { supportsBallersPassword } from "../communities/ballersPassword";
import BallersIcon from "../ballers/BallersIcon";
import MobileWrapped from "../wrapped/MobileWrapped";
import { seasonYear } from "../../../shared/seasonCalendar";
import "./mobile-you.css";

function ActionRow({ children, returnable, detail, trailing, ...props }) {
  return <Row className="bl-you-row" data-mobile-you-return={returnable ? "" : undefined} {...props}>
    <span className="bl-you-row-copy">{children}{detail && <small>{detail}</small>}</span>{trailing}
  </Row>;
}

function ToggleRow({ children, label, value, onChange }) {
  return <label className="bl-you-row">
    <span>{children}</span><input type="checkbox" role="switch" aria-label={label} checked={value}
      onChange={event => onChange(event.target.checked)} />
  </label>;
}

function YouSettings({ preferences, change, account, identity, canCustomize, linked, onOpenDetails, onEditPlayer, canEdit, opening, error, onSignOut }) {
  return <div className="bl-you-content">
    <section className="bl-you-section" aria-labelledby="bl-you-appearance">
      <h2 id="bl-you-appearance">Appearance</h2>
      <div className="bl-you-rows">
        <label className="bl-you-row">Theme <select value={preferences.mode} onChange={event => change("mode", event.target.value)}>
          <option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option>
        </select></label>
        <div className="bl-kits" role="group" aria-label="Ballers theme">
          {["Floodlights", "Club Gold"].map((name, index) => <button key={name} type="button"
            aria-label={name} aria-pressed={(readEntryTheme(true) === "gold") === Boolean(index)} onClick={() => change("gold", Boolean(index))}>
            <img alt="" src={index ? "/floodlights/voxel-floodlit-pitch-gold.webp" : "/floodlights/voxel-floodlit-pitch-dark.webp"} />
            <span>{name}</span>
          </button>)}
        </div>
        <ToggleRow value={preferences.gaffer !== false} onChange={value => change("gaffer", value)}>Show Home illustration</ToggleRow>
        <ToggleRow label="Show GG Companion when signed in" value={preferences.companion !== false}
          onChange={value => change("companion", value)}>Show GG Companion</ToggleRow>
        {canCustomize && preferences.companion !== false && <ToggleRow value={Boolean(preferences.pipDocked)}
          onChange={value => change("pipDocked", value)}>Dock Pip</ToggleRow>}
        {canCustomize && <ActionRow id="bl-you-companion" onClick={event => onOpenDetails("companion", event)}>Companion appearance</ActionRow>}
      </div>
    </section>
    <section className="bl-you-section" aria-labelledby="bl-you-account-heading">
      <h2 id="bl-you-account-heading">Account &amp; sign-in</h2>
      <div className="bl-you-rows">
        <ActionRow id="bl-you-account-info" onClick={event => onOpenDetails("account", event)}>Account information</ActionRow>
        {identity && <ActionRow id="bl-you-edit-profile" onClick={event => onOpenDetails("football", event)}>Edit football profile</ActionRow>}
        {linked && <ActionRow id="bl-you-edit-player" returnable disabled={opening} onClick={onEditPlayer}>
          {canEdit ? "Edit player profile" : "Request profile edit"}
        </ActionRow>}
        {identity && supportsBallersPassword(account) && <ActionRow id="bl-you-sign-in" onClick={event => onOpenDetails("signin", event)}>Sign-in</ActionRow>}
      </div>
      {error && <p role="alert">{error}</p>}
    </section>
    <section className="bl-you-section" aria-labelledby="bl-you-help">
      <h2 id="bl-you-help">Help</h2>
      <p>Contact your club or community organizer for membership and recording access.</p>
    </section>
    <div className="bl-you-sign-out">
      <button className="bl-you-row" type="button" onClick={onSignOut}>Sign out</button>
    </div>
  </div>;
}

function subscribeToNotificationBadge(callback) {
  const observer = new MutationObserver(callback);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-notifications-unread"] });
  return () => observer.disconnect();
}
const notificationBadge = () => document.documentElement.dataset.notificationsUnread === "true";

function useInboxBadges(session) {
  const revision = useLiveRevision("chat");
  const [refresh, setRefresh] = useState(0);
  const notice = useSyncExternalStore(subscribeToNotificationBadge, notificationBadge);
  const { data, error } = useResource(session?.get("account") ? "/chat" : null, revision + refresh);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const update = () => {
      if (!document.hidden) { setRefresh(value => value + 1); setNow(Date.now()); }
    };
    const syncRead = event => { if (!event.key || event.key.startsWith("ballers-chat-read:")) update(); };
    document.addEventListener("visibilitychange", update);
    window.addEventListener("online", update);
    window.addEventListener("storage", syncRead);
    return () => {
      document.removeEventListener("visibilitychange", update);
      window.removeEventListener("online", update);
      window.removeEventListener("storage", syncRead);
    };
  }, []);
  const expiry = Math.min(...(Array.isArray(data?.messages) ? data.messages : [])
    .map(entry => Number(entry.expiresAt)).filter(value => Number.isFinite(value) && value > now));
  useEffect(() => {
    if (!Number.isFinite(expiry)) return;
    const timer = setTimeout(() => setNow(Date.now()), Math.max(1, expiry - Date.now()));
    return () => clearTimeout(timer);
  }, [expiry]);
  return { chat: !error && hasUnreadChat(session, data?.messages, now, chatStorage()), notice };
}

function UnreadBadge({ id, label }) {
  return <span id={id} className="bl-you-unread-dot" aria-label={label} role="img" />;
}

function PassFace({ account, identity, brand, playerId, accountLoading, companion, name, initials, decoration = false, onPreview, preview = false, children }) {
  const linkState = playerId ? "Linked to " + brand.name : accountLoading ? "Checking player link…"
    : brand.founding && identity?.linkNeedsReview ? "Player link · awaiting review" : "No linked player";
  return <div className="bl-player-pass" data-linked={playerId ? "" : undefined} data-pass-companion={companion || undefined} data-pass-preview={preview || undefined}>
    <div className="bl-pass-cap">
      <b className="bl-night-wordmark">BALLERS<span>.</span></b>
      <span className="bl-pass-label"><i className="bl-pass-mark" aria-hidden="true" /> Ballers pass</span>
    </div>
    <div className="bl-pass-face">
      <div className="bl-you-identity">
        {account?.photoURL ? <img src={account.photoURL} alt="" referrerPolicy="no-referrer" /> : <span aria-hidden="true">{initials}</span>}
        <div className="bl-pass-identity-copy">
          <small className="bl-pass-eyebrow">{playerId ? "Player identity" : "Ballers identity"}</small>
          <strong>{name}</strong>
          {identity?.profile?.username && <p className="bl-you-ballers-id" aria-label={decoration ? undefined : "Ballers ID"}>@{identity.profile.username}</p>}
          <p className="bl-pass-link-state" data-linked={playerId ? "" : undefined}><i aria-hidden="true" />{linkState}</p>
          {!playerId && <p className="bl-pass-community-name">{brand.name}</p>}
        </div>
      </div>
      {companion && !preview && <span className="bl-pass-perch" data-companion-surface={decoration ? undefined : "you-pass"} />}
    </div>
    <div className="bl-pass-stub">
      <span className="bl-pass-barcode" aria-hidden="true" />
      <span className="bl-pass-stamp"><small>{preview ? `${seasonYear()} season` : "Matchday identity"}</small><b>{playerId ? "PLAYER PASS" : "BALLERS PASS"}</b></span>
    </div>
    {onPreview && <button type="button" id="bl-you-open-pass" aria-label="Open Ballers Pass" aria-haspopup="dialog"
      className="bl-pass-open" onClick={onPreview} data-no-tab-swipe />}
    {children}
  </div>;
}

const passHistoryKey = "you-pass-preview";
function visitPassPerch() {
  window.dispatchEvent(new CustomEvent("gg:companion", { detail: { type: "pass-reveal", quiet: true } }));
}

function ExpandedPass({ passProps, origin, close, openPlayer, opening }) {
  const dialog = useRef(null);
  const card = useRef(null);
  const closeButton = useRef(null);
  const onClose = useEffectEvent(close);
  useLayoutEffect(() => {
    const node = dialog.current;
    const parent = node.closest(".bl-mobile-you--profile");
    const oldOverflow = parent?.style.overflow;
    if (parent) parent.style.overflow = "hidden";
    closeButton.current?.focus({ preventScroll: true });
    // Follow the real dock icon rather than using a guessed viewport offset.
    const dockIcon = document.querySelector("#bl-dock-you .bl-pass-mark");
    function alignSpotlight() {
      if (!dockIcon) return;
      const bounds = dockIcon.getBoundingClientRect();
      const frame = node.getBoundingClientRect();
      node.style.setProperty("--pass-dock-x", `${bounds.left + bounds.width / 2 - frame.left}px`);
      node.style.setProperty("--pass-dock-y", `${bounds.top + bounds.height / 2 - frame.top}px`);
    }
    alignSpotlight();
    window.addEventListener("resize", alignSpotlight);
    window.visualViewport?.addEventListener("resize", alignSpotlight);
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    let flight, timer;
    if (!motion.matches && origin && card.current) {
      const target = card.current.getBoundingClientRect();
      flight = card.current.animate([
        { transform: `translate3d(${origin.left + origin.width/2 - target.left - target.width/2}px,${origin.top + origin.height/2 - target.top - target.height/2}px,0) scale(${Math.min(1, origin.width/target.width)}) rotateZ(0deg)`, opacity: .7 },
        { transform: "perspective(900px) rotateY(-9deg) rotateZ(-8deg) scale(1.025)", opacity: 1, offset: .75 },
        { transform: "perspective(900px) rotateY(-4deg) rotateZ(-5deg) scale(1)", opacity: 1 },
      ], { duration: 450, easing: "cubic-bezier(.15,.75,.24,1)" });
      timer = setTimeout(visitPassPerch, 460);
    } else timer = setTimeout(visitPassPerch, 0);
    function keyboard(event) {
      if (event.key === "Escape") {
        event.preventDefault(); event.stopPropagation(); onClose(); return;
      }
      if (event.key !== "Tab") return;
      const controls = [...node.querySelectorAll("button:not(:disabled)")];
      const first = controls[0], last = controls.at(-1);
      if (!first) return;
      if (!node.contains(document.activeElement)) { event.preventDefault(); first.focus(); }
      else if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
    document.addEventListener("keydown", keyboard, true);
    return () => {
      clearTimeout(timer); flight?.cancel();
      window.removeEventListener("resize", alignSpotlight);
      window.visualViewport?.removeEventListener("resize", alignSpotlight);
      document.removeEventListener("keydown", keyboard, true);
      if (parent) parent.style.overflow = oldOverflow;
      requestAnimationFrame(visitPassPerch);
    };
  }, [origin]);
  return <dialog open ref={dialog} aria-modal="true" aria-label="Ballers Pass" className="bl-you-pass-preview" data-no-tab-swipe
    onClick={event => { if (event.target === event.currentTarget) close(); }}>
    <div className="bl-pass-preview-scene" aria-hidden="true">
      <i className="bl-pass-preview-beam" />
      <span className="bl-pass-preview-source"><i className="bl-pass-mark" /></span>
      {Array.from({length: 18}, (_, i) => <i key={i} className="bl-pass-preview-spark" style={{"--spark-x": `${(i*37+11)%98}%`, "--spark-y": `${(i*29+17)%96}%`, "--spark-delay": `${i%6*-.35}s`}} />)}
    </div>
    <button type="button" ref={closeButton} className="bl-pass-preview-close" aria-label="Close Ballers Pass" onClick={close}><BallersIcon name="close" /></button>
    <section className="bl-pass-preview-center">
      <h2>Your Matchday identity</h2>
      <div className="bl-pass-preview-card" ref={card} onClick={event => {
        // A touch on the rotated footer can be retargeted to its clipped
        // ancestor by mobile browsers. Honor its painted hit region while
        // preserving the ordinary button, keyboard and focus semantics.
        if (!passProps.playerId || opening || event.target.closest("button")) return;
        const button = card.current?.querySelector("#bl-you-preview-player");
        const rect = button?.getBoundingClientRect();
        if (rect && event.clientX >= rect.left && event.clientX <= rect.right &&
            event.clientY >= rect.top - 3 && event.clientY <= rect.bottom + 3) openPlayer();
      }}>
        <PassFace {...passProps} preview>
          {passProps.playerId && <ActionRow className="bl-pass-preview-profile" id="bl-you-preview-player" disabled={opening} onClick={openPlayer}>{opening ? "Opening profile…" : "My player profile"}</ActionRow>}
        </PassFace>
        {passProps.companion && <span className="bl-pass-perch bl-pass-preview-perch" data-companion-surface="you-pass" />}
      </div>
    </section>
  </dialog>;
}

function YouProfile({
  passOrigin, identity, account, inboxSession, accountLoading, brand, playerId, opening, onPlayer, onPass, onMessages, onNotifications,
  onCommunities, onClubs, onCalendar, onCommunitySettings, canRequestEditor, editorPending,
  onRequestEditor, onAdmin, onSettings, onWrappedArchive, message, role, companion,
}) {
  const pass = useRef(null);
  const animatePass = Boolean(passOrigin && !matchMedia("(prefers-reduced-motion: reduce)").matches);
  useLayoutEffect(() => {
    if (!animatePass) return;
    const card = pass.current;
    const target = card.getBoundingClientRect();
    const light = card.querySelector(".bl-pass-light");
    light.hidden = false;
    // The flying face is non-interactive. The destination and its controls never
    // change hit boxes or focus and can be used while the short reveal settles.
    const flight = light.animate([
      { transform: `translate3d(${passOrigin.left - target.left}px, ${passOrigin.top - target.top}px, 0) scale(${passOrigin.width / target.width}, ${passOrigin.height / target.height})`, opacity: .96 },
      { transform: `translate3d(0, ${Math.min(112, Math.max(28, target.height * .35))}px, 0) perspective(900px) rotateY(-16deg) rotateZ(-6deg) scale(.95)`, opacity: 1, offset: .49 },
      { transform: "perspective(900px) rotateY(2deg) rotateZ(1deg)", opacity: 1, offset: .81 },
      { transform: "none", opacity: 0 },
    ], { duration: 470, easing: "cubic-bezier(.2,.72,.25,1)" });
    // Keep the mount stable for repeat taps, but remove the duplicate visual
    // from the rendered tree once the reveal has finished.
    flight.finished.then(() => { light.hidden = true; }, () => {});
    return () => flight.cancel();
  }, [passOrigin, animatePass]);

  const [requesting, setRequesting] = useState(false);
  const [preview, setPreview] = useState(false);
  const [previewOrigin, setPreviewOrigin] = useState(null);
  const returnFocus = useRef(null);
  function showPreview(event) {
    if (preview) return;
    returnFocus.current = event.currentTarget;
    const bounds = pass.current?.querySelector(":scope > .bl-player-pass")?.getBoundingClientRect();
    setPreviewOrigin(bounds || null);
    if (history.state?.directory !== passHistoryKey) history.pushState({ ...history.state, directory: passHistoryKey }, "");
    setPreview(true);
  }
  function dismissPreview() {
    if (history.state?.directory === passHistoryKey) history.back();
    else {
      setPreview(false);
      requestAnimationFrame(() => returnFocus.current?.focus({preventScroll:true}));
    }
  }
  async function openExpandedProfile() {
    // App.go replaces transient directory entries when opening a detail.
    // Do not race browser Back against the profile navigation itself.
    setPreview(false);
    try { await onPlayer(); }
    finally {
      if (history.state?.directory === passHistoryKey) history.back();
    }
  }
  useEffect(() => {
    function restore() {
      const next = history.state?.directory === passHistoryKey;
      setPreview(next);
      if (next) return;
      requestAnimationFrame(() => returnFocus.current?.focus({ preventScroll: true }));
    }
    // A hard reload must not restore a stale transient preview entry.
    if (history.state?.directory === passHistoryKey) {
      const state = {...history.state}; delete state.directory; history.replaceState(state, "");
    }
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, []);
  const badges = useInboxBadges(inboxSession);
  const { data, loading, error } = useResource(playerId ? "/stats/player/" + playerId : null, message.revision);
  const name = identity?.profile?.displayName || account?.displayName || "Player";
  const initials = name.trim().split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join("").toUpperCase() || "P";

  const access = role === "admin" ? "Administrator" : role === "editor" ? "Editor" : ["viewer", "member"].includes(role) ? "Member" : null;
  const passProps = { account, identity, brand, playerId, accountLoading, companion, name, initials };

  async function requestEditor() {
    if (requesting) return;
    setRequesting(true);
    try { await onRequestEditor(); }
    finally { setRequesting(false); }
  }

  return <>
  <div className="bl-you-content bl-you-profile-content" inert={preview || undefined}>
    <div className="bl-pass-wrap" ref={pass}>
      {animatePass && <div className="bl-pass-light" aria-hidden="true">
        <PassFace {...passProps} decoration>{playerId && <span className="bl-pass-link-preview">View my player profile <BallersIcon name="right" /></span>}</PassFace>
      </div>}
      <PassFace {...passProps} onPreview={showPreview}>
        {playerId && <ActionRow id="bl-you-player" returnable disabled={opening} onClick={onPlayer}>
          {opening ? "Opening profile…" : "View my player profile"}
        </ActionRow>}
      </PassFace>
    </div>
    {onWrappedArchive && <button type="button" className="bl-you-wrapped-entry" id="bl-you-wrapped-archive"
      onClick={onWrappedArchive} data-no-tab-swipe>
      <span className="bl-you-wrapped-entry-icon" aria-hidden="true"><BallersIcon name="recap" /></span>
      <span className="bl-you-wrapped-entry-copy"><strong>Wrapped collection</strong><small>Your seasons, all in one place</small></span>
      <BallersIcon name="right" />
    </button>}
    {!playerId && <section className="bl-you-section bl-you-link" aria-labelledby="bl-you-link-heading">
      <h2 id="bl-you-link-heading">Player profile</h2>
      {accountLoading ? <p role="status">Checking your linked player profile…</p>
        : brand.founding && identity?.linkNeedsReview ? <p role="status">Player link awaiting administrator review.</p>
          : <p>No player profile is linked to your account in this community.</p>}
    </section>}
    {message.error && <p role="alert">{message.error}</p>}
    <section className="bl-you-section" aria-labelledby="bl-you-account-actions">
      <h2 id="bl-you-account-actions">Account</h2>
      <div className="bl-you-rows">
        {onMessages && <ActionRow icon="messages" id="bl-you-messages" onClick={onMessages} aria-label="Messages" aria-describedby={badges.chat ? "bl-you-chat-dot" : undefined} trailing={badges.chat && <UnreadBadge id="bl-you-chat-dot" label="Unread messages" />}>Messages</ActionRow>}
        <ActionRow icon="notifications" id="bl-you-notifications" onClick={onNotifications} aria-label="Notifications" aria-describedby={badges.notice ? "bl-you-notification-dot" : undefined} trailing={badges.notice && <UnreadBadge id="bl-you-notification-dot" label="Unread notifications" />}>Notifications</ActionRow>
        <ActionRow icon="settings" id="bl-you-settings" onClick={onSettings}>Settings</ActionRow>
      </div>
    </section>
    {playerId && <PlayerSeasonSnapshot titleId="bl-you-season-title" sectionLabel="Your football" seasons={data?.seasons} ratingName={brand.rating} loading={loading} error={error} />}
    <section className="bl-you-section" aria-labelledby="bl-you-community">
      <h2 id="bl-you-community">Community</h2>
      <div className="bl-you-rows">
        {onCommunities && <ActionRow icon="players" aria-label="Communities" detail={brand.name + (access ? " · " + access : "")} onClick={onCommunities}>Communities</ActionRow>}
        {onAdmin && <ActionRow id="bl-you-admin" icon="clubs" aria-label="Admin" detail="Verified access" onClick={onAdmin}>Admin workspace</ActionRow>}
        {onClubs && <ActionRow icon="clubs" onClick={onClubs}>Clubs</ActionRow>}
        {onCalendar && <ActionRow icon="calendar" onClick={onCalendar}>Calendar</ActionRow>}
        {onCommunitySettings && <ActionRow icon="settings" onClick={onCommunitySettings}>Community settings</ActionRow>}
        {canRequestEditor && !editorPending && <ActionRow icon="profile" disabled={requesting} onClick={requestEditor}>
          {requesting ? "Sending request…" : "Request editor access"}
        </ActionRow>}
        {editorPending && <p className="bl-you-row" role="status">Editor request pending</p>}
      </div>
    </section>
    {identity && <div className="bl-you-pass"><ActionRow icon="recap" id="bl-you-pass" onClick={onPass}>Lifetime Pass</ActionRow></div>}
    {message.text && <p role="status">{message.text}</p>}
  </div>
  {preview && <ExpandedPass passProps={passProps} origin={previewOrigin} opening={opening}
    close={dismissPreview} openPlayer={openExpandedProfile} />}
  </>;
}

export default function MobileYou({ view, profile, settings, onClose, onSettings, onBackToYou, initialFocusId, dockSwipe, dock, header, wrappedScope }) {
  const brand = useWorkspaceBrand();
  const inSettings = view === "settings";
  const inArchive = view === "wrapped-archive";
  if (inArchive) return <Modal title="Wrapped collection" titleAs="h1" className="bl-mobile-you bl-mobile-you--wrapped"
    showBrand={false} onClose={onBackToYou} topBar={<BackBar className="bl-you-back" onBack={onBackToYou}>Back to You</BackBar>}>
    <div className="bl-you-content"><p className="bl-wrap-collection-intro">Every season. Every memory.</p>
      {wrappedScope && <MobileWrapped key={wrappedScope} active scope={wrappedScope} communityName={brand.name} archive />}
    </div>
  </Modal>;
  return <Modal title={inSettings ? "Settings" : "You"} titleAs="h1" className={"bl-mobile-you" + (inSettings ? "" : " bl-mobile-you--profile")}
    showBrand={false} closeIcon={<BallersIcon name="close" />} initialFocusId={initialFocusId} onClose={onClose} dockSwipe={dockSwipe && !inSettings}
    headerLeading={inSettings ? null : <button type="button" className="bl-close-you" aria-label="Close You" onClick={onClose}><BallersIcon name="close" /></button>}
    topBar={inSettings ? <BackBar className="bl-you-back" onBack={onBackToYou}>Back to You</BackBar> : header}>

    {inSettings ? <YouSettings {...settings} /> : <YouProfile {...profile} brand={brand} onSettings={onSettings} />}
    {dock}
    {!inSettings && dockSwipe && <div className="bl-you-companion-layer" />}
  </Modal>;
}
