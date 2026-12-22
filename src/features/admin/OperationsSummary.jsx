import useResource from "../../components/useResource";
import { useLiveRevision } from "../../lib/liveData";

export default function OperationsSummary({ onClubs, onRequests, requests }) {
  const revision = useLiveRevision("clubs", "club-account");
  const { data, loading, error } = useResource("/clubs/admin/overview", revision);
  const counts = data?.counts;
  const items = [
    ["Formation applications", counts?.pendingApplications],
    ["Contract reviews", counts?.renewalRisks],
    ["Captain votes", counts?.leadershipVotes],
    ["Fixture requests", counts?.fixtureRequests],
    ["Sync failures", counts?.syncFailures],
  ];
  return <section className="ops-inbox" aria-label="Needs attention">
    <h3>Needs attention</h3>
    {requests > 0 && <button type="button" onClick={onRequests}>Editor requests <b>{requests}</b></button>}
    {loading && <p role="status">Checking club activity…</p>}
    {error && <button type="button" onClick={onClubs}>Club status unavailable · Open Clubs Admin</button>}
    {counts && items.map(([label, count]) => count > 0 && <button type="button" key={label} onClick={onClubs}>
      {label}<b>{count}</b>
    </button>)}
    {counts && !requests && !items.some(([,n]) => n > 0) && <p>No pending editor requests or club alerts.</p>}
  </section>;
}
