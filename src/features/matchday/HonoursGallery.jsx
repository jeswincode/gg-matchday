import { PlayerButton } from "../../components/common";
import { rating } from "../../lib/format";
import { awardName } from "../../lib/awards";
import CareerRecordTrophy from "./CareerRecordTrophy";
import BallersIcon from "../ballers/BallersIcon";

export default function HonoursGallery({ brand, data, onPlayer, choice, onChoose }) {
  const { category, year } = choice;
  const labels = {
    goals: "Most goals", assists: "Most assists", wins: "Most wins",
    cleanSheets: "Most clean sheets", ggRating: "Highest " + brand.rating,
    motm: "Most Player of the Match awards",
  };
  const records = [...data.records, { key: "motm", player: data.mostMotm?.player }];
  const selected = records.find(row => row.key === category) || records.find(row => row.player) || records[0];
  const value = ({ key, player }) => !player ? "—" : key === "ggRating" ? rating(player[key])
    : key === "motm" ? data.mostMotm.count : player[key];
  const season = data.years.includes(year) ? year : data.years[0];
  const honours = data.awards.filter(award => award.year === season);

  return <div className="bl-honours-gallery">
    <section className="bl-trophy-stage" aria-label="Featured career record" aria-live="polite" aria-atomic="true">
      <div key={selected.key} className="bl-trophy-display">
        <div className="bl-relic" data-relic={selected.key}><CareerRecordTrophy record={selected.key} /></div>
        <span>{labels[selected.key] || selected.key}</span>
        {selected.player ? <>
          <strong>{value(selected)}</strong>
          <button type="button" data-player-origin="hall-winner" onClick={() => onPlayer(selected.player.playerId || selected.player._id)}>
            {selected.player.name || selected.player.playerName} <BallersIcon name="right" />
          </button>
        </> : <p>{selected.key === "motm" ? "No finalized match awards yet." : "No record yet."}</p>}
      </div>
    </section>
    <section className="bl-trophy-catalogue" aria-label="Career records">
      <h2>Career records</h2>
      <span className="bl-gallery-caption">All-time Ballers records</span>
      {records.map(record => <button type="button" key={record.key} aria-pressed={selected.key === record.key}
        onClick={() => onChoose({ ...choice, category: record.key })}>
        <i className="bl-relic" data-relic={record.key} aria-hidden="true" />
        <span>{labels[record.key] || record.key}</span>
        <b>{record.player?.name || record.player?.playerName || "Unclaimed"}</b>
        <strong>{value(record)}</strong>
      </button>)}
    </section>
    <div className="bl-trophy-picker" role="group" aria-label="Display trophy">
      {records.map(({ key }) => <button type="button" key={key} aria-pressed={selected.key === key}
        onClick={() => onChoose({ ...choice, category: key })}>
        <CareerRecordTrophy record={key} />{key === "motm" ? "Player of the Match" : labels[key]}
      </button>)}
    </div>
    <section className="bl-trophy-seasons" aria-label="Historic seasons">
      <h2>Historic seasons</h2>
      {data.years.length ? <>
        <label>Season<select value={season} onChange={event => onChoose({ ...choice, year: data.years[event.target.selectedIndex] })}>
          {data.years.map(item => <option key={item}>{item}</option>)}
        </select></label>
        <div role="group" aria-label="Season">
          {data.years.map(item => <button type="button" key={item} aria-pressed={item === season}
            onClick={() => onChoose({ ...choice, year: item })}>{item} Season</button>)}
        </div>
        {honours.length ? <ul>{honours.map(award => <li key={award._id} data-player-origin={"award-" + award._id}>
          <span>{awardName(award.type, award.month)}</span>
          <PlayerButton player={{ playerId: award.player, name: award.playerName }} onPlayer={onPlayer} />
        </li>)}</ul> : <p>No recorded honours for this season.</p>}
      </> : <p>No historic seasons yet.</p>}
    </section>
  </div>;
}
