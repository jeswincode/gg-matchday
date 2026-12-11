import BallersIcon from "./BallersIcon";

export default function BallersHeaderAction({ icon, label, preview = label, href, onClick, pressed, dialog, badge }) {
  const content = <>
    <BallersIcon name={icon} />
    {badge !== undefined && <span className="bl-action-badge" aria-hidden="true">{badge}</span>}
    <span className="bl-action-preview" aria-hidden="true">{preview}</span>
  </>;
  const props = { className: "bl-round-action bl-header-control", "aria-label": label, onClick };
  return href
    ? <a {...props} href={href}>{content}</a>
    : <button {...props} type="button" aria-pressed={pressed} aria-haspopup={dialog ? "dialog" : undefined}>{content}</button>;
}
