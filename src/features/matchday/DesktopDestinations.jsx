import { requestEarth } from "../earth/entrance";
import { useState } from "react";
import Modal from "../../components/Modal";
import BallersIcon from "../ballers/BallersIcon";
import MobileWrapped from "../wrapped/MobileWrapped";
import useCommunityWorldRelease from "../home/useCommunityWorldRelease";
import "./desktop-destinations.css";

// Desktop presentation only. The existing release checks and Wrapped player
// are reused unchanged. A sealed World does not mount its art or an opener.
export default function DesktopDestinations({ active, scope, communityName, theme, onArchive }) {
  const revealed = useCommunityWorldRelease(active);
  const [worldOpen, setWorldOpen] = useState(false);
  const worldArt = "/floodlights/arcade-world-" + (theme === "gold" ? "gold" : "dark") + ".webp";
  return <section className="bl-desktop-destinations" aria-label="Beyond Matchday" data-journal-reveal="">
    <div className="bl-destination-heading">
      <span>BALLERS EXPERIENCES</span>
      <h2>BEYOND MATCHDAY</h2>
      <p>Your season. Your community. More to explore.</p>
    </div>
    <div className="bl-destination-stage">
      <section className="bl-desktop-season-portal" aria-label="Wrapped season collection">
        <div className="bl-destination-copy">
          <p className="bl-destination-kicker">SEASON COLLECTION</p>
          <h3>YOUR SEASON.<br />YOUR STORY.</h3>
          <p>Revisit your Ballers journey, community milestones and personal highlights.</p>
          <button className="bl-destination-link" type="button" onClick={onArchive}>Wrapped collection <BallersIcon name="right" /></button>
        </div>
        <div className="bl-desktop-wrap-ticket-slot">
          <MobileWrapped key={scope} active={active} scope={scope} communityName={communityName} />
        </div>
      </section>
      {revealed === true ? <section className="bl-desktop-world-portal" data-world-revealed="" aria-label="Community World">
        <img src={worldArt} alt="" loading="lazy" decoding="async" />
        <div className="bl-destination-copy">
          <p className="bl-destination-kicker">COMMUNITY EXPERIENCE</p>
          <h3>COMMUNITY WORLD</h3>
          <p>A new place to explore together. The world is still being built.</p>
          <button type="button" className="bl-destination-link" aria-haspopup="dialog" aria-expanded={worldOpen}
            onClick={() => requestEarth(()=>setWorldOpen(true))}>Open Community World <BallersIcon name="right" /></button>
        </div>
      </section> : <section className="bl-desktop-sealed-portal" aria-label="Sealed New Year gift">
        <div aria-hidden="true" className="bl-desktop-sealed-stage">
          <div className="bl-desktop-sealed-box"><i /><b /><em /></div>
        </div>
        <div className="bl-destination-copy">
          <p className="bl-destination-kicker">NEW YEAR DROP</p>
          <h3>SEALED.</h3>
          <p>Unlocks 1 Jan · 12:00 AM IST.</p>
          <span className="bl-destination-sealed-label"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7"><rect x="6" y="10" width="12" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></svg> Awaiting release</span>
        </div>
      </section>}
    </div>
    {active && revealed === true && worldOpen && <Modal title="Community World" showBrand={false}
      className="bl-desktop-world-preview bl-desktop-world-arrival" onClose={() => setWorldOpen(false)}>
      <div className="bl-desktop-world-coming">
        <img src={worldArt} alt="" />
        <div><p className="bl-destination-kicker">BALLERS WORLD</p><h2>COMING SOON</h2><p>The Community World is still being built.</p></div>
      </div>
    </Modal>}
  </section>;
}
