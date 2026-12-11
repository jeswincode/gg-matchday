import {useState} from 'react';import Modal from './Modal';import useResource from './useResource';import {PlayerButton,Status} from './common';import {rating} from '../lib/format';
import HallOfFame from './HallOfFame';
import {awardName} from '../lib/awards';
export default function Awards({onClose,onPlayer,refreshKey}){const [year,setYear]=useState(new Date().getUTCFullYear()),{data,error,loading}=useResource(`/stats/award-history?year=${year}`,refreshKey);return <Modal title="Awards" onClose={onClose}><label>Season <select value={year} onChange={e=>setYear(Number(e.target.value))}>{[...new Set([new Date().getUTCFullYear(),...(data?.years||[])])].map(y=><option key={y}>{y}</option>)}</select></label>{loading||error?<Status loading={loading} error={error}/>:!data?.awards.length?<Status empty="No finalized awards for this season yet."/>:<div className="gg-award-grid">{data.awards.map(a=><article key={a._id} className="card gg-award"><span className="gg-medal">★</span><p className="eyebrow">{a.month?new Date(Date.UTC(a.year,a.month-1,1)).toLocaleString(undefined,{month:'long',timeZone:'UTC'}):`${a.year} Season`}</p><h3>{awardName(a.type,a.month)}</h3><PlayerButton player={{playerId:a.player,name:a.playerName}} onPlayer={onPlayer}/><strong>{rating(a.value)} <small>{a.metric}</small></strong></article>)}</div>}</Modal>;}

export function SquadAwards({onPlayer, refreshKey, active, mobile, showHall = true}) {
  const now = new Date();
  const currentYear = now.getUTCFullYear();
  const month = now.getUTCMonth() + 1;
  const [year, setYear] = useState(currentYear);
  const [hall, setHall] = useState(false);
  const monthly = useResource(active ? `/stats/awards?year=${currentYear}&month=${month}` : null, refreshKey);
  const yearly = useResource(active ? `/stats/awards?year=${currentYear}` : null, refreshKey);
  const history = useResource(active ? `/stats/award-history?year=${year}` : null, refreshKey);
  const historyYears = [...new Set([currentYear, year, ...(history.data?.years || [])])].sort((a,b) => b-a);
  const current = (title, resource, period) => {
    const winner = resource.data?.winner;
    return <article className="ballers-award-card" key={title}>
      {mobile ? <>
        <h4>{title}</h4>
        <p className="eyebrow">{period}{winner && (winner.finalized || resource.data.provisional === false ? " · Finalized winner" : " · Current leader")}</p>
      </> : <>
        <p className="eyebrow">{winner?.finalized ? "Finalized winner" : "Current leader"} · {period}</p>
        <h4>{title}</h4>
      </>}
      {winner ? <div className="ballers-award-winner">
        <PlayerButton player={{...winner, playerId: winner.playerId || winner.player}} onPlayer={onPlayer} />
        <strong>{rating(winner.value)}</strong>
      </div> : <Status loading={resource.loading} error={resource.error} empty="No eligible rated player yet." />}
    </article>;
  };
  const honours = <>
    {current("Player of the Month", monthly, now.toLocaleString(undefined, {month:"long", timeZone:"UTC"}))}
    {current("Player of the Year", yearly, currentYear)}
  </>;
  return <section className="ballers-squad-awards">
    <h3>Current honours</h3>
    {mobile ? <div className="mc-current-awards">{honours}</div> : honours}
    <div className="ballers-award-heading">
      <h3>Past winners</h3>
      <label>Season <select value={year} onChange={event => setYear(Number(event.target.value))}>
        {historyYears.map(season => <option key={season}>{season}</option>)}
      </select></label>
    </div>
    {history.data?.awards?.length ? <div className="ballers-award-history">
      {history.data.awards.map(award => <article className="ballers-award-card" key={award._id}>
        <p className="eyebrow">{award.month ? new Date(Date.UTC(award.year, award.month - 1, 1))
          .toLocaleString(undefined, {month:"long", timeZone:"UTC"}) : `${award.year} Season`}</p>
        <h4>{awardName(award.type, award.month)}</h4>
        <div className="ballers-award-winner">
          <PlayerButton player={{playerId: award.player, name: award.playerName}} onPlayer={onPlayer} />
          <strong>{rating(award.value)}</strong>
        </div>
      </article>)}
    </div> : <Status loading={history.loading} error={history.error} empty="No finalized awards for this season yet." />}
    {showHall && <>
      <h3>Hall of Fame</h3>
      <button type="button" className="secondary-button" aria-expanded={hall}
        onClick={() => setHall(value => !value)}>{hall ? "Hide all-time records" : "View all-time records"}</button>
      <div hidden={!hall}>{hall && <HallOfFame embedded enabled={active} onPlayer={onPlayer} refreshKey={refreshKey} />}</div>
    </>}
  </section>;
}
