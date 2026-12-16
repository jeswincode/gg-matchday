import { useEffect, useEffectEvent } from "react";

export default function useRevealCompletion(node, active, name, fallbackMs, onComplete) {
  const complete = useEffectEvent(onComplete);
  useEffect(() => {
    if (!active) return;
    let finished = false;
    function finish() {
      if (finished) return;
      finished = true;
      window.clearTimeout(fallback);
      complete();
    }
    const animation = node.current?.getAnimations().find(item => item.animationName === name);
    const fallback = window.setTimeout(finish, animation ? fallbackMs : 0);
    void animation?.finished.then(finish, finish);
    return () => {
      finished = true;
      window.clearTimeout(fallback);
    };
  }, [node, active, name, fallbackMs]);
}
