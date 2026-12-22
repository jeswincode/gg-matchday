import { useEffect, useState } from "react";
import { api } from "../../lib/api";
import { useLiveRevision } from "../../lib/liveData";

const date = value => new Date(value).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) + " IST";

export default function Captaincy({ club, player, players, onChange }) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState(null);
  const [choice, setChoice] = useState(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const revision = useLiveRevision("clubs", "club-account");
  const path = "/clubs/" + club._id + "/leadership";
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    api(path, { cache: "no-store", signal: controller.signal }).then(data => {
      if (!controller.signal.aborted) setState(data);
    }).catch(e => { if (!controller.signal.aborted) setMessage(e.message); });
    return () => controller.abort();
  }, [open, path, refresh, revision]);

  const name = id => players.find(p => String(p._id) === id)?.name || "Former player";
  const b = state?.ballot;
  const captain = state?.captains.includes(player);
  const action = (label, key, target) => <button type="button" key={key + target} disabled={busy}
    onClick={() => setChoice({ label, action: key, target, version: state.version, returnAt: state.returnAt })}>{label}</button>;
  async function confirm() {
    if (busy) return;
    setBusy(true);
    try {
      const result = await api(path, { method: "POST", body: { ...choice, confirm: true } });
      setMessage(result.status);
      await onChange();
    } catch (error) { setMessage(error.message); }
    finally { setChoice(null); setBusy(false); setRefresh(n => n + 1); }
  }

  return <details className="club-leadership" onToggle={e => setOpen(e.currentTarget.open)}>
    <summary>Captaincy &amp; leave club</summary>
    {open && <>
      {message && <p role="status">{message}</p>}
      {!state ? message ? <button onClick={() => setRefresh(n => n + 1)}>Retry</button> : <p>Loading captaincy…</p> : <>
        <h4>{state.captains.length > 1 ? "Co-captains" : "Captain"} · {state.captains.map(name).join(" & ") || "Vacant"}</h4>
        {choice ? <section aria-label="Review decision">
          <h4>{choice.label}?</h4>
          {choice.action === "leave" && <p>Your membership{captain && " and captaincy"} ends immediately. You can join another club now or return here from {date(choice.returnAt)}. Your history and wallet remain.</p>}
          {choice.action === "recall" && <p>This records your support. Removal requires {state.required} votes from this roster.</p>}
          {choice.action === "accept" && <p>You take over from {name(b?.from)}. They stay in the squad.</p>}
          {choice.version !== state.version && <p role="alert">Club changed. Review your decision again.</p>}
          <button className="cc-primary" disabled={busy || choice.version !== state.version} onClick={confirm}>{busy ? "Saving…" : "Confirm"}</button>
          <button disabled={busy} onClick={() => setChoice(null)}>Cancel</button>
        </section> : <>
          {!b && <>
            {captain && <><h4>Propose handover</h4><p>Your teammate has 48 hours to accept. You stay in the squad.</p>
              {state.available.map(id => action("Hand over to " + name(id), "handover", id))}</>}
            {state.captains.filter(id => id !== player).map(id => action("Request recall of " + name(id), "recall", id))}
          </>}
          {b && <section>
            <h4>{b.kind === "election" ? (b.round > 1 ? "Runoff " + b.round : "Elect a captain") :
              b.kind === "recall" ? "Recall · " + name(b.target) : name(b.from) + " → " + name(b.target)}</h4>
            <p>Closes {date(b.deadline)}</p>
            {b.kind !== "handover" && <p>{b.count} / {b.kind === "recall" ? state.required + " required" : club.memberIds.length + " voted"}{b.voted && " · Vote recorded"}</p>}
            {b.kind === "handover" && <><p>Awaiting acceptance</p>{b.target === player && action("Accept captaincy", "accept")}
              {[b.target,b.from].includes(player) && action("Cancel handover", "cancel")}</>}
            {b.kind === "recall" && !b.voted && b.target !== player && action("Support recall", "vote")}
            {b.kind === "election" && !b.voted && b.candidates.map(id => action("Vote for " + name(id), "vote", id))}
          </section>}
          <h4>Captaincy history</h4>
          {!state.history.length && <p>No recent changes.</p>}
          {state.history.map(row => <p key={row._id}>{row.description} {row.metadata?.assigned && name(row.metadata.assigned)}<br/><small>{date(row.occurredAt)}</small></p>)}
          {action("Leave club", "leave")}
        </>}
      </>}
    </>}
  </details>;
}
