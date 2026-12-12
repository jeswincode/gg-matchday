const sessionKey = "gg-ballers-fullscreen";

export const fullscreenUnavailable = "ballers-fullscreen-unavailable";
export const isFullscreen = () => Boolean(document.fullscreenElement || document.webkitFullscreenElement);

export function wantsFullscreen() {
  try { return sessionStorage.getItem(sessionKey) === "1"; }
  catch { return false; }
}

export function rememberFullscreen(enabled) {
  try {
    if (enabled) sessionStorage.setItem(sessionKey, "1");
    else sessionStorage.removeItem(sessionKey);
  } catch { /* Fullscreen still works if session storage is blocked. */ }
}

export async function requestBallersFullscreen() {
  if (isFullscreen()) return;
  const element = document.documentElement;
  const request = element.requestFullscreen || element.webkitRequestFullscreen;
  try {
    if (!request) throw new Error("Fullscreen unavailable");
    await request.call(element);
  } catch {
    window.dispatchEvent(new Event(fullscreenUnavailable));
  }
}
