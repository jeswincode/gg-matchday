import { useEffect, useState } from "react";
import {
  createUserWithEmailAndPassword, getIdToken, isSignInWithEmailLink, reload, sendEmailVerification,
  sendPasswordResetEmail, sendSignInLinkToEmail, signInWithEmailAndPassword, signInWithEmailLink,
} from "firebase/auth";
import { auth } from "../../firebase";
import { ballersPasswordMinimum } from "./ballersPassword";
import Modal from "../../components/Modal";
import { WelcomeScreen } from "../../components/StartupExperience";
import { platformBrand, WorkspaceBrand } from "./WorkspaceBrand";
import BallersArena from "../ballers/BallersArena";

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

function verificationSettings() {
  return { url: entryUrl().href };
}

export function PlatformEntry({ children, title, onClose, closeLabel, deferDialog }) {
  return <WorkspaceBrand.Provider value={platformBrand}>
    <div className="ballers-entry-backdrop"><WelcomeScreen brand={platformBrand} background /></div>
    {!deferDialog && <Modal title={title} onClose={onClose} closeLabel={closeLabel} className="ballers-entry-panel">
      {children}
    </Modal>}
  </WorkspaceBrand.Provider>;
}

export function VerifyBallersEmail({ user, sent, onVerified, onSignOut, deferDialog }) {
  const [pending, setPending] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [resends, setResends] = useState(0);
  const [completedCooldowns, setCompletedCooldowns] = useState(0);
  const emailsSent = Number(sent) + resends;
  const resendEnabled = completedCooldowns === emailsSent;

  // Let people recover when the first email is delayed without repeatedly sending in one session.
  useEffect(() => {
    if (!emailsSent) return;
    const timer = window.setTimeout(() => setCompletedCooldowns(emailsSent), 30000);
    return () => window.clearTimeout(timer);
  }, [emailsSent]);

  async function submit(action) {
    if (pending) return;
    setPending(action);
    setNotice("");
    setError("");
    try {
      if (action === "resend") {
        await sendEmailVerification(user, verificationSettings());
        setResends(value => value + 1);
        setNotice("Verification email sent. Check your inbox.");
      } else {
        await reload(user);
        if (!user.emailVerified) setNotice("Your email is still waiting for verification. Open the link in your inbox and try again.");
        else {
          await getIdToken(user, true);
          onVerified(user);
        }
      }
    } catch {
      setError("Ballers couldn’t complete the request. Try again in a moment.");
    } finally {
      setPending("");
    }
  }

  return <PlatformEntry title="Verify your email" onClose={onSignOut} closeLabel="Sign out" deferDialog={deferDialog}>
    <p>Verify <strong>{user.email}</strong> using the link in your email before continuing to your Ballers profile.</p>
    <div className="ballers-email-form">
      <button type="button" className="bl-button" disabled={Boolean(pending)} onClick={() => void submit("check")}>
        {pending === "check" ? "Checking…" : "I’ve verified my email"}
      </button>
      <button type="button" className="secondary-button" disabled={Boolean(pending) || !resendEnabled}
        onClick={() => void submit("resend")}>Resend verification email</button>
      <button type="button" className="ballers-auth-text" disabled={Boolean(pending)} onClick={onSignOut}>Sign out</button>
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert">{error}</p>}
    </div>
  </PlatformEntry>;
}

