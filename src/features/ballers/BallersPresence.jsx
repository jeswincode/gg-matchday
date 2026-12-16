import { useState } from "react";
import Modal from "../../components/Modal";
import BallersHeaderAction from "./BallersHeaderAction";
import BallersIcon from "./BallersIcon";

export default function BallersPresence({ presence, inline = false }) {
  const [open, setOpen] = useState(false);
  const count = presence?.count;
  const countLabel = count === undefined ? "Live Ballers" : count.toLocaleString() + " online";

  return <>
    {inline ? <button className="bl-picker-presence" type="button" aria-haspopup="dialog"
      aria-label={count === undefined ? countLabel : count.toLocaleString() + (count === 1 ? " user online" : " users online")}
      onClick={() => setOpen(true)}>
      <BallersIcon name="players" /><span>{count === undefined ? "Online" : countLabel}</span>
    </button> : <BallersHeaderAction icon="players" label="Live Ballers" preview={countLabel}
      badge={count === undefined ? undefined : count > 999 ? "999+" : count}
      dialog onClick={() => setOpen(true)} />}
    {open && <Modal title="Live Ballers" className="bl-access-dialog" showBrand={false} onClose={() => setOpen(false)}>
      <div className="bl-presence-details">
        {presence ? <>
          <p role="status"><strong>{count.toLocaleString()}</strong> {count === 1 ? "account online" : "accounts online"}</p>
          <p>Signed-in accounts active across Ballers in the last {presence.windowSeconds} seconds.</p>
        </> : <p role="status">The live count is temporarily unavailable.</p>}
      </div>
    </Modal>}
  </>;
}
