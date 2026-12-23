import { useSeasonCalendar } from "../lib/useSeasonCalendar.js";
import { SEASON_TIME_ZONE } from "../../shared/seasonCalendar.js";
import SeasonShowcase from "../features/matchday/SeasonShowcase";
import { HighlightRail } from "../features/ballers/MobileUI";
import {useId,useState} from 'react';import Modal from './Modal';import useResource from './useResource';import {PlayerButton,Status} from './common';import {rating} from '../lib/format';
import HallOfFame from './HallOfFame';
import {awardName, formatAwardValue} from '../lib/awards';
import { HonourRow } from "../features/matchday/MobileRankingPage";
export default function Awards({onClose,onPlayer,refreshKey}){const {year:currentYear,month}=useSeasonCalendar(),[selected,setYear]=useState(null),year=selected??currentYear,{data,error,loading}=useResource(`/stats/award-history?year=${year}`,`${refreshKey}:${currentYear}:${month}`);return <Modal title="Awards" onClose={onClose}><label>Season <select value={year} onChange={e=>setYear(Number(e.target.value))}>{[...new Set([currentYear,...(data?.years||[])])].map(y=><option key={y}>{y}</option>)}</select></label>{loading||error?<Status loading={loading} error={error}/>:!data?.awards?.length&&!data?.unawardedMonths?.length?<Status empty="No finalized awards for this season yet."/>:<><div className="gg-award-grid">{data.awards.map(a=><article key={a._id} className="card gg-award"><span className="gg-medal">★</span><p className="eyebrow">{a.month?new Date(Date.UTC(a.year,a.month-1,1)).toLocaleString(undefined,{month:'long',timeZone:'UTC'}):`${a.year} Season`}</p><h3>{awardName(a.type,a.month)}</h3><PlayerButton player={{playerId:a.player,name:a.playerName}} onPlayer={onPlayer}/><strong>{rating(a.value)} <small>{a.metric}</small></strong></article>)}</div><UnawardedMonths months={data?.unawardedMonths} year={year}/></>}</Modal>;}

const insufficient = "Not enough matches played this month";
const monthName = (year, month) => new Date(Date.UTC(year, month - 1, 1)).toLocaleString(undefined, { month: "long", timeZone: "UTC" });
function UnawardedMonths({ months = [], year }) {
  if (!months.length) return null;
  return <div className="bl-ranking-feature-list" aria-label="Months without awards">
    {months.map(month => <article key={month} className="ballers-award-card">
      <h4>{monthName(year, month)} {year}</h4>
      <p className="muted">{insufficient}</p>
    </article>)}
  </div>;
}

