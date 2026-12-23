import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from "react";
import { api } from "../../lib/api";
import { inboxTitles, readMatchdayRoute } from "../../lib/matchdayRoutes";
import { refreshLiveTopics, useLiveRevision } from "../../lib/liveData";
import { ActionRow, BackBar, StateCard } from "../ballers/MobileUI";
import { useWorkspaceBrand } from "../communities/WorkspaceBrand";
import "./mobile-inbox.css";
import { chatStorage, markChatRead } from "./chatReadState";

const Guide = lazy(() => import("../../components/GGOverview"));
const stamp = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const time = value => <time dateTime={new Date(value).toISOString()}>{stamp.format(new Date(value))}</time>;

function useFeed(topic) {
  const revision = useLiveRevision(topic);
  const [retry, refresh] = useState(0);
  const [result, set] = useState({});
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    api("/" + topic, { signal: topic === "chat" ? signal : undefined, cache: "no-store" }).then(data => {
      if (!signal.aborted) set({ data });
    }).catch(error => {
      if (!signal.aborted) set({ error: error.message });
    });
    const update = () => { if (!document.hidden) refresh(n => n + 1); };
    document.addEventListener("visibilitychange", update);
    window.addEventListener("online", update);
    return () => {
      controller.abort();
      document.removeEventListener("visibilitychange", update);
      window.removeEventListener("online", update);
    };
  }, [topic, revision, retry]);

  const records = result.data?.messages || result.data?.notifications;
  const [now, tick] = useState(Date.now);
  const entries = records?.filter(item => !item.expiresAt || Number(item.expiresAt) > now) || [];
  const expires = Math.min(...entries.map(item => Number(item.expiresAt) || Infinity));
  useEffect(() => {
    if (!Number.isFinite(expires)) return;
    const timer = setTimeout(() => tick(Date.now()), Math.max(1, expires - Date.now()));
    return () => clearTimeout(timer);
  }, [expires]);
  const state = result.error ? <StateCard error>{result.error}
    <button onClick={() => { set({}); refresh(n => n + 1); }}>Retry</button></StateCard>
    : !result.data && <StateCard loading>Loading {topic === "chat" ? "messages" : "notifications"}…</StateCard>;
  return { entries, data: result.data, state };
}

function Messages({ panel, session, onOpen, brand }) {
  const { entries, data, state } = useFeed("chat");
  const [draft, setDraft] = useState(() => session.get("draft") || "");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const stream = useRef(null);
  const stick = useRef(session.get("follow") !== false);
  const last = entries.at(-1);
  const remaining = data?.messagesRemaining;
  const thread = panel === "chat";
  useLayoutEffect(() => {
    const node = stream.current;
    if (!node || !data) return;
    if (stick.current) {
      node.scrollTop = node.scrollHeight;
      if (!document.hidden) markChatRead(session, data.messages, Date.now(), chatStorage());
    }
    else if (session.get("position") != null) node.scrollTop = session.get("position");
  }, [thread, data, session]);

  async function send(event) {
    event.preventDefault();
    if (sending || !draft.trim() || !remaining) return;
    setSending(true);
    setError("");
    try {
      await api("/chat", { method: "POST", body: { message: draft } });
      session.delete("draft");
      setDraft("");
      stick.current = true;
      refreshLiveTopics(["chat"]);
    } catch (failure) {
      setError(failure.message);
      if (failure.status === 409) refreshLiveTopics(["chat"]);
    } finally { setSending(false); }
  }

  if (!thread) return <div className="bl-mail-body">
    <ActionRow icon="messages" id="bl-community-thread" onClick={() => onOpen("chat")}>
      <strong>Community chat</strong>
      {last ? <><span className="bl-preview">{last.name} · {last.text}</span>{time(last.createdAt)}</>
        : data && <small>No messages yet</small>}
    </ActionRow>
    {state}
    <ActionRow icon="recap" onClick={() => onOpen("guide")}>Community guide</ActionRow>
  </div>;

  return <>
    <div className="bl-mail-body bl-thread" ref={stream} role="log" aria-label={brand.name + " messages"}
      onScroll={({ currentTarget: el }) => {
        session.set("position", el.scrollTop);
        stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
        if (stick.current && !document.hidden) markChatRead(session, entries, Date.now(), chatStorage());
        session.set("follow", stick.current);
      }}>
      {state || <>
        <small>Messages stay visible for 5 days.</small>
        {!last && <StateCard>No messages yet. Start the conversation.</StateCard>}
        {entries.slice(-50).map(item => <article key={item.id}>
          <strong>{item.name}</strong> {time(item.createdAt)}<p>{item.text}</p>
        </article>)}
      </>}
    </div>
    <form className="bl-compose" onSubmit={send}>
      <small>{remaining == null ? "Checking allowance…" : remaining === 0 ? "Monthly limit reached. Resets next month."
        : remaining + (remaining === 1 ? " message" : " messages") + " left this month"} · {draft.length}/500</small>
      {error && <p role="alert">{error}</p>}
      <textarea aria-label="Message" rows={2} placeholder="Write a message…" maxLength={500} value={draft}
        disabled={!remaining || sending} onChange={event => { session.set("draft", event.target.value); setDraft(event.target.value); setError(""); }} />
      <button disabled={!remaining || !draft.trim() || sending}>{sending ? "Sending…" : error ? "Retry" : "Send"}</button>
    </form>
  </>;
}

