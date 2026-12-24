// Fallback image delivery for older desktop/legacy views. Frequently used
// mobile player avatars choose their optimized URL during React render, so
// the observer never causes a second browser download for those images.
import { cloudinaryImageUrl } from "./lib/imageDelivery";

function optimizeImage(image) {
  if (!(image instanceof HTMLImageElement)) return;

  const rawSource = image.getAttribute("src");
  if (!rawSource) return;

  const isProfileImage = Boolean(
    image.closest(
      ".profile-modal, .player-profile, .player-profile-card, .account-user"
    )
  );

  if (image.decoding !== "async") image.decoding = "async";

  const width = isProfileImage ? 480 : 1200;
  const optimizedSource = cloudinaryImageUrl(rawSource, width);

  if (optimizedSource !== rawSource) {
    image.setAttribute("src", optimizedSource);
  }
}

function optimizeImages(root = document) {
  root.querySelectorAll?.("img").forEach(optimizeImage);

  if (root instanceof HTMLImageElement) {
    optimizeImage(root);
  }
}

function scheduleImageOptimization() {
  const run = () => optimizeImages(document);

  if ("requestIdleCallback" in window) {
    window.requestIdleCallback(run, { timeout: 1200 });
  } else {
    window.setTimeout(run, 0);
  }
}

const observer = new MutationObserver((mutations) => {
  for (const mutation of mutations) {
    for (const node of mutation.addedNodes) {
      if (node.nodeType === Node.ELEMENT_NODE) {
        optimizeImages(node);
      }
    }

    if (
      mutation.type === "attributes" &&
      mutation.target instanceof HTMLImageElement &&
      mutation.attributeName === "src"
    ) {
      optimizeImage(mutation.target);
    }
  }
});

observer.observe(document.documentElement, {
  subtree: true,
  childList: true,
  attributes: true,
  attributeFilter: ["src"],
});

scheduleImageOptimization();
