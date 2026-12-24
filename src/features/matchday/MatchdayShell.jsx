import BallersIcon from "../ballers/BallersIcon";
import useDockSwipe from "./useDockSwipe";

const destinations = [
  ["home", "Home", "home"], ["matches", "Matches", "calendar"], ["rankings", "Rankings", "leaderboard"],
  ["players", "Players", "players"], ["clubs", "Clubs", "clubs"],
];

export function MatchdayNavigation({ active, navigate }) {
  return <nav className="mc-nav" aria-label="Main navigation">
    {destinations.map(([tab, label, icon]) => <button key={tab} type="button" data-primary-tab={tab}
      aria-current={active === tab ? "page" : undefined} onClick={() => navigate(tab)}>
      <BallersIcon name={icon} /><span>{label}</span>
    </button>)}
  </nav>;
}

const mobileDestinations = [
  ...destinations.filter(([tab]) => tab !== "players"),
  ["you", "You", "profile"],
];

const dockTabs = mobileDestinations.map(([tab]) => tab);

export function BallersMobileDock({ active, navigate, onAccount, swipe, signedIn }) {
  const openTab = tab => tab === "you" ? onAccount() : navigate(tab);
  useDockSwipe(swipe, dockTabs, active, openTab);
  return <div className="bl-phone-dock-layer" data-signed-in={signedIn || undefined}><nav className="bl-phone-dock" aria-label="Ballers mobile navigation" data-companion-surface="matchday-dock"
    data-signed-in={signedIn || undefined} data-no-tab-swipe>
    {mobileDestinations.map(([tab, label, icon]) => <button key={tab} type="button" data-primary-tab={tab}
      aria-current={active === tab ? "page" : undefined}
      aria-haspopup={tab === "you" ? "dialog" : undefined}
      id={tab === "you" ? "bl-dock-you" : undefined} data-mobile-you-return={tab === "you" ? "" : undefined}
      onClick={tab === "you" ? onAccount : () => openTab(tab)}>
      {tab === "you" && signedIn ? <i className="bl-pass-mark" aria-hidden="true" /> : <BallersIcon name={icon} />}
      <span>{label}</span>
    </button>)}
  </nav></div>;
}

export function AppearanceSettings({ preferences, change, mobile }) {
  return <div className="mc-settings">
    <label>Theme <select value={preferences.mode} onChange={event => change("mode", event.target.value)}>
      <option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option>
    </select></label>
    <label><input type="checkbox" checked={Boolean(preferences.gold)} onChange={event => change("gold", event.target.checked)} /> Club Gold accent</label>
    <label><input type="checkbox" checked={preferences.gaffer !== false} onChange={event => change("gaffer", event.target.checked)} /> {mobile ? "Show Home illustration" : "Show Gaffer"}</label>
    <label><input type="checkbox" checked={preferences.companion !== false} onChange={event => change("companion", event.target.checked)} /> Show GG Companion when signed in</label>
  </div>;
}

export function Gaffer({ children }) {
  return <aside className="mc-gaffer">
    <svg viewBox="0 0 20 20" width="40" height="40" shapeRendering="crispEdges" aria-hidden="true">
      <path fill="#20382c" d="M5 2h9v2h3v3h-3v5h2v5h-2v2h-3v-2H8v2H5v-3H3v-4h3V9H4V5h1Z" />
      <path fill="#a5dc68" d="M6 3h7v2h3v1H5V5h1Zm0 9h7v2h2v2h-3v1H6v-2H4v-2h2Z" />
      <path fill="#edb68a" d="M6 7h7v4h-2v1H8v-1H6Zm9 6h3v3h-3Z" />
      <path fill="#20382c" d="M7 8h1v1H7zm4 0h1v1h-1z" />
      <path fill="#f4db9a" d="M8 13h3v2H8zm8 0h2v1h-2z" />
    </svg>
    <div>{children}</div>
  </aside>;
}
