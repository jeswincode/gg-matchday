import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './refined-v2.css'
import './v1.2-performance.js'
import './v1.2-polish.css'
import './video-background.css'
import './components/ui/match-history.css'
import './components/features.css'
import './own-goals-ui.css'
import './news-scroll.css'
import './components/notifications.css'
import App from './App.jsx'
import { ballersEnabled } from './features/ballers/useBallersMobile'
import CommunityPortal from './features/communities/CommunityPortal.jsx'

if (ballersEnabled) {
  document.documentElement.dataset.ballers = "";
} else {
  document.getElementById("bl-first-frame")?.remove();
  document.title = "GG Matchday · Football Journal";
  const icon = document.getElementById("gg-favicon");
  icon.href = document.documentElement.dataset.theme === "golden" ? icon.dataset.gold : icon.dataset.dark;
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <>
      {ballersEnabled ? <CommunityPortal Matchday={App} /> : <App />}
      {!ballersEnabled && <footer className="pr-footer">Made by <strong>Jeswin</strong></footer>}
    </>
  </StrictMode>,
)
import './mobile-ux.css'
import './components/database-health.css';
import './features/admin/gg-admin.css';

import './gold-theme-refined.css';
import './features/clubs/clubs-mode.css';
import './matchday-signature.css';
import './matchday-motion.css';
import './features/ballers/ballers-mobile.css';

import "./features/ballers/ballers-redesign.css";
import "./features/ballers/ballers-immersive.css";
import "./features/ballers/ballers-matte.css";
import "./features/matchday/matchday.css";
import "./features/ballers/ballers-signed-in-mobile.css";
import "./features/ballers/mobile-product.css";
import "./features/ballers/mobile-navigation.css";

import "./features/ballers/mobile-analytics.css";
import "./features/matchday/desktop.css";
import "./features/matchday/stadium.css";
import "./features/matchday/rooms.css";
import "./features/matchday/broadcast.css";
import "./features/matchday/studios.css";

import "./features/matchday/desktop-refinement.css";
