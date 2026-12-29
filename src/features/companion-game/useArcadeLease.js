import { useEffect, useRef } from "react";
export function useArcadeLease(root, close) {
  const closeRef = useRef(close);
  useEffect(() => { closeRef.current = close; }, [close]);
  useEffect(() => {
    const app = document.getElementById("root"), previous = app?.inert, overflow = document.body.style.overflow;
    const focus = document.activeElement;
    if (app) app.inert = true;
    document.body.style.overflow = "hidden";
    root.current?.focus({ preventScroll:true });
    const back=()=>closeRef.current();
    const key=event=>{ if(event.key==="Escape") {event.preventDefault(); back();} };
    window.addEventListener("popstate",back); window.addEventListener("keydown",key);
    return ()=>{ if(app) app.inert=previous; document.body.style.overflow=overflow; window.removeEventListener("popstate",back);window.removeEventListener("keydown",key);focus?.focus?.({preventScroll:true}); };
  }, [root]);
}
