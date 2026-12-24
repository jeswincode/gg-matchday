import { useId, useState } from "react";
import CompanionSettings from "../companion/CompanionSettings";
import Modal from "../../components/Modal";
import FootballIdentity from "../communities/FootballIdentity";
import { addBallersPassword, ballersPasswordMinimum, supportsBallersPassword } from "../communities/ballersPassword";
import "./account-settings.css";

const signInMethods = { "google.com": "Google", "apple.com": "Apple", password: "Email" };

function BallersPasswordSettings({ account }) {
  const [saving, setSaving] = useState(false);
  const [complete, setComplete] = useState(false);
  const [error, setError] = useState("");

  async function save(event) {
    event.preventDefault();
    if (saving) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const password = String(fields.get("password") || "");
    if (password !== fields.get("confirmPassword")) {
      setError("Enter the same Ballers password in both fields.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await addBallersPassword(account, password);
      form.reset();
      setComplete(true);
    } catch {
      setError("The password couldn’t be added. Confirm your current Google account and try again.");
    } finally {
      setSaving(false);
    }
  }

  if (complete || account.providerData.some(item => item.providerId === "password")) {
    return <p role="status">Email sign-in is available on this Ballers account.</p>;
  }

  return <form className="ballers-email-form" onSubmit={save}>
    <p>Confirm your Google sign-in to add a password to this account and keep your Ballers ID and football history.</p>
    <label>Create a Ballers password<input name="password" type="password" autoComplete="new-password"
      minLength={ballersPasswordMinimum} required disabled={saving} /></label>
    <label>Confirm Ballers password<input name="confirmPassword" type="password" autoComplete="new-password"
      minLength={ballersPasswordMinimum} required disabled={saving} /></label>
    <button type="submit" className="secondary-button" disabled={saving}>{saving ? "Adding password…" : "Add Ballers password"}</button>
    {error && <p role="alert">{error}</p>}
  </form>;
}

function AccountOverview({ name, photo, email, role, playerId, providers, onEdit }) {
  const [showEmail, setShowEmail] = useState(false);
  const [copyStatus, setCopyStatus] = useState("");
  const at = email?.lastIndexOf("@") ?? -1;
  const maskedEmail = at > 0 ? "••••••••" + email.slice(at) : "••••••••";

  async function copyId() {
    try {
      await navigator.clipboard.writeText(playerId);
      setCopyStatus("Ballers ID copied.");
    } catch {
      setCopyStatus("Select your Ballers ID to copy it.");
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
      {playerId && <div><dt>Ballers ID</dt><dd><span>@{playerId}</span>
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
  account, role, linked, onOpenPlayer, onEditPlayer, identity, onProfileSaved,
  canEdit, opening, error, onClose, companion, clasicoSide, onCompanionSave, appearance, initialSection = "account",
  mobilePage = false, mobileCloseLabel = "Back to settings",
}) {
  const id = useId();
  const [section, setSection] = useState(initialSection);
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
    appearance && { id: "appearance", label: "Appearance", content: appearance },
    identity && supportsBallersPassword(account) &&
      { id: "signin", label: "Sign-in", content: <BallersPasswordSettings account={account} /> },
    identity && { id: "pass", label: "Lifetime Pass", content: <>
      <p><strong>{identity.lifetimePass?.active ? "Active" : "Coming soon"}</strong></p>
      <p>One payment. No renewal. Your Ballers Lifetime Pass belongs to your account across communities.</p>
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

  const selectedSection = sections.find(item => item.id === section);
  if (mobilePage && selectedSection) {
    return <Modal title={section === "account" ? "Account information" : selectedSection.label}
      titleAs="h1" className="bl-mobile-you bl-you-account-detail" onClose={onClose} closeLabel={mobileCloseLabel}
      closeIcon="Back" showBrand={false} initialFocusId={id + section}>
      <section id={id + section} tabIndex={-1} className="bl-you-content">{selectedSection.content}</section>
    </Modal>;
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
