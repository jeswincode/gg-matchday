import BallersIcon from "./BallersIcon";
import { ballersMark } from "./entryAppearance";

export default function CommunityCredits({ theme, onArena }) {
  return <footer id="ballers-credits" className="bl-community-credits" aria-labelledby="ballers-credits-title" tabIndex={-1}>
    <div className="bl-credits-inner">
      <img src={ballersMark(theme)} alt="" className="bl-credits-mark" width="64" height="64" />
      <h2 id="ballers-credits-title">Ballers credits</h2>
      <p>Made by Jeswin</p>
      <div className="bl-credits-wordmark" aria-hidden="true">BALLERS<span>.</span></div>
      <button type="button" className="bl-round-action" aria-label="Back to community picker" onClick={onArena}>
        <BallersIcon name="up" />
      </button>
    </div>
  </footer>;
}
