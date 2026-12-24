import { useEffect, useEffectEvent, useRef, useState } from "react";
import {
  createUserWithEmailAndPassword, getIdToken, isSignInWithEmailLink, reload, sendEmailVerification,
  sendPasswordResetEmail, sendSignInLinkToEmail, signInWithEmailAndPassword, signInWithEmailLink,
} from "firebase/auth";
import { auth } from "../../firebase";
import { ballersPasswordMinimum } from "./ballersPassword";
import EntryPanel, { Destination } from "./EntryPanel";
import { entryUrl } from "./entryDestination";
import { nextEntryHistory, readEntryHistory } from "./entrySession";

const emailStorageKey = "ballers-sign-in-email";
const emailEnabled = import.meta.env.VITE_BALLERS_EMAIL_LINK === "true";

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

function verificationSettings() {
  return { url: entryUrl().href };
}

export function VerifyBallersEmail({ user, sending, sent, onVerified, onSignOut, deferDialog }) {
  const [pending, setPending] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [resends, setResends] = useState(0);
  const [completedCooldowns, setCompletedCooldowns] = useState(0);
  const emailsSent = Number(sent) + resends;
  const resendEnabled = !sending && completedCooldowns === emailsSent;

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

  return <EntryPanel title="Verify your email" onClose={onSignOut} closeLabel="Sign out" deferDialog={deferDialog}>
    <Destination signedIn />
    <p>{sending ? "Sending a verification link to " : sent || resends ? "We sent a verification link to " : "Verify your email to continue. You can request a link at "}<strong>{user.email}</strong>. Open the link, then return here to finish your profile.</p>
    <div className="ballers-email-form">
      <button type="button" className="bl-button" disabled={Boolean(pending)} onClick={() => void submit("check")}>
        {pending === "check" ? "Checking…" : "I’ve verified my email"}
      </button>
      <button type="button" className="secondary-button" disabled={Boolean(pending) || !resendEnabled}
        onClick={() => void submit("resend")}>{pending === "resend" || sending ? "Sending…" : resendEnabled ? "Resend verification email" : "Resend available shortly"}</button>
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert">{error}</p>}
    </div>
  </EntryPanel>;
}

function PasswordField({ confirm = false, creating, disabled }) {
  const [visible, setVisible] = useState(false);
  const id = confirm ? "confirmPassword" : "password";
  return <div className="bl-entry-field">
    <label htmlFor={id}>{confirm ? "Confirm password" : "Password"}
      {creating && !confirm && <span>At least {ballersPasswordMinimum} characters</span>}
    </label>
    <div className="bl-entry-password">
      <input id={id} name={id} required disabled={disabled} type={visible ? "text" : "password"}
        autoComplete={creating ? "new-password" : "current-password"}
        minLength={creating ? ballersPasswordMinimum : undefined} />
      <button type="button" disabled={disabled} aria-controls={id}
        aria-label={(visible ? "Hide " : "Show ") + (confirm ? "confirmed password" : "password")}
        onMouseDown={event => event.preventDefault()} onClick={() => setVisible(!visible)}>{visible ? "Hide" : "Show"}</button>
    </div>
  </div>;
}

function GoogleMark() {
  return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 48 48">
    <path fill="#FFC107" d="M43.61 20H24V28H35.3A12 12 0 1 1 32.5 15.5L38.2 9.8A20 20 0 1 0 44 24Q44 22 43.61 20"/>
    <path fill="#EA4335" d="M6.3 14.7L12.9 19.5A12 12 0 0 1 32.5 15.5L38.2 9.8A20 20 0 0 0 6.3 14.7"/>
    <path fill="#34A853" d="M24 44Q31.8 44 37.4 38.9L31.2 33.6A12 12 0 0 1 12.8 28.2L6.2 33.3A20 20 0 0 0 24 44"/>
    <path fill="#4285F4" d="M43.6 20H24V28H35.3A12 12 0 0 1 31.2 33.6L37.4 38.9Q44 33 44 24Q44 22 43.6 20"/>
  </svg>;
}

const resetNotice = "If an account uses that email, check your inbox for a password reset link.";

