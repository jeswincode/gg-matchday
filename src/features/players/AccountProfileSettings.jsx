import { useId, useState } from "react";
import CompanionSettings from "../companion/CompanionSettings";
import Modal from "../../components/Modal";
import FootballIdentity from "../communities/FootballIdentity";
import useBallersMobile from "../ballers/useBallersMobile";
import "./account-settings.css";

const signInMethods = { "google.com": "Google", "apple.com": "Apple", password: "Email" };

function AccountOverview({ name, photo, email, role, playerId, providers, onEdit }) {
  const [showEmail, setShowEmail] = useState(false);
  const [copyStatus, setCopyStatus] = useState("");
  const at = email?.lastIndexOf("@") ?? -1;
  const maskedEmail = at > 0 ? "••••••••" + email.slice(at) : "••••••••";

  async function copyId() {
    try {
      await navigator.clipboard.writeText(playerId);
      setCopyStatus("Player ID copied.");
    } catch {
      setCopyStatus("Select your Player ID to copy it.");
    }
  }

  return <>
    <div className="ballers-account-summary">
      {photo ? <img src={photo} alt="" referrerPolicy="no-referrer" />
        : <span aria-hidden="true">{Array.from(name)[0].toUpperCase()}</span>}
      <div><strong>{name}</strong>{playerId && <small>@{playerId}</small>}</div>
    </div>
    <dl className="ballers-account-rows">
      <div><dt>Display name</dt><dd>{name}{onEdit && <button type="button" className="secondary-button" onClick={onEdit}>Edit profile</button>}</dd></div>
      {playerId && <div><dt>Player ID</dt><dd><span>@{playerId}</span>
        <button type="button" className="secondary-button" onClick={copyId}>Copy ID</button>
      </dd></div>}
      {email && <div><dt>Sign-in email</dt><dd><span>{showEmail ? email : maskedEmail}</span>
        <button type="button" className="secondary-button" aria-pressed={showEmail} onClick={() => setShowEmail(value => !value)}>
          {showEmail ? "Hide email" : "Show email"}
        </button>
      </dd></div>}
      {providers.length > 0 && <div><dt>Sign-in methods</dt><dd>{providers.join(", ")}</dd></div>}
      {role && <div><dt>Community role</dt><dd className="gg-account-role">{role}</dd></div>}
    </dl>
    {copyStatus && <p className="muted" role="status">{copyStatus}</p>}
  </>;
}

export default function AccountProfileSettings({
  account, role, linked, theme, onTheme, onOpenPlayer, onEditPlayer, identity, onProfileSaved,
  canEdit, opening, error, onClose, companion, clasicoSide, onCompanionSave,
}) {
  const mobile = useBallersMobile();
  const id = useId();
  const [section, setSection] = useState("account");
  const name = identity?.profile.displayName || account?.displayName || "Player";
  const providers = [...new Set(account?.providerData?.map(item => signInMethods[item.providerId]).filter(Boolean))];
  const sections = [
    { id: "account", label: "Account", content: <AccountOverview name={name} photo={account?.photoURL}
      email={identity?.email || account?.email} role={role} playerId={identity?.profile.username} providers={providers}
      onEdit={identity ? () => openSection("football") : undefined} /> },
    identity && { id: "football", label: "Football profile",
      content: <FootballIdentity identity={identity} onSaved={onProfileSaved} /> },
    onOpenPlayer && (role !== "admin" || (identity && linked)) && { id: "linked", label: "Linked player profile",
      content: <>
        {linked ? <div className="gg-account-setting-actions">
          <button type="button" className="secondary-button" onClick={onOpenPlayer} disabled={opening}>
            {opening ? "Opening profile…" : "View player profile"}
          </button>
          <button type="button" className="secondary-button" onClick={onEditPlayer} disabled={opening}>
            {canEdit ? "Edit player profile" : "Request profile edit"}
          </button>
        </div> : <p className="muted">This account isn’t linked to a player in this community.</p>}
        {error && <p className="global-message" role="alert">{error}</p>}
      </> },
    { id: "appearance", label: "Appearance", content: <>
      <p className="muted">Choose how ballers looks on this device.</p>
      <div className="gg-theme" role="group" aria-label="Account appearance">
        <button type="button" aria-pressed={theme === "dark"} onClick={() => onTheme("dark")}>Dark</button>
        <button type="button" aria-pressed={theme === "golden"} onClick={() => onTheme("golden")}>{mobile ? "Light" : "Gold"}</button>
      </div>
    </> },
    onCompanionSave && { id: "companion", label: "Companion", content:
      <CompanionSettings name={name} look={companion} role={role}
        clasicoSide={clasicoSide} onSave={onCompanionSave} /> },
  ].filter(Boolean);

  function openSection(next) {
    setSection(next);
    // The panel stays mounted so changing sections preserves any draft.
    requestAnimationFrame(() => document.getElementById(id + next)?.focus());
  }

  return <Modal title="Account profile settings" onClose={onClose} className="gg-account-settings" showBrand={false}>
    <div className="ballers-account-layout">
      <nav className="ballers-account-nav" aria-label="Settings sections">
        {sections.map(item => <button type="button" key={item.id} aria-current={section === item.id ? "true" : undefined}
          aria-controls={id + item.id} onClick={() => openSection(item.id)}>{item.label}</button>)}
      </nav>
      <div className="ballers-account-body">
        {sections.map(item => <section key={item.id} id={id + item.id} hidden={section !== item.id}
          tabIndex={-1} aria-labelledby={id + item.id + "-heading"}>
          <h3 id={id + item.id + "-heading"}>{item.id === "account" ? "Account information" : item.label}</h3>
          {item.content}
        </section>)}
      </div>
    </div>
  </Modal>;
}
