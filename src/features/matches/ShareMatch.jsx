import { useState } from "react";
import { date } from "../../lib/format";
import { useWorkspaceBrand } from "../communities/WorkspaceBrand";

export default function ShareMatch({ match }) {
  const brand = useWorkspaceBrand();
  const [feedback, setFeedback] = useState("");
  const [pending, setPending] = useState(false);
  const title = match.teamA.label + " " + match.teamA.score + "–" + match.teamB.score + " " + match.teamB.label;
  const text = title + " · " + brand.name + " · " + date(match.date);
  const current = new URL(window.location.href);
  const url = new URL(current.pathname, current.origin);
  const community = current.searchParams.get("community");
  if (community) url.searchParams.set("community", community);
  url.searchParams.set("tab", "calendar");
  url.searchParams.set("match", match._id);

  async function share() {
    setPending(true);
    setFeedback("");
    try {
      if (navigator.share) await navigator.share({ title, text, url: url.href });
      else {
        await navigator.clipboard.writeText(text + "\n" + url.href);
        setFeedback("Score and match link copied.");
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
    <button type="button" className="secondary-button" disabled={pending} onClick={share}>
      {pending ? "Opening share…" : navigator.share ? "Share score and link" : "Copy score and link"}
    </button>
    {feedback && <p role="status">{feedback}</p>}
  </details>;
}
