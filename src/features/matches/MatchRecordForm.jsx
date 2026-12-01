import { useRef, useState } from "react";
import PerformancePicker from "../ratings/PerformancePicker";
import { calculateMatchRatings } from "../ratings/matchCalculator";
import useResource from "../../components/useResource";

function BookedFixturePicker({ selected, onChoose, revision }) {
  const fixtures = useResource("/clubs/matches/recordable", revision);
  if (fixtures.loading) return <p role="status">Loading confirmed fixtures…</p>;
  if (fixtures.error) return <p role="alert">{fixtures.error}</p>;
  const options = Array.isArray(fixtures.data) ? fixtures.data : [];
  return (
    <label>Confirmed Club fixture
      <select value={selected?.id || ""} onChange={event => onChoose(options.find(item => item.id === event.target.value) || null)}>
        <option value="">{options.length ? "Choose a confirmed fixture" : "No confirmed fixtures are ready to record"}</option>
        {options.map(item => <option key={item.id} value={item.id}>{item.date} · {item.clubA} vs {item.clubB}</option>)}
      </select>
    </label>
  );
}

function PointsLine({ items }) {
  return (
    <div className="gg-rating-breakdown">
      {items.map((item, index) => (
        <span key={`${item.label}-${index}`}>
          {item.label}: {item.points >= 0 ? '+' : ''}{item.points.toFixed(2)}
        </span>
      ))}
    </div>
  );
}


