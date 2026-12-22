import { useState } from "react";
import { api } from "../../lib/api";

export default function ResultCorrection({ id }) {
  const [plan, setPlan] = useState(null);
  const [counts, setCounts] = useState(null);
  const [reason, setReason] = useState("");
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [queued, setQueued] = useState(false);

  async function calculate(confirm = false) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const result = await api("/matches/" + id + "/correction", { method: "POST",
        body: { counts, confirm, version: confirm ? plan.version : undefined, reason } });
      if (confirm) {
        setMessage(result.status === "Recorded" ? "Correction recorded." : "Queued for reconciliation. Check the action queue for updates.");
        setQueued(true);
      } else {
        setPlan(result);
        setReview(Boolean(counts));
        if (!counts) setCounts(Object.fromEntries(result.changes.filter(c => c.from).map(c => [c.id, {
          goals: c.from.goals, assists: c.from.assists,
        }])));
      }
    } catch (e) { setMessage(e.message); setReview(false); }
    finally { setBusy(false); }
  }

  return <section className="ops-record">
    {message && <p role="status">{message}</p>}
    {!plan && <button className="clubs-secondary-button" disabled={busy} onClick={() => calculate()}>Review settled result</button>}
    {plan && !queued && <>
      <h4>Club Match{plan.classification.clasico && " + El Clásico"} · {plan.before.score.join(" – ")}{review && " → " + plan.after.score.join(" – ")}</h4>
      <p>Correct goals and assists only. Sides, lineup and booking stay fixed.</p>
      {plan.changes.map(row => <div key={row.id}>
        <strong>{row.label}</strong>
        {!review && row.from ? <fieldset disabled={busy}>
          {["goals","assists"].map(field => <label key={field}>{field}
            <input type="number" inputMode="numeric" min="0" max="100" value={counts[row.id][field]}
              onChange={e => setCounts({ ...counts, [row.id]: { ...counts[row.id], [field]: e.target.value === "" ? "" : Number(e.target.value) } })} />
          </label>)}
        </fieldset> : <small>{row.from && <>Goals {row.from.goals} → {row.to.goals} · Assists {row.from.assists} → {row.to.assists}
          <br/>Rating {row.from.rating} → {row.to.rating}<br/></>}
          Ledger {row.ledger.join(" / ") || "0"} · Net {row.difference > 0 && "+"}{row.difference}</small>}
      </div>)}
      {plan.blocked.map((item,i) => <p key={i} role="alert">{item}</p>)}
      {review && <label>Reason for correction<textarea maxLength={500} required value={reason} onChange={e => setReason(e.target.value)}/></label>}
      <button disabled={busy || (review && (!reason.trim() || Boolean(plan.blocked.length)))} className="clubs-primary-button"
        onClick={() => calculate(review)}>{busy ? "Checking…" : review ? "Confirm adjustment" : "Calculate changes"}</button>
      {review && <button className="clubs-secondary-button" disabled={busy} onClick={() => setReview(false)}>Revise</button>}
      <button className="clubs-secondary-button" disabled={busy} onClick={() => { setPlan(null); setCounts(null); setReason(""); setReview(false); }}>Cancel</button>
    </>}
  </section>;
}