export default function CommunitySignIn({ busy, error, onGoogle, onClose, standalone, onSendingVerification, onVerificationSent, onAuthenticated, clearError }) {
  const [confirmation, setConfirmation] = useState(isBallersEmailLink);
  const [creating, setCreating] = useState(() => readEntryHistory(window.history.state, emailEnabled).creating);
  const [method, setMethod] = useState(() => readEntryHistory(window.history.state, emailEnabled).method);
  const [email, setEmail] = useState(() => confirmation ? emailFromDevice() : "");
  const [emailBusy, setEmailBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [emailError, setEmailError] = useState("");
  const locked = useRef(false);
  const disabled = busy || emailBusy;
  const resetting = method === "reset";
  const link = confirmation || method === "email";
  const providers = !confirmation && method === "providers";
  const resetFeedback = useEffectEvent(() => {
    setEmailError("");
    setNotice("");
    clearError();
  });

  useEffect(() => {
    function restore(event) {
      const restored = readEntryHistory(event.state, emailEnabled);
      setMethod(restored.method);
      setCreating(restored.creating);
      resetFeedback();
    }
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, []);

  function change(next, create = creating) {
    setCreating(create);
    setNotice("");
    setEmailError("");
    clearError();
    const push = next !== method;
    const state = nextEntryHistory(window.history.state, next, create, push);
    window.history[push ? "pushState" : "replaceState"](state, "");
    setMethod(next);
  }

  function back() {
    if (confirmation) {
      window.history.replaceState(null, "", entryUrl());
      setConfirmation(false);
      change(emailEnabled ? "email" : "providers");
    } else window.history.back();
  }

  async function submit(event) {
    event.preventDefault();
    if (disabled || locked.current) return;
    const data = new FormData(event.currentTarget);
    const address = email.trim();
    const settings = verificationSettings();
    locked.current = true;
    setEmailBusy(true);
    setNotice("");
    setEmailError("");
    try {
      if (confirmation) {
        const { user } = await signInWithEmailLink(auth, address, window.location.href);
        storeEmail("");
        window.history.replaceState(null, "", settings.url);
        onAuthenticated(user);
      } else if (link) {
        await sendSignInLinkToEmail(auth, address, { ...settings, handleCodeInApp: true });
        storeEmail(address);
        setNotice("Check your inbox for a sign-in link. Open it to continue.");
      } else if (resetting) {
        await sendPasswordResetEmail(auth, address, settings);
        setNotice(resetNotice);
      } else {
        const password = String(data.get("password") || "");
        if (creating) {
          if (password !== data.get("confirmPassword")) {
            setEmailError("Enter the same password in both fields.");
            return;
          }
          onSendingVerification(true);
          const { user } = await createUserWithEmailAndPassword(auth, address, password);
          onAuthenticated(user);
          try {
            await sendEmailVerification(user, settings);
            onVerificationSent(user.uid);
          } catch { /* Verification offers a manual resend. */ }
        } else {
          const { user } = await signInWithEmailAndPassword(auth, address, password);
          onAuthenticated(user);
        }
      }
    } catch (failure) {
      const code = failure?.code;
      if (resetting && code === "auth/user-not-found") setNotice(resetNotice);
      else setEmailError(code === "auth/network-request-failed" ? "Check your connection and try again."
        : code === "auth/too-many-requests" ? "Too many attempts. Try again later."
        : code === "auth/operation-not-allowed" ? "This sign-in method is currently unavailable."
        : link ? "This link couldn’t be used. Request a fresh link or try again."
        : resetting ? "The request couldn’t be completed. Try again shortly."
        : creating ? "Couldn’t create an account. Check the details or try signing in or resetting your password."
        : "The email or password didn’t match. Try again or reset your password.");
    } finally {
      if (creating) onSendingVerification(false);
      locked.current = false;
      setEmailBusy(false);
    }
  }

  const title = confirmation ? "Confirm your email" : resetting ? "Reset password"
    : creating ? "Create your account" : "Sign in to Ballers";
  const action = confirmation ? "Finish signing in" : link ? "Send sign-in link" : resetting ? "Send reset link"
    : creating ? "Create Ballers account" : "Sign in";
  return <EntryPanel title={title} onClose={onClose} standalone={standalone}>
    {!confirmation && !resetting && <div className="bl-entry-tabs" role="group" aria-label="Account action">
      {["Sign in", "Create account"].map((label, index) =>
        <button type="button" key={label} aria-pressed={creating === Boolean(index)} disabled={disabled}
          onMouseDown={event => event.preventDefault()} onClick={() => change(method, Boolean(index))}>{label}</button>)}
    </div>}
    <Destination creating={creating} />
    {resetting ? <p>Enter your account email to request a reset link.</p>
      : confirmation ? <p>Confirm the address you used to request this link.</p>
      : creating ? <p>Set up your Ballers account first. You’ll join your community separately.</p> : null}
    {auth ? providers ? <div className="bl-entry-options">
      <button type="button" className="bl-entry-google" onClick={onGoogle} disabled={disabled}>
        <GoogleMark />{busy ? "Opening Google…" : "Continue with Google"}
      </button>
      <div className="bl-entry-or" aria-hidden="true">or</div>
      <button type="button" className="bl-button" disabled={disabled} onClick={() => change("password")}>
        <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <rect x="2" y="4.5" width="20" height="15" rx="3"/><path d="m3 6 9 7 9-7"/>
        </svg>Continue with email
      </button>
      {emailEnabled && <button type="button" className="bl-entry-link" disabled={disabled}
        onClick={() => change("email")}>Email me a sign-in link</button>}
    </div> : <form className="bl-entry-form" onSubmit={submit}>
      <label className="bl-entry-field">Email address
        <input name="email" type="email" autoComplete="email" required value={email} autoCapitalize="none"
          onChange={event => setEmail(event.target.value)} disabled={disabled} />
      </label>
      {!resetting && !link && <>
        <PasswordField key={String(creating)} creating={creating} disabled={disabled} />
        {creating && <PasswordField confirm creating disabled={disabled} />}
      </>}
      <button className="bl-button" disabled={disabled} type="submit">
        {emailBusy ? resetting || method === "email" ? "Sending…" : creating ? "Creating account…" : "Signing in…" : action}
      </button>
      <div className="bl-entry-links">
        <button type="button" className="bl-entry-link" disabled={disabled} onClick={back}>
          {confirmation ? emailEnabled ? "Request a new link" : "Back to sign-in options" : resetting ? "← Back to sign in" : "← Back to options"}
        </button>
        {!creating && !resetting && !link && <button type="button" className="bl-entry-link" disabled={disabled}
          onClick={() => change("reset")}>Forgot password?</button>}
      </div>
    </form> : <p role="status">Sign-in is unavailable in this environment.</p>}
    {notice && <p role="status">{notice}</p>}
    {(error || emailError) && <p role="alert">{emailError || error}</p>}
  </EntryPanel>;
}