// Announcements are plain text. Only interpret an explicit local destination,
// never arbitrary text, foreign workspaces or untrusted URL parameters.
function destination(message) {
  const link = message.match(/(?:^|\s)((?:https?:\/\/[^/\s]+)?\/\?\S+)/)?.[1];
  if (!link) return null;
  try {
    const url = new URL(link, location.origin);
    const community = url.searchParams.get("community");
    if (url.origin !== location.origin || (community && community !== new URL(location.href).searchParams.get("community"))) return false;
    const route = readMatchdayRoute(url);
    if (route.panel === "chat") return url.searchParams.has("thread") ? false : { tab: "home", panel: "chat" };
    if (route.club && !url.searchParams.has("tab")) route.tab = "clubs";
    if (route.match || route.fixture || route.club || route.player || route.highlight || route.ballot ||
      ["matches", "rankings", "clubs", "players"].includes(url.searchParams.get("tab"))) {
      for (const key of ["match", "club", "player", "fixture", "highlight", "ballot"]) {
        if (url.searchParams.has(key) && !route[key]) return false;
      }
      return { ...route, panel: null, action: null };
    }
  } catch { return false; }
  return false;
}

function Notifications({ isAdmin, session, onTarget }) {
  const { entries, state, data } = useFeed("notifications");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const read = useRef(false);
  const body = useRef(null);
  useLayoutEffect(() => {
    if (data && session.get("notificationTop")) body.current.scrollTop = session.get("notificationTop");
  }, [data, session]);
  async function update(path, method, payload, form) {
    setBusy(true);
    setError("");
    try {
      await api("/notifications" + path, { method, body: payload });
      form?.reset();
      refreshLiveTopics(["notifications"]);
    } catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  }
  useEffect(() => {
    if (!data || read.current) return;
    read.current = true;
    if (data.unread) {
      api("/notifications/read-all", { method: "POST" })
        .then(() => refreshLiveTopics(["notifications"]))
        .catch(failure => setError(failure.message));
    }
  }, [data]);
  return <div ref={body} className="bl-mail-body" onScroll={e => { session.set("notificationTop", e.currentTarget.scrollTop); }}>
    <small>Official updates · Visible for 5 days</small>
    {isAdmin && <details><summary>New announcement</summary>
      <form onSubmit={e => {
        e.preventDefault();
        const form = e.currentTarget;
        const title = form.elements.namedItem("title").value.trim();
        const message = form.elements.namedItem("message").value.trim();
        if (title && message && !busy) void update("", "POST", { title, message }, form);
      }}>
        <input name="title" maxLength={120} placeholder="Title" aria-label="Title" required />
        <textarea name="message" rows={4} maxLength={1000} placeholder="Announcement" aria-label="Announcement" required />
        <button disabled={busy}>Publish notification</button>
      </form>
    </details>}
    {error && <p role="alert">{error}</p>}
    {data?.unread && <button disabled={busy} onClick={() => update("/read-all", "POST")}>Mark all as read</button>}
    {state || (!entries.length && <StateCard>No notifications yet.</StateCard>)}
    {entries.map(item => {
      const target = destination(item.message);
      const content = <><strong>{!item.read && <b className="bl-new">New </b>}{item.title}</strong>
        <p>{item.message}</p><small>{item.authorName} · {time(item.createdAt)}</small></>;
      return <article key={item.id}>
        {target ? <button className="bl-news-target" onClick={() => onTarget(target)}>{content}<b>Open update →</b></button> : content}
        {target === false && <p>Link unavailable in this community.</p>}
        {isAdmin && <button disabled={busy} onClick={() => update("/" + item.id, "DELETE")}>Delete</button>}
      </article>;
    })}
  </div>;
}

export default function MobileInbox({ session, panel, from, isAdmin, onOpen, onBack, onTarget }) {
  const brand = useWorkspaceBrand();
  const page = useRef(null);
  const child = panel === "chat" || panel === "guide";
  useLayoutEffect(() => {
    const root = page.current;
    root.querySelector("h1").focus({ preventScroll: true });
    const viewport = window.visualViewport;
    if (!viewport) return;
    function resize() {
      root.style.height = viewport.height + "px";
      root.style.top = viewport.offsetTop + "px";
    }
    resize();
    viewport.addEventListener("resize", resize);
    viewport.addEventListener("scroll", resize);
    return () => {
      viewport.removeEventListener("resize", resize);
      viewport.removeEventListener("scroll", resize);
    };
  }, [panel]);

  return <main className="bl-mail" ref={page} data-no-tab-swipe onKeyDown={e => {
    if (e.key === "Escape") { e.preventDefault(); onBack(); }
  }}>
    <header>
      <BackBar onBack={onBack} aria-label={"Back to " + (from || (child ? "Messages" : "You"))}>Back</BackBar>
      <small>{brand.name}</small>
      <h1 tabIndex={-1}>{inboxTitles[panel]}</h1>
    </header>
    {panel === "notifications" ? <Notifications isAdmin={isAdmin} session={session} onTarget={onTarget} />
      : panel === "guide" ? <div className="bl-mail-body"><Suspense fallback={<StateCard loading>Loading guide…</StateCard>}><Guide /></Suspense></div>
      : <Messages panel={panel} session={session} onOpen={onOpen} brand={brand} />}
  </main>;
}
