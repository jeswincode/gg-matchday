import { useLayoutEffect, useRef, useState } from "react";
import Modal from "../../components/Modal";

const historyKey = "home-arcade-world";

export default function MobileWorldEntrance({ active, theme }) {
  const opener = useRef(null);
  const [entry, setEntry] = useState(() => window.history.state?.directory === historyKey ? window.history.state : null);
  const open = active && Boolean(entry) && window.history.state?.directory === historyKey;
  const art = "/floodlights/arcade-world-" + (theme === "gold" ? "gold" : "dark") + ".webp";

  // Like the other mobile choice sheets, the entrance owns one same-URL
  // history entry. Back closes it before leaving the Home page.
  useLayoutEffect(() => {
    const onPop = () => setEntry(window.history.state?.directory === historyKey ? window.history.state : null);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  function show() {
    opener.current?.focus({ preventScroll: true });
    if (window.history.state?.directory !== historyKey) {
      window.history.pushState({ directory: historyKey }, "");
    }
    setEntry(window.history.state);
  }

  function close() {
    if (window.history.state?.directory === historyKey) window.history.back();
    else setEntry(null);
  }

  return <>
    <button ref={opener} type="button" className="bl-world-entrance" aria-label="Open Community World"
      aria-haspopup="dialog" aria-expanded={open} onClick={show}>
      <span className="bl-world-tray" aria-hidden="true" />
      <img className="bl-world-console" src={art} alt="" loading="lazy" decoding="async" draggable={false} />
    </button>
    {open && <Modal title="Community World" showBrand={false} className="bl-world-preview" onClose={close} closeLabel="Close Community World" closeIcon="×">
      <div className="bl-world-arrival">
        <div className="bl-world-flight" aria-hidden="true">
          <img src={art} alt="" draggable={false} />
        </div>
        <div className="bl-world-arrival-copy">
          <h3>Coming soon</h3>
          <p>The Community World is still being built.</p>
        </div>
      </div>
    </Modal>}
  </>;
}
