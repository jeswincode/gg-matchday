import { ActionRow as Row, BackBar } from "../ballers/MobileUI";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { useLiveRevision } from "../../lib/liveData";
import { chatStorage, hasUnreadChat } from "./chatReadState";
import Modal from "../../components/Modal";
import useResource from "../../components/useResource";
import PlayerSeasonSnapshot from "../players/PlayerSeasonSnapshot";
import { useWorkspaceBrand } from "../communities/WorkspaceBrand";
import { readEntryTheme } from "../ballers/entryAppearance";
import { supportsBallersPassword } from "../communities/ballersPassword";
import BallersIcon from "../ballers/BallersIcon";
import "./mobile-you.css";

function ActionRow({ children, returnable, ...props }) {
  return <Row className="bl-you-row" data-mobile-you-return={returnable ? "" : undefined} {...props}>{children}</Row>;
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

function YouProfile({
  passOrigin, identity, account, inboxSession, accountLoading, brand, playerId, opening, onPlayer, onPass, onMessages, onNotifications,
  onCommunities, onClubs, onCalendar, onCommunitySettings, canRequestEditor, editorPending,
  onRequestEditor, onAdmin, onSettings, message,
}) {
  const pass = useRef(null);
  useLayoutEffect(() => {
    if (!passOrigin || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const card = pass.current;
    const target = card.getBoundingClientRect();
    // Only the light moves. The profile link and account controls always keep their hit boxes.
    const light = card.querySelector(".bl-pass-light");
    const flight = light.animate([
      { transform: `translate(${passOrigin.left - target.left}px, ${passOrigin.top - target.top}px) scale(${passOrigin.width / target.width}, ${passOrigin.height / target.height})`, opacity: .96 },
      { transform: "none", opacity: .18, offset: .76 },
      { opacity: 0 },
    ], { duration: 320, easing: "cubic-bezier(.2,.75,.25,1)" });
    return () => flight.cancel();
  }, [passOrigin]);

  const [requesting, setRequesting] = useState(false);
  const badges = useInboxBadges(inboxSession);
  const { data, loading, error } = useResource(playerId ? "/stats/player/" + playerId : null, message.revision);
  const name = identity?.profile?.displayName || account.displayName || "Player";
  const initials = name.trim().split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join("").toUpperCase() || "P";

  async function requestEditor() {
    if (requesting) return;
    setRequesting(true);
    try { await onRequestEditor(); }
    finally { setRequesting(false); }
  }

  return <div className="bl-you-content">
    <div className="bl-pass-wrap" ref={pass}>
      {passOrigin && <div className="bl-pass-light" aria-hidden="true" />}
      <div className="bl-player-pass" data-linked={playerId ? "" : undefined}>
        <div className="bl-pass-cap"><b className="bl-night-wordmark">BALLERS<span>.</span></b><i className="bl-pass-mark" aria-hidden="true" /> Ballers pass</div>
        <div className="bl-you-identity">
          {account.photoURL ? <img src={account.photoURL} alt="" referrerPolicy="no-referrer" /> : <span aria-hidden="true">{initials}</span>}
          <div><strong>{name}</strong>{identity?.profile?.username && <p className="bl-you-ballers-id" aria-label="Ballers ID">@{identity.profile.username}</p>}<p>{brand.name}</p></div>
        </div>
        <div className="bl-pass-stub" aria-hidden="true" />
        {playerId && <ActionRow id="bl-you-player" returnable disabled={opening} onClick={onPlayer}>
          {opening ? "Opening profile…" : "View my player profile"}
        </ActionRow>}
      </div>
    </div>
    {!playerId && <section className="bl-you-section bl-you-link" aria-labelledby="bl-you-link-heading">
      <h2 id="bl-you-link-heading">Player profile</h2>
      {accountLoading ? <p role="status">Checking your linked player profile…</p>
        : brand.founding && identity?.linkNeedsReview ? <p role="status">Player link awaiting administrator review.</p>
          : <p>No player profile is linked to your account in this community.</p>}
    </section>}
    {message.error && <p role="alert">{message.error}</p>}
    <section className="bl-you-section" aria-label="Account actions">
      <div className="bl-you-rows">
        {onMessages && <ActionRow icon="messages" id="bl-you-messages" onClick={onMessages} aria-label="Messages" aria-describedby={badges.chat ? "bl-you-chat-dot" : undefined}>Messages{badges.chat && <UnreadBadge id="bl-you-chat-dot" label="Unread messages" />}</ActionRow>}
        <ActionRow icon="notifications" id="bl-you-notifications" onClick={onNotifications} aria-label="Notifications" aria-describedby={badges.notice ? "bl-you-notification-dot" : undefined}>Notifications{badges.notice && <UnreadBadge id="bl-you-notification-dot" label="Unread notifications" />}</ActionRow>
        <ActionRow icon="settings" id="bl-you-settings" onClick={onSettings}>Settings</ActionRow>
      </div>
    </section>
    {playerId && <PlayerSeasonSnapshot titleId="bl-you-season-title" seasons={data?.seasons} ratingName={brand.rating} loading={loading} error={error} />}
    <section className="bl-you-section" aria-labelledby="bl-you-community">
      <h2 id="bl-you-community">Community</h2>
      <div className="bl-you-rows">
        {onCommunities && <ActionRow onClick={onCommunities}>Communities</ActionRow>}
        {onClubs && <ActionRow onClick={onClubs}>Clubs</ActionRow>}
        {onCalendar && <ActionRow onClick={onCalendar}>Calendar</ActionRow>}
        {onCommunitySettings && <ActionRow onClick={onCommunitySettings}>Community settings</ActionRow>}
        {canRequestEditor && !editorPending && <ActionRow disabled={requesting} onClick={requestEditor}>
          {requesting ? "Sending request…" : "Request editor access"}
        </ActionRow>}
        {editorPending && <p className="bl-you-row" role="status">Editor request pending</p>}
        {onAdmin && <ActionRow onClick={onAdmin}>Admin</ActionRow>}
      </div>
    </section>
    {identity && <div className="bl-you-pass"><ActionRow id="bl-you-pass" onClick={onPass}>Lifetime Pass</ActionRow></div>}
    {message.text && <p role="status">{message.text}</p>}
  </div>;
}

export default function MobileYou({ view, profile, settings, onClose, onSettings, onBackToYou, initialFocusId, dockSwipe, dock, header }) {
  const brand = useWorkspaceBrand();
  const inSettings = view === "settings";
  return <Modal title={inSettings ? "Settings" : "You"} titleAs="h1" className="bl-mobile-you"
    showBrand={false} closeIcon={<BallersIcon name="close" />} initialFocusId={initialFocusId} onClose={onClose} dockSwipe={dockSwipe && !inSettings}
    headerLeading={inSettings ? null : <button type="button" className="bl-close-you" aria-label="Close You" onClick={onClose}><BallersIcon name="close" /></button>}
    topBar={inSettings ? <BackBar className="bl-you-back" onBack={onBackToYou}>Back to You</BackBar> : header}>

    {inSettings ? <YouSettings {...settings} /> : <YouProfile {...profile} brand={brand} onSettings={onSettings} />}
    {dock}
  </Modal>;
}
