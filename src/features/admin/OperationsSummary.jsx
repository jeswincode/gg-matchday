import useResource from "../../components/useResource";
import { useLiveRevision } from "../../lib/liveData";

export default function OperationsSummary(props) {
  const revision = useLiveRevision("clubs", "club-account");
  // A refreshed read is a new verification; do not present stale zero counts
  // as a confirmed clear queue while it is still loading or has failed.
  return <OperationsInbox key={revision} {...props} />;
}

function OperationsInbox({ onClubs, onRequests, requests, requestsStatus }) {
  const { data, loading, error } = useResource("/clubs/admin/overview");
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
  return <section className="ops-inbox" aria-label="Needs attention">
    <h3>Needs attention</h3>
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
  </section>;
}
