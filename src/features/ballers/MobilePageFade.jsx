import { createPortal } from "react-dom";
import { fadeDuration } from "./useMobilePageFade";

export function MobilePageFade({ phase }) {
  return phase ? createPortal(<div className="ballers-page-fade" data-phase={phase} aria-hidden="true"
    style={{ "--page-fade-duration": `${fadeDuration[phase]}ms` }} />, document.body) : null;
}
