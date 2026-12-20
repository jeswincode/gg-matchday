import { ConfirmationSheet } from "../ballers/MobileUI";
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { useLiveRevision } from "../../lib/liveData";
import { api } from "../../lib/api";
import "./club-contracts.css";

const date = value => new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric",
}).format(new Date(value));

const changed = "The squad or proposal has changed. Reload contracts and review again.";
const sameIds = (a, b) => a.length === b.length && a.every(id => b.includes(id));

export default function ClubContracts({ currentClub, playerId, players, onClose, onSaved }) {
  const path = "/clubs/" + currentClub._id + "/renewal";
  const sheet = useRef(null);
  const heading = useRef(null);
  const lock = useRef(false);
  const [data, setData] = useState(null);
  const [step, setStep] = useState("overview");
  const [kept, setKept] = useState([]);
  const [busy, setBusy] = useState("");
  const [replace, setReplace] = useState(false);
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState("");
  const [reload, setReload] = useState(0);
  const revision = useLiveRevision("clubs", "club-account");

  useLayoutEffect(() => {
    const dialog = sheet.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  useLayoutEffect(() => {
    heading.current.focus({ preventScroll: true });
    sheet.current.querySelector(".cc-body").scrollTop = 0;
  }, [step]);

  const receive = useEffectEvent(state => {
    if (lock.current && step !== "overview") return;
    if (step !== "overview") {
      if (state.rosterVersion !== data.rosterVersion || state.proposalVersion !== data.proposalVersion ||
          state.boundaryAt !== data.boundaryAt || state.blocked || !state.isCaptain) setError(changed);
      return;
    }
    setData(state);
    setKept(state.proposal && !state.proposal.stale ? state.proposal.retainedPlayerIds : state.club.memberIds);
  });

  useEffect(() => {
    const controller = new AbortController();
    let sequence = 0;
    const refresh = () => {
      const request = ++sequence;
      api(path, { signal: controller.signal, cache: "no-store" }).then(state => {
        if (!controller.signal.aborted && request === sequence) receive(state);
      }).catch(e => { if (!controller.signal.aborted && request === sequence) setError(e.message); });
    };
    refresh();
    window.addEventListener("focus", refresh);
    return () => {
      controller.abort();
      window.removeEventListener("focus", refresh);
    };
  }, [path, reload, revision]);

  const members = data?.club.memberIds || [];
  const captains = data?.club.captainIds || [];
  const name = id => players.find(p => String(p._id) === id)?.name;
  const list = ids => ids.map(id => name(id) || "Unknown player").join(", ") || "None";
  const proposal = data?.proposal;
  const approved = proposal?.captainApprovalIds || [];
  const voted = approved.includes(playerId);
  const waiting = captains.filter(id => !approved.includes(id));
  const needsVote = captains.some(id => id !== playerId && (replace || !approved.includes(id)));
  const leaving = members.filter(id => !kept.includes(id));
  const leaders = captains.filter(id => kept.includes(id));
  const own = data?.contracts.find(c => c.playerId === playerId);
  const reviewing = step === "review";
  const selecting = step === "select";
  const stale = data && (!sameIds(members, currentClub.memberIds) || !sameIds(captains, currentClub.captainIds));
  const blocked = error || data?.blocked || (stale && changed) ||
    (data?.isCaptain && (!data.rosterVersion || !data.proposalVersion) && "Contracts are being updated. Reload before renewing.") ||
    (data && members.some(id => !name(id)) && "Player names unavailable. Reload before reviewing.");
  const warning = kept.length < 4 ? "Keep at least 4 players. Select " + (4 - kept.length) + " more or choose Keep all."
    : kept.length > 6 || kept.some(id => !members.includes(id)) ? "Choose 4–6 current players."
    : !leaders.length ? "Keep at least one current captain."
    : replace && !proposal.stale && sameIds(kept, proposal.retainedPlayerIds) ? "Change the selection to replace this proposal." : "";
  const summary = <dl className="cc-summary" aria-live="polite">
    <div><dt>Keep · {kept.length}</dt><dd>{list(kept)}</dd></div>
    <div data-leaving={leaving.length > 0}><dt>Leaving · {leaving.length}</dt><dd>{list(leaving)}</dd></div>
  </dl>;
  const instructions = needsVote
    ? "No contracts change until " + list(captains.filter(id => id !== playerId)) + " approves the same squad."
    : "Confirmation renews the players marked Keep" + (leaving.length ? " and releases only those listed as leaving." : ". Nobody leaves.");

  async function advance() {
    if (lock.current || blocked || warning) return;
    lock.current = true;
    setBusy(reviewing ? "Submitting…" : "Checking squad…");
    try {
      const { boundaryAt, rosterVersion, proposalVersion } = data;
      if (selecting) {
        const fresh = await api(path, { signal: AbortSignal.timeout(15000), cache: "no-store" });
        if (!fresh.isCaptain || !fresh.due || fresh.blocked || fresh.boundaryAt !== boundaryAt ||
            fresh.rosterVersion !== rosterVersion || fresh.proposalVersion !== proposalVersion) throw new Error(changed);
        setStep("review");
        return;
      }
      const result = await api(path, { method: "POST", body: {
        boundaryAt, rosterVersion, proposalVersion, retainedPlayerIds: kept, replaceProposal: replace,
      } });
      if (!["pendingCaptainApproval", "applied"].includes(result?.status)) throw new Error("Renewal could not be confirmed. Reload contracts.");
      setReceipt(result.status === "applied" ? "Renewal completed · " + kept.length + " players kept." : "Submitted for captain approval. Contracts are unchanged.");
      setStep("overview");
      setReplace(false);
      setData(null);
      if (!kept.includes(playerId) && result.status === "applied") onClose();
      else setReload(n => n + 1);
      await onSaved(result);
    } catch (e) {
      setError(e.message || "Unable to confirm the current squad. Reload contracts.");
    } finally {
      lock.current = false;
      setBusy("");
    }
  }

  function reloadContracts() {
    setError("");
    setReceipt("");
    setData(null);
    setReplace(false);
    setStep("overview");
    setReload(n => n + 1);
    onSaved().catch(e => setError(e.message));
  }

  return <ConfirmationSheet className="club-contracts" sheet={sheet} labelledBy="cc-title" busy={busy} onClose={onClose}>
    <header>
      <div><small>{currentClub.name}</small>
        <h2 id="cc-title" ref={heading} tabIndex={-1}>{reviewing ? "Review renewal" : selecting ? "Select players" : "Contracts"}</h2>
      </div>
      <button type="button" disabled={Boolean(busy)} onClick={onClose}>Close</button>
    </header>
    <div className="cc-body">
      {receipt && <p className="cc-notice" role="status">{receipt}</p>}
      {!data && !error && <p role="status">Loading contracts…</p>}
      {data && step === "overview" && <>
        {own && <article className="cc-card">
          <small>My contract · {data.isCaptain ? "Captain" : "Squad member"}</small>
          <h3>{name(playerId)}</h3>
          <p>{currentClub.name} · {own.status === "active" ? "Active" : own.status}</p>
          <p>{date(own.startAt)} – {date(own.endAt)} IST</p>
        </article>}
        <div>
          <h3>{proposal || data.pendingApproval ? "Pending captain approval" : data.due ? "Renewal due" : "Next renewal"}</h3>
          {data.boundaryAt && <p>{date(data.boundaryAt)} IST · {members.length} players</p>}
          {!data.isCaptain ? <p>Captains handle renewal. No response needed from you.</p>
            : proposal?.stale ? <p>Previous approvals no longer match this squad. Start a replacement for fresh approval.</p>
            : proposal ? <><p>Approved by {list(approved)}. Waiting for {list(waiting)}.</p>{summary}</>
            : <p>{data.due ? "Keep 4–6 players including a captain. Review before confirming." : "No action needed until renewal."}</p>}
        </div>
        {data.isCaptain && <section><h3>Squad contracts</h3>
          {data.contracts.map(c => <div className="cc-line" key={c.playerId}>
            <strong>{name(c.playerId)}{captains.includes(c.playerId) ? " · Captain" : ""}</strong>
            <span>{date(c.startAt)} – {date(c.endAt)}</span>
          </div>)}
        </section>}
      </>}
      {selecting && <>
        <div className="cc-count"><strong>{kept.length} of {members.length} keeping</strong>
          {(!proposal || replace) && <button type="button" disabled={Boolean(busy)} onClick={() => setKept(members)}>Keep all</button>}
        </div>
        {proposal && !replace && <p>Review the submitted squad. To change it, go back and replace the proposal.</p>}
        {replace && <p>Submitting a replacement clears all previous approvals.</p>}
        <div className="cc-list">{members.map(id => {
          const selected = kept.includes(id);
          return <label key={id} data-leaving={!selected}>
            <input type="checkbox" checked={selected} aria-label={"Keep " + name(id)}
              disabled={Boolean(busy || (proposal && !replace))}
              onChange={() => setKept(members.filter(item => item === id ? !selected : kept.includes(item)))} />
            <span><strong>{name(id)}{captains.includes(id) ? " · Captain" : ""}</strong>
              <small>{selected ? "Keeping" : "Leaving at renewal"}</small></span>
          </label>;
        })}</div>
        {summary}
      </>}
      {reviewing && <>
        <article className="cc-card"><small>Effective {date(data.boundaryAt)} IST</small>
          <h3>{kept.length} staying · {leaving.length} leaving</h3>
          <p>New contracts end {date(data.nextEndAt)} IST.</p>
        </article>
        {summary}
        <div><h3>Remaining captains</h3><p>{list(leaders)}</p></div>
        <div className="cc-notice">
          {replace && <strong>This replaces the proposal and clears earlier approvals.</strong>}
          {proposal && !replace && <strong>{list(approved)} already approved this squad.</strong>}
          <p>{instructions}</p>
        </div>
      </>}
    </div>
    <footer>
      {blocked ? <><p role="alert">{blocked}</p><button type="button" onClick={reloadContracts}>Reload contracts</button></>
        : step === "overview" ? data?.isCaptain && data.due && <>
          {(!proposal || (!voted && !proposal.stale)) && <button type="button" className="cc-primary" onClick={() => setStep("select")}>
            {proposal ? "Review proposal" : "Select players"}</button>}
          {proposal && <button type="button" onClick={() => { setReplace(true); setKept(members); setStep("select"); }}>Replace proposal</button>}
        </> : <>
          {warning && <p role="alert">{warning}</p>}
          <div className="cc-controls">
            <button type="button" disabled={Boolean(busy)} onClick={() => {
              if (selecting) {
                setReplace(false);
                setKept(proposal && !proposal.stale ? proposal.retainedPlayerIds : members);
              }
              setStep(reviewing ? "select" : "overview");
            }}>Back</button>
            <button type="button" className="cc-primary" disabled={Boolean(warning || busy)} onClick={advance}>
              {busy || (selecting ? "Review renewal" : needsVote ? "Submit renewal for approval" : "Confirm renewal")}
            </button>
          </div>
        </>}
    </footer>
  </ConfirmationSheet>;
}
