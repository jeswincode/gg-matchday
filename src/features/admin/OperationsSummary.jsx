import { useEffect, useRef, useState } from "react";
import { api } from "../../lib/api";
import { useLiveRevision } from "../../lib/liveData";

export default function OperationsSummary(props) {
  const revision = useLiveRevision("clubs", "club-account");
  // A refreshed read is a new verification; do not present stale zero counts
  // as a confirmed clear queue while it is still loading or has failed.
  return <OperationsInbox key={revision} {...props} />;
}

function OperationsInbox({ onClubs, onRequests, requests, requestsStatus, mobile, editorsCount, playersCount, onEditors, onPlayers }) {
  const inbox = useRef(null);
  const [resource, setResource] = useState({ data:null, loading:true, error:"" });
  useEffect(() => {
    const controller = new AbortController();
    api("/clubs/admin/overview", { cache:"no-store", signal:controller.signal }).then(data => {
      if (!controller.signal.aborted) setResource({ data, loading:false, error:"" });
    }).catch(error => {
      if (!controller.signal.aborted) setResource({ data:null, loading:false, error:error.message || "Club status unavailable" });
    });
    return () => controller.abort();
  }, []);
  const { data, loading, error } = resource;
  const counts = data?.counts;
  const items = [
    ["Formation applications", counts?.pendingApplications],
    ["Contract reviews", counts?.renewalRisks],
    ["Captain votes", counts?.leadershipVotes],
    ["Fixture requests", counts?.fixtureRequests],
    ["Sync failures", counts?.syncFailures],
  ];
  const knownCounts = items.every(([, count]) => Number.isInteger(count) && count >= 0);
  const hasAlerts = items.some(([, count]) => count > 0);
  const editorLoaded = requestsStatus === "loaded";
  const editorFailed = requestsStatus === "error";
  const clubLoaded = !loading && !error && knownCounts;
  const caughtUp = editorLoaded && requests === 0 && clubLoaded && !hasAlerts;
  const openCount = editorLoaded && clubLoaded ? requests + items.reduce((sum, [, count]) => sum + count, 0) : null;
  return <>
    {mobile && <div className="admin-kpi-grid" aria-label="Administrative counts">
      <button type="button" className="admin-kpi" data-attention={openCount > 0 || undefined} onClick={() => { inbox.current?.scrollIntoView({ block:"start", behavior:"instant" }); inbox.current?.focus({ preventScroll:true }); }}>
        <strong>{openCount ?? "—"}</strong><span>Needs attention</span>
      </button>
      <button type="button" className="admin-kpi" onClick={onEditors}><strong>{editorsCount ?? "—"}</strong><span>Active editors</span></button>
      <button type="button" className="admin-kpi" onClick={onPlayers}><strong>{playersCount ?? "—"}</strong><span>Player profiles</span></button>
    </div>}
    <section className="ops-inbox" aria-label="Needs attention" ref={inbox} tabIndex={mobile ? -1 : undefined}>
    <h3>Needs attention {mobile && openCount !== null && <small>{openCount} open</small>}</h3>
    {editorLoaded && requests > 0 && <button type="button" onClick={onRequests}>Editor requests <b>{requests}</b></button>}
    {!editorLoaded && !editorFailed && <p role="status">Checking editor requests…</p>}
    {editorFailed && <button type="button" onClick={onRequests}>Editor requests unavailable · Open requests</button>}
    {loading && <p role="status">Checking club activity…</p>}
    {!loading && (error || !knownCounts) && <button type="button" onClick={onClubs}>Club status unavailable · Open Clubs Admin</button>}
    {!loading && !error && items.map(([label, count]) => count > 0 && <button type="button" key={label} onClick={onClubs}>
      {label}<b>{count}</b>
    </button>)}
    {caughtUp && <p className="ops-clear" role="status">
      <strong className="ops-clear-title">All caught up</strong>
      <span>No pending editor requests or club alerts.</span>
    </p>}
  </section></>;
}
