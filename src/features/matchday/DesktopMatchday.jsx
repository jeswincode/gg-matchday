import MatchHistoryCard from "../../components/ui/MatchHistoryCard";
import BallersIcon from "../ballers/BallersIcon";
import { ballersMark } from "../ballers/entryAppearance";

export function DesktopTheme({ theme, onTheme }) {
  return <div className="gg-theme" aria-label="Theme">
    {[["dark", "Dark"], ["golden", "Gold"]].map(([value, label]) =>
      <button key={value} type="button" aria-pressed={theme === value} onClick={() => onTheme(value)}>{label}</button>)}
  </div>;
}

export function DesktopHeader({
  brand, platform, theme, onTheme, authUser, backendUser, identity, authLoading, accountSyncError,
  isEditor, isAdmin, adminOpen, hasPendingRequest, linkedPlayerId, openingOwnProfile, onRetryAccount,
  onRequestEditor, onAdmin, onProfile, onAccount, onSignIn, onSignOut, onCommunities, onCommunitySettings,
  onClubs, onChat,
}) {
  return <>
    <header className="topbar" data-companion-surface="matchday-header">
      <div>
        <p className="eyebrow">{brand.name.toUpperCase()}</p>
        <h1 className={platform ? "ballers-workspace-title" : undefined}>
          {platform ? <><img className="ballers-header-mark" src={ballersMark(theme)} alt="" />Ballers</> : "Football Stats"}
        </h1>
      </div>
      <div className="status-dot"><span />Matchday</div>
      <div className="gg-header-actions">
        {onCommunities && <button type="button" className="secondary-button" onClick={onCommunities}>Communities</button>}
        <button type="button" className="secondary-button" onClick={onClubs}>Clubs</button>
        <DesktopTheme theme={theme} onTheme={onTheme} />
        {onChat && <button type="button" className="secondary-button" onClick={onChat}>Chat</button>}
      </div>
    </header>
    <section className="account-bar">
      {authLoading ? <span className="account-status" role="status">Checking account...</span> : authUser ? <>
        <div className="account-user">
          <button type="button" className="gg-avatar-action gg-account-avatar" aria-label="Account profile settings"
            data-companion-surface="companion-seat" aria-haspopup="dialog" onClick={onAccount}>
            {authUser.photoURL ? <img src={authUser.photoURL} alt="" referrerPolicy="no-referrer" /> :
              <span>{(backendUser?.name || authUser.displayName || authUser.email || "U").charAt(0).toUpperCase()}</span>}
            <span className="gg-avatar-action-mark" aria-hidden="true">⚙</span>
          </button>
          <div>
            <strong>{identity?.profile.displayName || backendUser?.name || authUser.displayName || "Player"}</strong>
            <small>{backendUser?.role || "Account not synced"}</small>
          </div>
        </div>
        <div className="account-actions">
          {accountSyncError && <button type="button" className="secondary-button" onClick={onRetryAccount}>Retry account sync</button>}
          {backendUser && !isEditor && !hasPendingRequest && <button type="button" className="secondary-button"
            onClick={onRequestEditor}>Request Editor Access</button>}
          {hasPendingRequest && <span className="request-pending">Request pending</span>}
          {isAdmin && <button type="button" className="secondary-button" onClick={onAdmin}>
            {adminOpen ? "← Back to Matchday" : "⚙ Admin"}
          </button>}
          {linkedPlayerId && <button type="button" className="secondary-button" disabled={openingOwnProfile}
            onClick={onProfile}>{openingOwnProfile ? "Opening profile…" : "Player Profile"}</button>}
          {onCommunitySettings && <button type="button" className="secondary-button" onClick={onCommunitySettings}>Community settings</button>}
          <button type="button" className="secondary-button" onClick={onSignOut}>Sign Out</button>
        </div>
      </> : <div className="signed-out-account">
        <div><strong>Viewer mode</strong><small>Public read-only access</small></div>
        <div className="account-entry-actions">
          <span className="account-entry-hint">Read-only access</span>
          <button type="button" className="secondary-button" onClick={onSignIn}>Sign In</button>
        </div>
      </div>}
    </section>
  </>;
}

const desktopTabs = [
  ["home", "Home", "⌂"], ["record", "Record", "＋"], ["leaderboard", "Leaderboard", "🏆"],
  ["calendar", "Calendar", "📅"], ["players", "Players", "👥"],
];

const ballersNavIcons = { home: "home", record: "record", leaderboard: "leaderboard", calendar: "calendar", players: "players" };

export function DesktopNavigation({ active, onNavigate, platform }) {
  return <nav className="bottom-nav" aria-label="Matchday tabs">
    {desktopTabs.map(([tab, label, icon]) => <button type="button" key={tab} data-primary-tab={tab}
      aria-current={active === tab ? "page" : undefined} className={active === tab ? "active" : ""}
      onClick={() => onNavigate(tab)}><span aria-hidden="true">{platform ? <BallersIcon name={ballersNavIcons[tab]} /> : icon}</span><small>{label}</small></button>)}
  </nav>;
}

export function DesktopRecord({
  brand, isEditor, editingMatchId, recordForm, recordAction, onCloseRecord, clasico, onRecord, onClasico, archive, total, hasMore, loading, error,
  onOpenMatch, onEditMatch, onDeleteMatch, onMore, onStartRecord, children,
}) {
  return <section className="tab-content">
    <div className="gg-secondary-tabs" role="tablist" aria-label="Record sections">
      <button type="button" role="tab" aria-selected={!clasico} onClick={onRecord}>Match Record</button>
      <button type="button" role="tab" aria-selected={clasico} onClick={onClasico}>El Clásico</button>
    </div>
    {clasico ? children : <>
      <div className="page-title">
        <p className="eyebrow">MATCH DAY</p>
        <h2>{isEditor ? editingMatchId ? "Edit Match" : "Record a Match" : "Match Record"}</h2>
        <p>{isEditor ? "Assign sides, record performances, and let the match tell the story." : `Explore the ${brand.name} archive.`}</p>
        {isEditor && onStartRecord && <button type="button" className="secondary-button" onClick={onStartRecord}>Record Result</button>}
      </div>
      {recordAction ? <div>
        <button type="button" className="secondary-button" onClick={onCloseRecord}>Back to matches</button>
        {recordAction}
      </div> : isEditor && recordForm}
      <section className="section-block">
        <div className="section-heading"><h2>Recent Matches</h2><span className="muted">{total} recorded</span></div>
        {error && <p className="global-message" role="alert">{error}</p>}
        {archive.length ? <div className="match-list">{archive.map(match => <MatchHistoryCard key={match._id}
          match={match} canEdit={isEditor} onOpen={() => onOpenMatch(match._id)} onEdit={() => onEditMatch(match)}
          onDelete={() => onDeleteMatch(match._id)} />)}</div>
          : loading ? <div className="loading-panel">Loading matches…</div>
            : !error && <div className="empty-state">No matches recorded yet.</div>}
        {(error || hasMore) && <button type="button" className="secondary-button" disabled={loading}
          onClick={onMore}>{loading ? "Loading matches…" : error ? "Retry loading matches" : "Load more matches"}</button>}
      </section>
    </>}
  </section>;
}