export default function MatchRecordForm({
  onSubmit, date, setDate, matchName, setMatchName, teamALabel, setTeamALabel, teamBLabel, setTeamBLabel,
  teamAScore, teamBScore, players, teams, setPlayerTeam, goals, setGoals, assists, setAssists, ownGoals, setOwnGoals,
  eventMinutes, setEventMinutes, performanceCodes, setPerformanceCodes, assignedPlayers, totalGoals, totalAssists,
  savingMatch, editingMatchId, resetMatchForm, changeCount,
  bookedFixture, onChooseFixture, fixtureRevision,
  mobile,
}) {
  const [step, setStep] = useState(0);
  const stepTitle = useRef(null);
  const stepNames = ["Match details", "Player performances", "Review and save"];
  const [playerSearch, setPlayerSearch] = useState("");
  const [chooseFixture, setChooseFixture] = useState(false);
  const playerQuery = playerSearch.trim().toLocaleLowerCase();
  const visiblePlayers = playerQuery ? players.filter(player => String(player.name ?? "").toLocaleLowerCase().includes(playerQuery)) : players;
  const teamACount = assignedPlayers.filter(player => teams[String(player._id)] === 'A').length;
  const teamBCount = assignedPlayers.filter(player => teams[String(player._id)] === 'B').length;

  function goToStep(next) {
    if (next > step && step === 0 && !date) {
      stepTitle.current?.closest("form").reportValidity();
      return;
    }
    setStep(next);
    requestAnimationFrame(() => stepTitle.current?.focus());
  }

  return (
    <section className="card gg-match-form-card">
      <form onSubmit={async event => {
        if (!mobile || step === 2) {
          if (await onSubmit(event)) setStep(0);
          return;
        }
        event.preventDefault();
        goToStep(step + 1);
      }}>
        {mobile && <div className="ballers-record-step">
          <small>Step {step + 1} of {stepNames.length}</small>
          <h3 ref={stepTitle} tabIndex={-1}>{stepNames[step]}</h3>
        </div>}
        <div hidden={mobile && step !== 0}>
        {!editingMatchId && <>
          <button type="button" className="secondary-button" aria-expanded={chooseFixture}
            onClick={() => setChooseFixture(value => !value)}>
            {chooseFixture ? "Close fixture picker" : bookedFixture ? "Change booked fixture" : "Record booked fixture"}
          </button>
          {bookedFixture && <button type="button" className="secondary-button"
            onClick={() => onChooseFixture(null)}>Clear booking</button>}
          {chooseFixture && <div className="form-grid">
            <BookedFixturePicker selected={bookedFixture} onChoose={onChooseFixture} revision={fixtureRevision} />
          </div>}
        </>}
        <div className="form-grid">
          <label>Date<input type="date" required value={date} readOnly={Boolean(bookedFixture && !editingMatchId)} onChange={e => setDate(e.target.value)} /></label>
          <label>Match name<input value={matchName} maxLength={160} onChange={e => setMatchName(e.target.value)} placeholder="Sunday Football" /></label>
        </div>

        <div className="match-score-header">
          <div className="side-block"><span>Side 1</span><input aria-label="Side 1 name" value={teamALabel} maxLength={80} onChange={e => setTeamALabel(e.target.value)} /><strong>{teamAScore}</strong></div>
          <span className="versus">:</span>
          <div className="side-block"><span>Side 2</span><input aria-label="Side 2 name" value={teamBLabel} maxLength={80} onChange={e => setTeamBLabel(e.target.value)} /><strong>{teamBScore}</strong></div>
        </div>
        </div>



        <div className="subsection" hidden={mobile && step !== 1}>
          <div className="section-heading">
            {!mobile && <h3>Player performances</h3>}
            <span className="muted">{assignedPlayers.length} participating</span>
          </div>

          {players.length > 1 && <div className="gg-match-player-search">
            <input type="search" aria-label="Find a player in the match roster" placeholder="Find a player"
              value={playerSearch} onChange={event => setPlayerSearch(event.target.value)}
              onKeyDown={event => { if (event.key === "Enter") event.preventDefault(); }} />
            {playerSearch && <button type="button" className="secondary-button" onClick={() => setPlayerSearch("")}>Clear</button>}
          </div>}
          <div className="gg-performance-head">
            <span>Player</span><span>Side</span><span>Goals</span><span>Assists</span><span>Own Goal</span><span>Performance codes</span><span>Ratings</span>
          </div>

          {playerQuery && !visiblePlayers.length && <p className="muted" role="status">No matching players.</p>}
          {visiblePlayers.map(player => {
            const id = String(player._id);
            const assigned = Boolean(teams[id]);
            const codes = performanceCodes[id];
            const calculated = assigned ? calculateMatchRatings({
              team: teams[id], teamACount, teamBCount, teamAScore, teamBScore,
              goals: goals[id] || 0, assists: assists[id] || 0, ownGoals: ownGoals[id] || 0, performanceCodes: codes || [],
            }) : null;

            return (
              <div className={`gg-performance-row ${assigned ? 'assigned' : ''}`} key={id}>
                <div><strong>{player.name}</strong><small>{teams[id] === 'A' ? teamALabel : teams[id] === 'B' ? teamBLabel : 'Not participating'}</small></div>
                <div className="team-switch">{['A','B'].map((team,i)=><button key={team} type="button" aria-label={`${player.name} Side ${i+1}`} aria-pressed={teams[id]===team} className={teams[id]===team?'active':''} onClick={()=>setPlayerTeam(id,team)}>{i+1}</button>)}</div>
                {[[goals,setGoals,'Goals'],[assists,setAssists,'Assists'],[ownGoals,setOwnGoals,'Own Goal']].map(([values,setter,label])=>(
                  <div className="counter" key={label}>
                    {mobile && <span className="ballers-counter-label">{label}</span>}
                    <button type="button" disabled={!assigned || !values[id]} aria-label={`Remove ${label.toLowerCase()} for ${player.name}`} onClick={()=>changeCount(setter,id,-1)}>−</button>
                    <strong>{assigned ? values[id] || 0 : 0}</strong>
                    <button type="button" disabled={!assigned} aria-label={`Add ${label.toLowerCase()} for ${player.name}`} onClick={()=>changeCount(setter,id,1)}>+</button>
                  </div>
                ))}
                <div className="gg-code-cell">
                  <PerformancePicker
                    value={codes || []}
                    disabled={!assigned}
                    onChange={next => setPerformanceCodes(old => ({ ...old, [id]: next }))}
                  />
                  {assigned && (goals[id] > 0 || assists[id] > 0) && <details className="ballers-event-inputs">
                    <summary>Event minutes</summary>
                    <div>
                      {["goal", "assist"].map(type => {
                        const count = (type === "goal" ? goals : assists)[id] || 0;
                        const key = id + ":" + type;
                        return Array.from({ length: count }, (_, index) => <label key={key + index}>
                          <span>{type === "goal" ? "Goal" : "Assist"} {index + 1}</span>
                          <input type="number" min="0" max="150" step="1" inputMode="numeric"
                            aria-label={player.name + " " + type + " " + (index + 1) + " minute"}
                            value={eventMinutes[key]?.[index] ?? ""} onChange={event => {
                              const value = event.target.value === "" ? "" : event.target.valueAsNumber;
                              setEventMinutes(current => {
                                const minutes = [...(current[key] || [])];
                                minutes[index] = value;
                                return { ...current, [key]: minutes };
                              });
                            }} />
                        </label>);
                      })}
                    </div>
                  </details>}
                  {calculated && (
                    <div className="gg-calculated-ratings">
                      <strong>🛡️ {calculated.defensiveRating.toFixed(1)}</strong>
                      <strong>⭐ {calculated.matchRating.toFixed(1)}</strong>
                      <small>{calculated.resultContext} · {calculated.result}</small>
                      <div className="gg-desktop-rating-breakdown">
                        <PointsLine items={calculated.matchBreakdown} />
                        <PointsLine items={calculated.defensiveBreakdown} />
                      </div>
                      <details className="gg-mobile-rating-details">
                        <summary>Points</summary>
                        <PointsLine items={calculated.matchBreakdown} />
                        <PointsLine items={calculated.defensiveBreakdown} />
                      </details>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {mobile && step === 2 && <div className="ballers-record-review">
          <p>{matchName || "Football match"} <time dateTime={date}>{date}</time></p>
          <div className="ballers-score-line"><span>{teamALabel}</span><strong>{teamAScore}–{teamBScore}</strong><span>{teamBLabel}</span></div>
          <p>{teamACount} players on Side 1 · {teamBCount} players on Side 2</p>
        </div>}
        {(!mobile || step > 0) && <div className="match-total"><span>{totalGoals} goals</span><span>{totalAssists} assists</span></div>}
        {mobile && <div className="ballers-record-controls">
          {step > 0 && <button type="button" className="secondary-button" onClick={() => goToStep(step - 1)} disabled={savingMatch}>Back</button>}
          {step < 2 && <button type="button" className="save-button" onClick={() => goToStep(step + 1)}>
            {step === 0 ? "Continue to players" : "Review match"}
          </button>}
        </div>}
        {(!mobile || step === 2) && <button type="submit" className="save-button" disabled={savingMatch}>{savingMatch ? 'Saving…' : editingMatchId ? 'Update Match' : 'Save Match'}</button>}
        {editingMatchId && <button type="button" className="secondary-button" onClick={resetMatchForm}>Cancel edit</button>}
      </form>
    </section>
  );
}
