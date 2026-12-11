import BallersIcon from "./BallersIcon";
import { ballersMark } from "./entryAppearance";

export default function BallersAppFooter({ theme, onArena, backLabel = "Back to community picker", communityName }) {
  return <footer id="ballers-app" className="bl-app-footer" aria-labelledby="ballers-app-title" tabIndex={-1}>
    <div className="bl-app-footer-inner">
      <div className="bl-app-footer-top">
        <div className="bl-app-footer-brand">
          <a href="/" className="bl-app-footer-home" aria-label="Ballers home">
            <img src={ballersMark(theme)} alt="" width="52" height="52" />
          </a>
          <p>Made by Jeswin</p>
          {communityName && <section className="bl-journal-about" aria-labelledby="journal-about">
            <h2 id="journal-about" tabIndex={-1}>About {communityName}</h2>
            <p>Follow {communityName}’s football fixtures, match reports, and player records on Ballers.</p>
          </section>}
        </div>
        <div className="bl-app-footer-download">
          <h2 id="ballers-app-title">Get the Ballers app</h2>
          <button type="button" className="bl-button" disabled aria-describedby="ballers-download-status">
            <BallersIcon name="download" /> Download Ballers
          </button>
          <p id="ballers-download-status">Coming soon</p>
        </div>
        <button type="button" className="bl-round-action" aria-label={backLabel} onClick={onArena}>
          <BallersIcon name="up" />
        </button>
      </div>
      <div className="bl-app-footer-wordmark" aria-hidden="true">BALLERS<span>.</span></div>
    </div>
  </footer>;
}