export default function CommunitySignIn({ busy, error, onGoogle, onClose, invited, onVerificationSent }) {
  const [confirmation, setConfirmation] = useState(isBallersEmailLink);
  const [mode, setMode] = useState("signIn");
  const [method, setMethod] = useState("providers");
  const [email, setEmail] = useState(() => confirmation ? emailFromDevice() : "");
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailMessage, setEmailMessage] = useState("");
  const [emailError, setEmailError] = useState("");
  const disabled = busy || emailBusy;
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

  const passwordForm = method === "password" || method === "reset";
  const resetting = method === "reset";

  async function submitPassword(event) {
    event.preventDefault();
    if (disabled) return;
    const data = new FormData(event.currentTarget);
    const address = email.trim();
    setEmailBusy(true);
    setEmailMessage("");
    setEmailError("");
    try {
      if (resetting) {
        await sendPasswordResetEmail(auth, address, verificationSettings());
        setEmailMessage("If an account uses that email, check your inbox for a password reset link.");
      } else {
        const password = String(data.get("password") || "");
        if (creating) {
          if (password !== data.get("confirmPassword")) {
            setEmailError("Enter the same Ballers password in both fields.");
            return;
          }
          const { user } = await createUserWithEmailAndPassword(auth, address, password);
          try {
            await sendEmailVerification(user, verificationSettings());
            onVerificationSent(user.uid);
          } catch { /* The verification screen offers an explicit resend. */ }
        } else {
          await signInWithEmailAndPassword(auth, address, password);
        }
      }
    } catch (failure) {
      const message = failure?.code === "auth/too-many-requests" ? "Too many attempts. Try again later."
        : failure?.code === "auth/operation-not-allowed" ? "Email and password sign-in is currently unavailable."
          : resetting ? "The request couldn’t be completed. Try again shortly."
            : creating ? "The account couldn’t be created. Check the details or try signing in or resetting your password."
              : "The email or password didn’t match. Try again or reset your password.";
      setEmailError(message);
    } finally {
      setEmailBusy(false);
    }
  }

  const title = confirmation ? "Confirm your email" : resetting ? "Reset your Ballers password"
    : creating ? "Create your account" : "Sign in to Ballers";
  return <Modal title={title} onClose={onClose} closeLabel="Close sign-in" closeIcon="×" showBrand={false} className="bl-auth-dialog">
    <div className="bl-auth-visual" aria-hidden="true">
      <BallersArena />
      <span className="bl-auth-mark">BALLERS<span>.</span></span>
      <p>Your football.<br />On the record.</p>
    </div>
    <div className="bl-auth-body">
      {!confirmation && !resetting && <div className="bl-auth-choices" role="group" aria-label="Account action">
        {[["signIn", "Log in"], ["create", "Sign up"]].map(([key, label]) =>
          <button type="button" key={key} aria-pressed={mode === key} disabled={disabled}
            onClick={() => { setMode(key); switchMethod("providers"); }}>{label}</button>)}
      </div>}
      <p className="ballers-entry-intro">{resetting ? "Enter the email address on your Ballers account."
        : confirmation ? "Enter the email address you used to request this link."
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
          <button type="submit" className="bl-button" disabled={disabled}>
            {emailBusy ? "Please wait…" : confirmation ? "Finish signing in" : "Send sign-in link"}
          </button>
          {emailMessage && <p className="ballers-auth-notice" role="status">{emailMessage}</p>}
          <button type="button" className="ballers-auth-text" disabled={disabled}
            onClick={confirmation ? requestNewLink : () => switchMethod("providers")}>
            {confirmation ? "Request a new link" : "Back to sign-in options"}
          </button>
        </form> : passwordForm ? <form key={method + mode} className="ballers-email-form" onSubmit={submitPassword}>
          <label>Email address<input name="email" type="email" autoComplete="email" required value={email}
            onChange={event => setEmail(event.target.value)} disabled={disabled} /></label>
          {!resetting && <>
            <label>{creating ? "Create a Ballers password" : "Ballers password"}
              <input name="password" type="password" autoComplete={creating ? "new-password" : "current-password"}
                minLength={creating ? ballersPasswordMinimum : undefined} required disabled={disabled} />
            </label>
            {creating && <label>Confirm Ballers password<input name="confirmPassword" type="password"
              autoComplete="new-password" minLength={ballersPasswordMinimum} required disabled={disabled} /></label>}
          </>}
          <button type="submit" className="bl-button" disabled={disabled}>
            {emailBusy ? "Please wait…" : resetting ? "Send reset link" : creating ? "Create Ballers account" : "Log in"}
          </button>
          {emailMessage && <p className="ballers-auth-notice" role="status">{emailMessage}</p>}
          {!creating && !resetting && <button type="button" className="ballers-auth-text" disabled={disabled}
            onClick={() => switchMethod("reset")}>Forgot your password?</button>}
          <button type="button" className="ballers-auth-text" disabled={disabled}
            onClick={() => switchMethod(resetting ? "password" : "providers")}>
            {resetting ? "Back to login" : "Back to sign-in options"}
          </button>
        </form> : <>
          <button type="button" className="ballers-auth-provider" onClick={onGoogle} disabled={disabled}>
            <span className="gg-google-g" aria-hidden="true">G</span>
            {busy ? "Opening Google…" : "Continue with Google"}
          </button>
          <button type="button" className="bl-button" disabled={disabled}
            onClick={() => switchMethod("password")}>Continue with email</button>
          {emailEnabled && <button type="button" className="ballers-auth-text" disabled={disabled}
            onClick={() => switchMethod("email")}>Email me a sign-in link</button>}
        </>}
      </div> : <p role="status">Sign-in is unavailable in this environment.</p>}
    </div>
  </Modal>;
}
