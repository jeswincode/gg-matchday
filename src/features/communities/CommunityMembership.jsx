import { hasInvitation } from "./entryDestination";
import CommunityForm from "./CommunityForm";
import { invitationFromUrl, invitationParts, submitCommunity, validCommunityCode } from "./communityApi";

function enteredInvite(value) {
  if (URL.canParse(value)) return invitationParts(invitationFromUrl(new URL(value)));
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

  const invited = hasInvitation(new URL(window.location.href));
  const create = <section className="ballers-membership-section">
    <h3>Create a community</h3>
    <CommunityForm label="Create community" save={async (data, key) => {
      const created = await submitCommunity("/", { name: data.get("name") }, key);
      enter(created);
      refresh();
    }}>
      <label>Community name<input name="name" required maxLength={100} placeholder="e.g. Rivals United" /></label>
    </CommunityForm>
  </section>;
  return <div className="ballers-membership">
    {!invited && create}
    <section className="ballers-membership-section">
      <h3>Join a community</h3>
      {invited && <p role="status">{invitation ? "Your invitation is ready. Confirm below to join."
        : requestId ? "Send a request for a community admin to approve."
        : "This invitation is incomplete. Paste the full link or ask for a new one."}</p>}
      {!requestId && <div className={invitation ? "bl-join-first" : undefined}>
        <CommunityForm label="Join with code" save={async data => {
          const parts = enteredInvite(String(data.get("code")).trim());
          if (!parts) throw new Error("Paste the complete invitation code or link.");
          const joined = await submitCommunity("/" + parts.id + "/redeem", { token: parts.token }).catch(error => {
            if (error.status === 404) throw new Error("This invite may have expired, been used or be for another account. Check the code or ask for a new invite.");
            throw error;
          });
          enter(joined);
          refresh();
        }}>
          <label>Invitation code<input name="code" required autoComplete="off" spellCheck={false}
            defaultValue={invitation} placeholder="Paste a code or invite link" /></label>
        </CommunityForm>
      </div>}
      {!invitation && <div className={requestId ? "bl-join-first" : undefined}>
        <CommunityForm label="Send join request" save={async data => {
          const value = String(data.get("request")).trim();
          const id = URL.canParse(value) ? new URL(value).searchParams.get("joinCommunity") : value;
          return requestAccess(id);
        }}>
          <label>Join request link or community ID<input name="request" required defaultValue={requestId} autoComplete="off" /></label>
        </CommunityForm>
      </div>}
      {!invited && !identity.foundingAccess && <CommunityForm label="Request to join GG Matchday" save={() => requestAccess(identity.foundingCommunityId)} />}
    </section>
    {invited && create}
  </div>;
}
