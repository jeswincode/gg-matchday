import { useState } from "react";
import { isSignInWithEmailLink, sendSignInLinkToEmail, signInWithEmailLink } from "firebase/auth";
import { auth } from "../../firebase";
import Modal from "../../components/Modal";
import { WelcomeScreen } from "../../components/StartupExperience";
import { platformBrand, WorkspaceBrand } from "./WorkspaceBrand";

const emailStorageKey = "ballers-sign-in-email";
const emailEnabled = import.meta.env.VITE_BALLERS_EMAIL_LINK === "true";
const actionParameters = ["apiKey", "oobCode", "mode", "continueUrl", "lang"];

function isBallersEmailLink() {
  return Boolean(auth && isSignInWithEmailLink(auth, window.location.href));
}

function emailFromDevice() {
  try { return localStorage.getItem(emailStorageKey) || ""; }
  catch { return ""; }
}

function storeEmail(email) {
  try {
    if (email) localStorage.setItem(emailStorageKey, email);
    else localStorage.removeItem(emailStorageKey);
  } catch { /* The returning user can provide the address again. */ }
}

function entryUrl() {
  const url = new URL(window.location.href);
  for (const parameter of actionParameters) url.searchParams.delete(parameter);
  return url;
}

export function PlatformEntry({ children, title, onClose, closeLabel }) {
  return <WorkspaceBrand.Provider value={platformBrand}>
    <div className="ballers-entry-backdrop"><WelcomeScreen brand={platformBrand} background /></div>
    <Modal title={title} onClose={onClose} closeLabel={closeLabel} className="ballers-entry-panel">
      {children}
    </Modal>
  </WorkspaceBrand.Provider>;
}

export default function CommunitySignIn({ busy, loading, error, onGoogle, onGuest, onClose, invited }) {
  const [confirmation, setConfirmation] = useState(isBallersEmailLink);
  const [email, setEmail] = useState(() => confirmation ? emailFromDevice() : "");
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailMessage, setEmailMessage] = useState("");
  const [emailError, setEmailError] = useState("");
  const disabled = busy || loading || emailBusy;

  async function submitEmail(event) {
    event.preventDefault();
    if (disabled) return;
    const address = email.trim();
    setEmailBusy(true);
    setEmailMessage("");
    setEmailError("");
    try {
      if (confirmation) {
        await signInWithEmailLink(auth, address, window.location.href);
        storeEmail("");
        window.history.replaceState(null, "", entryUrl());
      } else {
        await sendSignInLinkToEmail(auth, address, { url: entryUrl().href, handleCodeInApp: true });
        storeEmail(address);
        setEmailMessage("Check your inbox for a sign-in link. Open it to continue.");
      }
    } catch (failure) {
      setEmailError(failure?.code === "auth/expired-action-code" || failure?.code === "auth/invalid-action-code"
        ? "This link couldn't be used. Request a fresh link."
        : "Email sign-in couldn't complete. Check the address or try again shortly.");
    } finally {
      setEmailBusy(false);
    }
  }

  function requestNewLink() {
    window.history.replaceState(null, "", entryUrl());
    setConfirmation(false);
    setEmailError("");
  }

  return <PlatformEntry title="Your football starts here." onClose={onClose}>
    <p className="ballers-entry-intro">{invited
      ? "Sign in to continue to your community invitation."
      : "Sign in or create an account to record matches and track your game."}</p>
    {(error || emailError) && <p className="ballers-feedback" role="alert">{emailError || error}</p>}
    {auth ? <div className="ballers-sign-in">
      {!confirmation && <button type="button" className="gg-entry-google" onClick={onGoogle} disabled={disabled}>
        <span className="gg-google-g" aria-hidden="true">G</span>
        {busy ? "Opening Google…" : loading ? "Checking your session…" : "Continue with Google"}
      </button>}
      {(emailEnabled || confirmation) && <>
        {!confirmation && <div className="ballers-sign-in-divider"><span>or continue with email</span></div>}
        <form className="ballers-email-form" onSubmit={submitEmail}>
          <label>{confirmation ? "Confirm the email you used" : "Email address"}
            <input name="email" type="email" autoComplete="email" required value={email}
              onChange={event => setEmail(event.target.value)} disabled={disabled} />
          </label>
          <button type="submit" className="secondary-button" disabled={disabled}>
            {emailBusy ? "Please wait…" : confirmation ? "Finish signing in" : "Send sign-in link"}
          </button>
          {emailMessage && <p role="status">{emailMessage}</p>}
          {confirmation && <button type="button" className="secondary-button" disabled={disabled}
            onClick={requestNewLink}>Request a new link</button>}
        </form>
      </>}
    </div> : <p role="status">Sign-in is unavailable in this environment.</p>}
    <div className="ballers-guest-entry">
      <button type="button" className="secondary-button" onClick={onGuest} disabled={busy || emailBusy}>
        Explore GG Matchday as a guest
      </button>
      <small>Read-only access</small>
    </div>
  </PlatformEntry>;
}
