const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
let resumeTimer = 0;
let swiping = false;
let matchdayActive = false;
let video;
let overlay;

const play = () => {
  if (video.autoplay && !reducedMotion.matches) video.play().catch(() => {});
};

export function pauseBackgroundForSwipe(moving) {
  if (!video) return;
  window.clearTimeout(resumeTimer);
  if (moving) {
    swiping = true;
    syncPlayback();
  } else if (swiping) {
    resumeTimer = window.setTimeout(() => {
      swiping = false;
      syncPlayback();
    }, 180);
  }
}

export function setBackgroundActive(active, omit = false) {
  matchdayActive = active;
  if (omit) {
    if (!video) return;
    window.clearTimeout(resumeTimer);
    swiping = false;
    video.pause();
    video.removeAttribute("src");
    video.load();
    video.remove();
    overlay.remove();
    video = overlay = undefined;
    return;
  }
  if (active && !video) createBackground();
  syncPlayback();
}

function createBackground() {
  const background = document.createElement("video");
  background.id = "gg-background-video";
  background.className = "gg-video-background";
  background.muted = true;
  background.loop = true;
  background.playsInline = true;
  background.preload = "none";
  background.setAttribute("aria-hidden", "true");
  background.tabIndex = -1;
  background.addEventListener("loadeddata", () => { if (video === background) play(); }, { once: true });
  background.addEventListener("error", () => background.classList.add("gg-video-fallback"), { once: true });
  video = background;
  overlay = document.createElement("div");
  overlay.className = "gg-video-overlay";
  overlay.setAttribute("aria-hidden", "true");
  document.body.prepend(overlay, video);
}

function syncPlayback() {
  if (!video) return;
  video.classList.toggle('gg-video-reduced-motion', reducedMotion.matches);
  video.autoplay = matchdayActive && !document.hidden && !swiping && !reducedMotion.matches;
  if (video.autoplay) {
    if (!video.hasAttribute('src')) video.src = '/ggmatchdaybg.mp4';
    play();
  } else video.pause();
}

reducedMotion.addEventListener('change', syncPlayback);
document.addEventListener('visibilitychange', syncPlayback);
