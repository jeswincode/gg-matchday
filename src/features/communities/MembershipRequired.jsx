import { useState } from "react";
import EntryPanel from "./EntryPanel";
import { submitCommunity, validCommunityCode } from "./communityApi";

export default function MembershipRequired({ id, onReturn, refresh }) {
  const [status, setStatus] = useState("required");
  const valid = validCommunityCode(id);
  async function request() {
    if (status === "sending") return;
    setStatus("sending");
    try {
      const result = await submitCommunity("/" + id + "/join", {});
      setStatus(result.status);
      if (result.status === "approved") refresh();
    } catch (error) {
      setStatus(error.status === 404 || error.status === 403 ? "unavailable" : "error");
    }
  }
  const titles = { pending: "Awaiting approval", declined: "Request declined", approved: "Checking access" };
  return <EntryPanel title={valid ? titles[status] || "Membership required" : "Invalid community link"}
    onClose={onReturn} closeLabel="Close">
    <p role="status">{!valid ? "Ask a community member for a new link." : ({
      required: "You need access to this community to open the link. If you’ve already requested access, wait for approval.",
      sending: "Sending your request…",
      pending: "An admin needs to approve your request. We’ll open the link when your access is confirmed.",
      approved: "Confirming your membership before opening the link…",
      declined: "Contact a community admin if you think this is a mistake.",
      unavailable: "This community isn’t available to your account. Check the link with the sender.",
      error: "Couldn’t send your request. Check your connection and try again.",
    })[status]}</p>
    {valid && ["required", "sending", "error"].includes(status) &&
      <button className="bl-button" disabled={status === "sending"} onClick={request}>Request access</button>}
    {["pending", "approved"].includes(status) && <button className="bl-button" onClick={refresh}>Check access</button>}
    <button className="bl-entry-link" onClick={onReturn}>Go to communities</button>
  </EntryPanel>;
}
