import HonoursGallery from "../features/matchday/HonoursGallery";
import { useWorkspaceBrand } from "../features/communities/WorkspaceBrand.jsx";
import CareerRecordTrophy from "../features/matchday/CareerRecordTrophy";
import { HonourRow } from "../features/matchday/MobileRankingPage";
import { awardName } from "../lib/awards";
import Modal from './Modal';import useResource from './useResource';import {Status,PlayerButton} from './common';import {rating} from '../lib/format';
function HallArchive({ brand, data, onPlayer }) {
  const labels = {
    goals: "Most goals", assists: "Most assists", wins: "Most wins",
    cleanSheets: "Most clean sheets", ggRating: `Highest ${brand.rating}`,
  };
  const featured = data.records.find(record => record.player);
  return <div className="bl-hall-archive">
    <p className="bl-ranking-context">{brand.name} career records and historic honours.</p>
    <section className="bl-honours-section" aria-label="Career records">
      <h2>Career records</h2>
      <ul className="bl-ranking-feature-list">
        {data.records.map(record => <HonourRow key={record.key} rowId={`bl-record-${record.key}`}
          featured={record === featured} illustration={<CareerRecordTrophy record={record.key} />}
          title={labels[record.key] || record.key} player={record.player}
          value={record.player && (record.key === "ggRating" ? rating(record.player[record.key]) : record.player[record.key])}
          note={!record.player ? "No record yet" : undefined} onPlayer={onPlayer} />)}
        <HonourRow rowId="bl-record-motm" illustration={<CareerRecordTrophy record="motm" />} title="Most Player of the Match awards"
          player={data.mostMotm?.player} value={data.mostMotm?.count}
          note={!data.mostMotm ? "No finalized match awards yet" : undefined} onPlayer={onPlayer} />
      </ul>
    </section>
    <section className="bl-honours-section bl-hall-seasons" aria-label="Historic seasons">
      <h2>Historic seasons</h2>
      {data.years.length ? data.years.map(year => {
        const honours = data.awards.filter(award => award.year === year);
        return <div key={year} className="bl-hall-season">
          <h3>{year}</h3>
          {honours.length ? <ul className="bl-ranking-feature-list">
            {honours.map(award => <HonourRow key={award._id} rowId={`bl-archive-award-${award._id}`}
              title={awardName(award.type, award.month)} player={{ playerId: award.player, name: award.playerName }}
              note={award.month ? new Date(Date.UTC(year, award.month - 1, 1)).toLocaleString(undefined, {
                month: "long", timeZone: "UTC",
              }) : undefined} onPlayer={onPlayer} />)}
          </ul> : <p className="bl-ranking-context">No recorded honours for this season.</p>}
        </div>;
      }) : <p className="bl-ranking-context">No historic seasons yet.</p>}
    </section>
  </div>;
}

export default function HallOfFame({onClose,onPlayer,refreshKey,embedded=false,enabled=true,gallery=false,polished=false}){const brand=useWorkspaceBrand();const {data,error,loading}=useResource(enabled ? '/stats/hall-of-fame' : null,refreshKey);if (!enabled) return null;
  if (gallery && data && !loading && !error) return <HonoursGallery {...gallery} brand={brand} data={data} onPlayer={onPlayer} />;
  if (polished) return data ? <HallArchive brand={brand} data={data} onPlayer={onPlayer} />
    : <Status loading={loading} error={error} empty="No records yet." />;
  const content = loading||error||!data?<Status loading={loading} error={error}/>:<><p className="muted">The players and records that shaped {brand.name}.</p><div className="gg-award-grid">{data.records.map(r=><section className="card gg-award" key={r.key}><p className="eyebrow">{({goals:'Most goals',assists:'Most assists',wins:'Most wins',cleanSheets:'Most clean sheets',ggRating:'Highest '+brand.rating})[r.key]}</p>{r.player?<><PlayerButton player={r.player} onPlayer={onPlayer}/><strong className="gg-rating">{r.key==='ggRating'?rating(r.player[r.key]):r.player[r.key]}</strong></>:<p>No record yet.</p>}</section>)}<section className="card gg-award"><p className="eyebrow">MOST PLAYER OF THE MATCH</p>{data.mostMotm?<><PlayerButton player={data.mostMotm.player} onPlayer={onPlayer}/><strong className="gg-rating">{data.mostMotm.count}</strong></>:<p>No finalized match awards yet.</p>}</section></div><section className="card"><h3>Historic seasons</h3>{data.years.map(year=><div className="gg-ranking" key={year}><strong>{year} Season</strong><span>{data.awards.filter(a=>a.year===year).length} permanent honours</span></div>)}{!data.years.length&&<p>The story begins with your first match.</p>}</section></>;return embedded ? <div className="ballers-hall-content">{content}</div> : <Modal title="Hall of Fame" onClose={onClose}>{content}</Modal>;}
