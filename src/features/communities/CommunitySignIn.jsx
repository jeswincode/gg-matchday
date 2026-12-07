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

export function PlatformEntry({ children, title, onClose, closeLabel, signIn = false }) {
  return <WorkspaceBrand.Provider value={platformBrand}>
    <div className="ballers-entry-backdrop"><WelcomeScreen brand={platformBrand} background /></div>
    <Modal title={title} onClose={onClose} closeLabel={closeLabel} showBrand={!signIn}
      className={signIn ? "ballers-entry-panel ballers-auth-panel" : "ballers-entry-panel"}>
      {children}
    </Modal>
  </WorkspaceBrand.Provider>;
}

export default function CommunitySignIn({ busy, loading, error, onGoogle, onGuest, onClose, invited, compact }) {
  const [confirmation, setConfirmation] = useState(isBallersEmailLink);
  const [mode, setMode] = useState("signIn");
  const [method, setMethod] = useState("providers");
  const [email, setEmail] = useState(() => confirmation ? emailFromDevice() : "");
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailMessage, setEmailMessage] = useState("");
  const [emailError, setEmailError] = useState("");
  const disabled = busy || loading || emailBusy;
  const creating = mode === "create";
  const usingEmail = confirmation || method === "email";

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
    setMethod(emailEnabled ? "email" : "providers");
    setEmailMessage("");
    setEmailError("");
  }

  function switchMethod(next) {
    setMethod(next);
    setEmailError("");
    setEmailMessage("");
  }

  const title = confirmation ? "Confirm your email" : creating ? "Create your account" : "Sign in to Ballers";
  const Container = compact ? Modal : PlatformEntry;
  return <Container title={title} onClose={onClose} signIn showBrand={false} className="mc-account-sheet">
    <div className="ballers-auth-visual" aria-hidden="true">
      <span className="ballers-auth-brand">Ballers</span>
      <p>Your football.<br />Your record.</p>
    </div>
    <div className="ballers-auth-content">
      <p className="ballers-entry-intro">{confirmation ? "Enter the email address you used to request this link."
        : invited ? "Continue to your community invitation."
          : creating ? "Set up a player profile to join your group and track your matches."
            : "Use the same account you already use for your football community."}</p>
      {(error || emailError) && <p className="ballers-feedback" role="alert">{emailError || error}</p>}
      {auth ? <div className="ballers-sign-in">
        {usingEmail ? <form className="ballers-email-form" onSubmit={submitEmail}>
          <label>Email address
            <input name="email" type="email" autoComplete="email" required value={email}
              onChange={event => setEmail(event.target.value)} disabled={disabled} />
          </label>
          <button type="submit" className="ballers-auth-primary" disabled={disabled}>
            {emailBusy ? "Please wait…" : confirmation ? "Finish signing in" : "Send sign-in link"}
          </button>
          {emailMessage && <p className="ballers-auth-notice" role="status">{emailMessage}</p>}
          <button type="button" className="ballers-auth-text" disabled={disabled}
            onClick={confirmation ? requestNewLink : () => switchMethod("providers")}>
            {confirmation ? "Request a new link" : "Back to sign-in options"}
          </button>
        </form> : <>
          <button type="button" className="ballers-auth-provider" onClick={onGoogle} disabled={disabled}>
            <span className="gg-google-g" aria-hidden="true">G</span>
            {busy ? "Opening Google…" : loading ? "Checking your session…" : "Continue with Google"}
          </button>
          {emailEnabled && <button type="button" className="ballers-auth-primary" disabled={disabled}
            onClick={() => switchMethod("email")}>Continue with email</button>}
        </>}
      </div> : <p role="status">Sign-in is unavailable in this environment.</p>}
      {auth && !confirmation && <p className="ballers-auth-switch">
        {creating ? "Already have an account?" : "New here?"}{" "}
        <button type="button" className="ballers-auth-text" disabled={disabled}
          onClick={() => { setMode(creating ? "signIn" : "create"); switchMethod("providers"); }}>
          {creating ? "Sign in" : "Create an account"}
        </button>
      </p>}
      <div className="ballers-guest-entry">
        <button type="button" className="ballers-auth-text" onClick={onGuest} disabled={busy || emailBusy}>
          Explore GG Matchday as a guest
        </button>
        <small>Browse public matches and stats with read-only access.</small>
      </div>
    </div>
  </Container>;
}
