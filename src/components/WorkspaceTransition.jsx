import { useWorkspaceBrand } from "../features/communities/WorkspaceBrand.jsx";
import { useEffect, useEffectEvent } from "react";
import CompanionPlayer from "../features/companion/CompanionPlayer";

const timing = { covering: 180, covered: 130, revealing: 230 };
const mobileTiming = { covering: 145, covered: 16, revealing: 140 };

export default function WorkspaceTransition({ workspace, phase, onPhaseDone, mobile }) {
  const finish = useEffectEvent(() => onPhaseDone(phase));
  const duration = (mobile ? mobileTiming : timing)[phase];

  useEffect(() => {
    // The timer also runs if the browser skips an animation.
    const timer = window.setTimeout(finish, duration + (mobile || phase === "covered" ? 0 : 80));
    return () => window.clearTimeout(timer);
  }, [phase, duration, mobile]);

  if (mobile) return <div className="ballers-kick-transition" data-phase={phase} aria-hidden="true"
    style={{ "--kick-duration": duration + "ms" }}>
    <div className="ballers-kick-player"><CompanionPlayer action="volley" facing="right" /></div>
    <span className="ballers-kick-ball" />
  </div>;

  return (
    <div className="gg-workspace-transition" data-workspace={workspace} data-phase={phase}
      style={{ "--shutter-duration": duration + "ms" }} aria-hidden="true">
      <div className="gg-workspace-shutter gg-workspace-shutter--top"
        onAnimationEnd={event => {
          if (event.target === event.currentTarget) onPhaseDone(phase);
        }} />
      <div className="gg-workspace-shutter gg-workspace-shutter--bottom" />
      <div className="gg-workspace-mark">
        <WorkspaceMonogram />
        <span className="gg-workspace-destination">{workspace === "clubs" ? "Clubs" : "Matchday"}</span>
      </div>
    </div>
  );
}

function WorkspaceMonogram() {
  return <span className="gg-workspace-monogram">{useWorkspaceBrand().monogram}</span>;
}
