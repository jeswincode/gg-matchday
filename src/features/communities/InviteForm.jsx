import { useState } from "react";
import { invitationFromUrl, invitationParts, validCommunityCode } from "./entryDestination";

export default function InviteForm({ onOpen }) {
  const [error, setError] = useState("");
  function join(event) {
    event.preventDefault();
    const value = String(new FormData(event.currentTarget).get("invite")).trim();
    let code = value;
    let request = value;
    if (URL.canParse(value)) {
      const link = new URL(value);
      code = invitationFromUrl(link);
      request = link.searchParams.get("joinCommunity") || "";
    }
    const destination = new URL(window.location.href);
    destination.hash = "";
    destination.searchParams.delete("joinCommunity");
    if (invitationParts(code)) destination.hash = new URLSearchParams({ invite: code }).toString();
    else if (validCommunityCode(request)) {
      destination.searchParams.set("joinCommunity", request);
    } else {
      setError("Paste a complete Ballers invite link, invitation code or community ID.");
      return;
    }
    onOpen(event, destination);
  }

  return <form className="bl-invite-form" onSubmit={join}>
    <p>Paste your link, code or community ID. Sign in next to finish joining.</p>
    <label htmlFor="uf-invite-code">Invite link or code</label>
    <div className="uf-input-row">
      <input id="uf-invite-code" name="invite" type="text" placeholder="Paste here" required maxLength={2048} spellCheck={false} autoComplete="off"
        aria-describedby={error ? "uf-invite-error" : undefined} onChange={() => setError("")} />
      <button type="submit" className="uf-button">Continue</button>
    </div>
    {error && <p id="uf-invite-error" role="alert">{error}</p>}
  </form>;
}