function MobileAwards({ voting, year, onSeason, years, currentYear, monthLabel, monthly, yearly, history, showHall, hall, setHall, onPlayer, refreshKey, active }) {
  const seasonId = useId();
  const ballots = useResource(active && voting?.linked && year === currentYear ? "/matches/pending-votes" : null, refreshKey);
  const pending = ballots.data?.filter(match => !voting.saved?.has(String(match._id)));
  const current = [["Player of the Month", monthly, monthLabel], ["Player of the Year", yearly, String(currentYear)]];
  const featured = current.find(([, resource]) => resource.data?.winner);
  const currentHonours = <section className="bl-honours-section" aria-label="Current honours">
    <h2>Current honours</h2>
    <HighlightRail className="bl-ranking-feature-list bl-trophy-rail" label="Current leaders"
      count={monthly.data?.winner && yearly.data?.winner ? 2 : 1}>
      {current.map(item => {
        const [title, resource, period] = item;
        const winner = resource.data?.winner;
        const finalized = winner?.finalized || resource.data?.provisional === false;
        const state = resource.loading ? "Loading…" : resource.error || (title === "Player of the Month" && resource.data?.insufficientMatches ? insufficient : finalized
          ? winner ? "Finalized winner" : "No result recorded"
          : winner ? "Current leader · Winner not announced" : "Winner not announced");
        return <HonourRow key={title} rowId={`bl-current-award-${period}`} title={title} featured={item === featured}
          player={winner && { ...winner, playerId: winner.playerId || winner.player }}
          value={winner && Number.isFinite(winner.value) ? rating(winner.value) : null}
          note={`${period} · ${state}`} onPlayer={onPlayer} />;
      })}
    </HighlightRail>
  </section>;
  return <div className="bl-season-awards">
    <div className="bl-ranking-season">
      <label htmlFor={seasonId}>Season</label>
      <select id={seasonId} value={year} onChange={event => onSeason(Number(event.target.value))}>
        {years.map(value => <option key={value}>{value}</option>)}
      </select>
    </div>
    {pending?.length > 0 && <button type="button" className="bl-open-vote" id="bl-awards-vote"
      data-mobile-ranking-return onClick={event => {
        event.currentTarget.focus({ preventScroll: true });
        voting.onVote(pending[0]._id);
      }}>
      <strong>Vote for Player of the Match</strong>
      <span>{pending[0].name}{pending.length > 1 && " · " + pending.length + " open ballots"}</span>
    </button>}
    <SeasonShowcase key={year} year={year} awards={history.data?.awards} />
    {year === currentYear && currentHonours}
    <section className="bl-honours-section" aria-label="Recorded awards">
      <h2>Recorded awards</h2>
      {history.data?.awards?.length ? <ul className="bl-ranking-feature-list">
        {history.data.awards.map(award => <HonourRow key={award._id} rowId={`bl-award-${award._id}`}
          title={awardName(award.type, award.month)}
          player={{ playerId: award.player, name: award.playerName }}
          value={formatAwardValue(award.value, award.metric)}
          note={[award.month ? new Date(Date.UTC(award.year, award.month - 1, 1)).toLocaleString(undefined, {
            month: "long", timeZone: "UTC",
          }) : String(award.year), award.metric].filter(Boolean).join(" · ")} onPlayer={onPlayer} />)}
      </ul> : !history.data?.unawardedMonths?.length && <Status loading={history.loading} error={history.error} empty="No recorded awards for this season." />}
      <UnawardedMonths months={history.data?.unawardedMonths} year={year} />
    </section>
    {year === currentYear && showHall && <section className="bl-honours-section">
      <h2>Hall of Fame</h2>
      <button type="button" className="bl-ranking-text-action" aria-expanded={hall} data-no-tab-swipe
        onClick={() => setHall(value => !value)}>{hall ? "Hide all-time records" : "View all-time records"}</button>
      {hall && <HallOfFame embedded polished enabled={active} onPlayer={onPlayer} refreshKey={refreshKey} />}
    </section>}
  </div>;
}

export function SquadAwards({voting, onPlayer, refreshKey, active, mobile, polished, season, onSeason, hallOpen, onHallOpen, showHall = true}) {
  const { now, year: currentYear, month } = useSeasonCalendar();
  const [localYear, setLocalYear] = useState(null);
  const year = polished && Number.isInteger(season) ? season : localYear ?? currentYear;
  const setYear = polished && onSeason ? onSeason : setLocalYear;
  const [localHall, setLocalHall] = useState(false);
  const hall = polished && onHallOpen ? hallOpen : localHall;
  const setHall = polished && onHallOpen ? onHallOpen : setLocalHall;
  const currentActive = active && (!polished || year === currentYear);
  const monthly = useResource(currentActive ? `/stats/awards?year=${currentYear}&month=${month}` : null, refreshKey);
  const yearly = useResource(currentActive ? `/stats/awards?year=${currentYear}` : null, refreshKey);
  const history = useResource(active ? `/stats/award-history?year=${year}` : null, `${refreshKey}:${currentYear}:${month}`);
  const historyYears = [...new Set([currentYear, year, ...(history.data?.years || [])])].sort((a,b) => b-a);
  const monthLabel = now.toLocaleString(undefined, { month: "long", timeZone: SEASON_TIME_ZONE });
  if (polished) return <MobileAwards voting={voting} year={year} onSeason={setYear} years={historyYears} currentYear={currentYear}
    monthLabel={monthLabel} monthly={monthly} yearly={yearly} history={history} showHall={showHall} hall={hall}
    setHall={setHall} onPlayer={onPlayer} refreshKey={refreshKey} active={active} />;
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
      </div> : <Status loading={resource.loading} error={resource.error} empty={title === "Player of the Month" && resource.data?.insufficientMatches ? insufficient : "No eligible rated player yet."} />}
    </article>;
  };
  const honours = <>
    {current("Player of the Month", monthly, monthLabel)}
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
    </div> : !history.data?.unawardedMonths?.length && <Status loading={history.loading} error={history.error} empty="No finalized awards for this season yet." />}
    <UnawardedMonths months={history.data?.unawardedMonths} year={year} />
    {showHall && <>
      <h3>Hall of Fame</h3>
      <button type="button" className="secondary-button" aria-expanded={hall}
        onClick={() => setHall(value => !value)}>{hall ? "Hide all-time records" : "View all-time records"}</button>
      <div hidden={!hall}>{hall && <HallOfFame embedded enabled={active} onPlayer={onPlayer} refreshKey={refreshKey} />}</div>
    </>}
  </section>;
}
