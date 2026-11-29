import CommunityForm from "./CommunityForm";
import { invitationFromUrl, invitationParts, submitCommunity, validCommunityCode } from "./communityApi";

function enteredInvite(value) {
  if (value.startsWith("https://")) return invitationParts(invitationFromUrl(new URL(value)));
  return invitationParts(value);
}

export default function CommunityMembership({ identity, requestId, invitation, refresh, enter }) {
  async function requestAccess(id) {
    if (!validCommunityCode(id)) throw new Error("Enter a valid community ID or join request link.");
    const result = await submitCommunity("/" + id + "/join", {});
    if (result.status === "approved") refresh();
    return {
      approved: "You already have access to " + result.name + ".",
      pending: "Request sent to " + result.name + ".",
      declined: "Your request was declined by " + result.name + ".",
    }[result.status];
  }

  return <section className="card community-panel ballers-membership" aria-labelledby="ballers-membership-heading">
    <h2 id="ballers-membership-heading">Create or join</h2>
    <section className="ballers-membership-section">
      <h3>Create a community</h3>
      <CommunityForm label="Create community" save={async (data, key) => {
        const created = await submitCommunity("/", { name: data.get("name") }, key);
        enter(created);
        refresh();
      }}>
        <label>Community name<input name="name" required maxLength={100} placeholder="e.g. Rivals United" /></label>
      </CommunityForm>
    </section>
    <section className="ballers-membership-section">
      <h3>Join a community</h3>
      <CommunityForm label="Join with code" save={async data => {
        const parts = enteredInvite(String(data.get("code")).trim());
        if (!parts) throw new Error("Paste the complete invitation code or link.");
        const joined = await submitCommunity("/" + parts.id + "/redeem", { token: parts.token });
        enter(joined);
        refresh();
      }}>
        <label>Invitation code<input name="code" required autoComplete="off" spellCheck={false}
          defaultValue={invitation} placeholder="Paste a code or invite link" /></label>
      </CommunityForm>
      <CommunityForm label="Send join request" save={async data => {
        const value = String(data.get("request")).trim();
        const id = value.startsWith("https://") ? new URL(value).searchParams.get("joinCommunity") : value;
        return requestAccess(id);
      }}>
        <label>Join request link or community ID<input name="request" required defaultValue={requestId} autoComplete="off" /></label>
      </CommunityForm>
      {!identity.foundingAccess && <CommunityForm label="Request to join GG Matchday" save={() => requestAccess(identity.foundingCommunityId)} />}
    </section>
  </section>;
}
