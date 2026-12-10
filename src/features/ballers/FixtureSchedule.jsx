import useResource from "../../components/useResource";
import Modal from "../../components/Modal";
import { clubInitials, fixtureDateLabel } from "../clubs/clubPresentation";

export function TeamBadge({ name, crest, side }) {
  return <span className="ballers-team-badge" data-side={side} aria-hidden="true">
    {crest ? <img src={crest} alt="" loading="lazy" /> : clubInitials(name)}
  </span>;
}

function FixtureTeams({ teams }) {
  return <span className="ballers-schedule-teams">
    {teams.map((team, index) => <span key={index}>
      <TeamBadge name={team?.name} crest={team?.logoUrl} side={index} />
      <strong>{team?.name || "Club unavailable"}</strong>
    </span>)}
    <span aria-hidden="true">VS</span>
  </span>;
}

export function FixtureCard({ fixture, teams, onOpen }) {
  return <button type="button" className="ballers-schedule-card" onClick={onOpen}>
    <span className="ballers-fixture-status">Upcoming fixture</span>
    <FixtureTeams teams={teams} />
    <time dateTime={fixture.fixtureDate}>{fixtureDateLabel(fixture)}</time>
  </button>;
}

export function FixturePreview({ fixture, teams, revision, onClose, onFixtures, onPredictions, fixturesLabel = "Clubs fixtures", staticCard = false }) {
  const market = useResource(onPredictions ? "/clubs/fixed-odds/" + fixture._id : null, revision);
  const result = market.data?.selections?.filter(selection => selection.market === "result") || [];
  const { clubAPercent, clubBPercent } = fixture.prediction || {};
  const fallback = [clubAPercent, clubBPercent].every(Number.isFinite)
    ? [clubAPercent, clubBPercent].map((value, index) => ({
      key: String(index), probability: value / 100, name: teams[index]?.name,
    })) : [];
  const options = result.length ? result : fallback;
  return <Modal title="Fixture preview" onClose={onClose} className="ballers-fixture-preview" bottomSheet={staticCard}>
    {onFixtures && !staticCard ? <FixtureCard fixture={fixture} teams={teams} onOpen={onFixtures} /> : <div className="ballers-schedule-card">
      <span className="ballers-fixture-status">Upcoming fixture</span><FixtureTeams teams={teams} />
      <time dateTime={fixture.fixtureDate}>{fixtureDateLabel(fixture)}</time>
    </div>}
    <section className="ballers-prediction-panel">
      <h3>Match prediction</h3>
      {options.length ? <>
        <div className="ballers-prediction-track" aria-hidden="true">
          {options.map(option => <span key={option.key} style={{ flexGrow: option.probability }} />)}
        </div>
        <div className="ballers-prediction-values">
          {options.map(option => <div key={option.key}>
            <strong>{Math.round(option.probability * 100)}%</strong><span>{option.name || "Club unavailable"}</span>
            {Number.isFinite(option.odds) && <small>{option.odds.toFixed(2)}×</small>}
          </div>)}
        </div>
      </> : <p className="muted">{market.loading ? "Loading Club odds…" : "A prediction is unavailable for this fixture."}</p>}
    </section>
    {onFixtures && <button className="secondary-button" type="button" onClick={onFixtures}>{fixturesLabel}</button>}
    {result.length > 0 && onPredictions && <button className="primary-button" type="button"
      onClick={() => onPredictions(String(fixture._id))}>Open fixed odds</button>}
  </Modal>;
}
