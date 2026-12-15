import { useId } from "react";
import CommunityForm from "./CommunityForm";
import { submitCommunity } from "./communityApi";

export default function FootballIdentity({ identity, onSaved, setup = false }) {
  const { profile, email, linkNeedsReview } = identity;
  const idHelp = useId();

  return <section className="gg-account-setting">
    <p className="muted">Use one player name and Ballers ID across your communities.</p>
    {setup && email && <p className="ballers-account-email">Signed in as <strong>{email}</strong></p>}
    {linkNeedsReview && <p role="status">An administrator needs to confirm your GG Matchday player link before you can rename that roster profile.</p>}
    <CommunityForm label={setup ? "Continue to communities" : "Save profile"} success="Profile saved." save={async data => {
      const username = String(data.get("username")).trim();
      const number = data.get("number");
      const foot = data.get("foot");
      const result = await submitCommunity("/me", {
        displayName: data.get("name"),
        username,
        ...(foot && { preferredFoot: foot }),
        ...(!setup && {
          bio: data.get("bio"),
          shirtNumber: number ? Number(number) : null,
          preferredPositions: String(data.get("positions")).split(",").map(item => item.trim()).filter(Boolean),
        }),
      }, null, "PATCH");
      onSaved(result);
    }}>
      <div className="community-fields">
        <label>Player name<input required name="name" maxLength={80} defaultValue={profile.displayName} /></label>
        <label>Ballers ID<input name="username" autoComplete="username" spellCheck={false} required
          pattern="[A-Za-z0-9_]{3,30}" maxLength={30} defaultValue={profile.username}
          aria-describedby={idHelp} />
          <small id={idHelp}>Use 3–30 letters, numbers or underscores.</small>
        </label>
        {!setup && <>
        <label>Preferred positions<input name="positions" placeholder="ST, CM" defaultValue={profile.preferredPositions?.join(", ")} /></label>
        <label>Preferred foot<select name="foot" defaultValue={profile.preferredFoot || ""}>
          <option value="">Unspecified</option><option value="left">Left</option><option value="right">Right</option>
          <option value="both">Both</option>
        </select></label>
        <label>Shirt number<input name="number" type="number" min={1} max={99} defaultValue={profile.shirtNumber ?? ""} /></label>
        <label>Bio<textarea name="bio" maxLength={400} defaultValue={profile.bio} /></label>
        </>}
      </div>
    </CommunityForm>
  </section>;
}
