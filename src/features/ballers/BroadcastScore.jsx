import { TeamBadge } from "./FixtureSchedule";

export default function BroadcastScore({ names, clubs, teams, score, descriptionId }) {
  const label = score ? names.map((name, side) => name + " " + score[side]).join(", ") : names.join(" versus ");
  const digits = score?.join("").length || 0;
  return <div className="bl-broadcast">
    <span className="bl-sr-only" id={descriptionId}>{label}</span>
    {names.map((name, side) => <div key={side} className="bl-broadcast-side" aria-hidden="true">
      <TeamBadge name={name} crest={clubs?.[side]?.logoUrl || teams?.[side]?.logoUrl} side={side} />
      <span>{name}</span>
    </div>)}
    <b className="bl-mobile-home-score" aria-hidden="true" data-digits={digits > 4 ? "many" : digits}>
      {score ? <><span>{score[0]}</span><i>–</i><span>{score[1]}</span></> : "VS"}
    </b>
  </div>;
}
