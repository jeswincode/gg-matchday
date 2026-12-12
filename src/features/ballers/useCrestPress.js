import { useEffect, useRef } from "react";
import { requestBallersFullscreen } from "./fullscreenPreference";

const doublePressDelay = 340;

export default function useCrestPress(onPress) {
  const pending = useRef(0);
  useEffect(() => () => window.clearTimeout(pending.current), []);

  return {
    onClick(event) {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      if (pending.current) {
        window.clearTimeout(pending.current);
        pending.current = 0;
        if (event.detail !== 0) {
          void requestBallersFullscreen();
          return;
        }
      }
      if (event.detail === 0) {
        onPress?.();
        return;
      }
      if (onPress) pending.current = window.setTimeout(() => {
        pending.current = 0;
        onPress();
      }, doublePressDelay);
    },
    onKeyDown(event) {
      if (event.key !== "Enter" || !event.altKey || event.repeat) return;
      event.preventDefault();
      window.clearTimeout(pending.current);
      pending.current = 0;
      void requestBallersFullscreen();
    },
    "aria-keyshortcuts": "Alt+Enter",
  };
}
