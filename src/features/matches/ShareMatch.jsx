import { useState } from "react";
import { date } from "../../lib/format";
import { useWorkspaceBrand } from "../communities/WorkspaceBrand";
import { matchdayUrl } from "../../lib/matchdayRoutes";

export default function ShareMatch({ match }) {
  const brand = useWorkspaceBrand();
  const [feedback, setFeedback] = useState("");
  const [pending, setPending] = useState(false);
  const title = match.teamA.label + " " + match.teamA.score + "–" + match.teamB.score + " " + match.teamB.label;
  const text = title + " · " + brand.name + " · " + date(match.date);
  const url = matchdayUrl({ tab: "matches", match: match._id }, { share: true });

  async function share(copy = false) {
    setPending(true);
    setFeedback("");
    try {
      if (!copy && navigator.share) await navigator.share({ title, text, url: url.href });
      else {
        await navigator.clipboard.writeText(url.href);
        setFeedback("Match link copied.");
      }
    } catch (error) {
      if (error?.name !== "AbortError") setFeedback("Unable to share automatically. Copy the link below.");
    } finally {
      setPending(false);
    }
  }

  return <details className="gg-match-sharing">
    <summary>Share match</summary>
    <p>{text}</p>
    <label>Match link<input readOnly value={url.href} onFocus={event => event.currentTarget.select()} /></label>
    {!brand.founding && <small>Community membership is required to open the link.</small>}
    {navigator.share && <button type="button" className="secondary-button" disabled={pending} onClick={() => share()}>Share score and link</button>}
    <button type="button" className="secondary-button" disabled={pending} onClick={() => share(true)}>Copy link</button>
    {feedback && <p role="status">{feedback}</p>}
  </details>;
}
