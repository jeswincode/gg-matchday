import { getIdToken, GoogleAuthProvider, reauthenticateWithPopup, reload, updatePassword } from "firebase/auth";

export const ballersPasswordMinimum = 8;

export function supportsBallersPassword(user) {
  return Boolean(user?.emailVerified && user.providerData?.some(item => item.providerId === "google.com"));
}

export async function addBallersPassword(user, password) {
  if (!user.emailVerified || !user.email || password.length < ballersPasswordMinimum) {
    throw new Error("Verify your email and choose a password of at least 8 characters.");
  }
  // Reauthentication proves control of the current Google account before adding another way in.
  const { user: confirmed } = await reauthenticateWithPopup(user, new GoogleAuthProvider());
  if (confirmed.uid !== user.uid) throw new Error("Use the Google account you use for Ballers.");
  // The local emulator does not support account linking through accounts:signUp.
  if (import.meta.env.DEV && user.auth.emulatorConfig) return updatePassword(confirmed, password);
  const idToken = await getIdToken(confirmed, true);
  // Identity Platform supports this link operation even with email enumeration protection enabled.
  const endpoint = new URL("https://identitytoolkit.googleapis.com/v1/accounts:signUp");
  endpoint.searchParams.set("key", user.auth.config.apiKey);
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken, email: confirmed.email, password, returnSecureToken: false }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok || (await response.json()).localId !== user.uid) {
    throw new Error("The password could not be added. Sign in with Google and try again.");
  }
  await reload(user).catch(() => {});
}
