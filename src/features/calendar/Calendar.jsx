import {useState} from "react";
import MatchHistoryCard from "../../components/ui/MatchHistoryCard";
import SectionHeading from "../../components/ui/SectionHeading";
import useResource from "../../components/useResource";
import MobileMatchTile from "../ballers/MobileMatchTile";
import { FixtureCard, FixturePreview } from "../ballers/FixtureSchedule";
import { clubDateKey } from "../clubs/clubPresentation";

function getCalendarDays(year,month){
  const firstDay=new Date(year,month-1,1).getDay();
  const daysInMonth=new Date(year,month,0).getDate();
  const days=[];
  for(let i=0;i<firstDay;i+=1) days.push(null);
  for(let day=1;day<=daysInMonth;day+=1) days.push(day);
  return days;
}

function monthName(month){
  return new Date(2026,month-1,1).toLocaleString(undefined,{month:"long"});
}

export default function Calendar({canEdit,onOpen,onEdit,onDelete,refreshKey,mobile,onFixtures,onPredictions}){
  const today=new Date();
  const [view, setView] = useState("Results");
  const [fixtureId, setFixtureId] = useState(null);
  const [calendarMonth,setCalendarMonth]=useState(today.getMonth()+1);
  const [calendarYear,setCalendarYear]=useState(today.getFullYear());
  const [hoveredDay,setHoveredDay]=useState(null);
  const [selectedDay,setSelectedDay]=useState(() => mobile ? null : today.getDate());
  const [showCalendar,setShowCalendar]=useState(false);
  const [scheduleDay, setScheduleDay] = useState("");
  const {data,loading: calendarLoading,error} = useResource(
    `/stats/calendar?year=${calendarYear}&month=${calendarMonth}`,
    refreshKey,
  );
  const calendarMatches = Array.isArray(data?.matches) ? data.matches : [];
  const fixtureResource = useResource(mobile ? "/clubs/matches" : null, refreshKey);
  const clubResource = useResource(mobile ? "/clubs" : null, refreshKey);
  const fixtures = fixtureResource.data;
  const clubs = new Map((Array.isArray(clubResource.data) ? clubResource.data : []).map(club => [String(club._id), club]));
  const teamsFor = fixture => [
    clubs.get(String(fixture.clubAId)) || { name: fixture.clubAName },
    clubs.get(String(fixture.clubBId)) || { name: fixture.clubBName },
  ];
  const todayKey = clubDateKey();
  const upcoming = Array.isArray(fixtures) ? fixtures
    .filter(fixture => fixture.status === "accepted" && fixture.source !== "unbooked" && fixture.fixtureDate >= todayKey)
    .sort((a, b) => a.fixtureDate.localeCompare(b.fixtureDate)) : [];
  const linkedFixtures = new Map((Array.isArray(fixtures) ? fixtures : [])
    .filter(fixture => fixture.mainMatchId).map(fixture => [String(fixture.mainMatchId), fixture]));
  const week = Array.from({ length: 7 }, (_, index) => {
    const value = new Date(todayKey + "T12:00:00Z");
    value.setUTCDate(value.getUTCDate() + index);
    return { key: value.toISOString().slice(0, 10), value };
  });
  const scheduled = scheduleDay ? upcoming.filter(fixture => fixture.fixtureDate === scheduleDay) : upcoming;
  const selectedFixture = upcoming.find(fixture => String(fixture._id) === fixtureId);
  const recordedDays = [...new Set(calendarMatches.map(match => new Date(match.date).getDate()))].sort((a, b) => a - b);

  function matchesForDay(day){
    if(!day) return [];
    return calendarMatches.filter(match=>{
      const value=new Date(match.date);
      return value.getFullYear()===calendarYear&&value.getMonth()+1===calendarMonth&&value.getDate()===day;
    });
  }

  function previousMonth(){
    setSelectedDay(null);
    if(calendarMonth===1){
      setCalendarMonth(12);
      setCalendarYear(year=>year-1);
    }else{
      setCalendarMonth(month=>month-1);
    }
  }

  function nextMonth(){
    setSelectedDay(null);
    if(calendarMonth===12){
      setCalendarMonth(1);
      setCalendarYear(year=>year+1);
    }else{
      setCalendarMonth(month=>month+1);
    }
  }

  const visibleMatches = mobile && !selectedDay ? calendarMatches : matchesForDay(selectedDay);

  return (
    <section className="tab-content ballers-matches" data-view={mobile ? view.toLowerCase() : undefined}>
      <div className="page-title">
        {!mobile && <p className="eyebrow">MATCH JOURNAL</p>}
        <h2>{mobile ? "Matches" : "Calendar"}</h2>
        {!mobile && <p>Browse Matchday history day by day.</p>}
      </div>

      {mobile && <div className="ballers-segments ballers-match-switch" role="group" aria-label="Match hub views">
        {["Results", "Schedule"].map(item => <button key={item} type="button" aria-pressed={view === item}
          onClick={() => setView(item)}>{item}</button>)}
      </div>}
      <section hidden={mobile && view !== "Results"} className="card calendar-card" data-companion-surface="calendar-panel">
        <div className="calendar-header">
          <button type="button" className="calendar-nav" aria-label="Previous month" onClick={previousMonth}>‹</button>
          <div>
            <h3>{monthName(calendarMonth)} {calendarYear}</h3>
            <span>{calendarMatches.length} matches</span>
          </div>
          <button type="button" className="calendar-nav" aria-label="Next month" onClick={nextMonth}>›</button>
        </div>

        {calendarLoading ? (
          <div className="loading-panel">Loading calendar...</div>
        ) : error ? <p role="alert">{error}</p> : (
          <>
            {mobile && <div className="ballers-match-dates">
              <div className="ballers-date-strip" role="group" aria-label="Match dates">
                <button type="button" aria-pressed={!selectedDay} onClick={() => setSelectedDay(null)}>All dates</button>
                {recordedDays.map(day => <button type="button" key={day} aria-pressed={selectedDay === day}
                  aria-label={`${monthName(calendarMonth)} ${day}`} onClick={() => setSelectedDay(day)}>{day}</button>)}
              </div>
              <button className="secondary-button" type="button" aria-expanded={showCalendar}
                onClick={() => setShowCalendar(value => !value)}>{showCalendar ? "Hide calendar" : "Open calendar"}</button>
            </div>}
            {(!mobile || showCalendar) && <>
            <div className="calendar-weekdays">
              <span>Sun</span><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span>
            </div>

            <div className="calendar-grid">
              {getCalendarDays(calendarYear,calendarMonth).map((day,index)=>{
                const dayMatches=matchesForDay(day);
                const isToday=calendarYear===today.getFullYear()&&calendarMonth===today.getMonth()+1&&day===today.getDate();
                return (
                  <button
                    key={`${calendarYear}-${calendarMonth}-${index}`}
                    type="button"
                    disabled={!day}
                    aria-current={isToday?"date":undefined}
                    aria-pressed={day?selectedDay===day:undefined}
                    className={`calendar-day ${dayMatches.length?"has-match":""} ${selectedDay===day?"selected-day":""}`}
                    onMouseEnter={()=>setHoveredDay(day)}
                    onMouseLeave={()=>setHoveredDay(null)}
                    onClick={()=>setSelectedDay(day)}
                  >
                    {day&&(
                      <>
                        <strong>{day}</strong>
                        {dayMatches.length>0&&<span className="calendar-dot"/>}
                        {hoveredDay===day&&dayMatches.length>0&&(
                          <div className="calendar-popover">
                            {dayMatches.map(match=>(
                              <div key={match._id}>
                                <strong>{match.teamA?.score} : {match.teamB?.score}</strong>
                                <span>{match.teamA?.label} vs {match.teamB?.label}</span>
                                <small>{match.name}</small>
                              </div>
                            ))}
                          </div>
                        )}
                      </>
                    )}
                  </button>
                );
              })}
            </div>
            </>}
          </>
        )}
      </section>
      {mobile && view === "Schedule" && <section className="ballers-fixtures">
        <SectionHeading title="Match schedule" action="Clubs fixtures" onAction={onFixtures} />
        <div className="ballers-schedule-week" role="group" aria-label="Schedule dates">
          {week.map(({ key, value }) => <button key={key} type="button" aria-pressed={scheduleDay === key}
            aria-current={key === todayKey ? "date" : undefined}
            aria-label={value.toLocaleDateString(undefined, { timeZone: "UTC", dateStyle: "full" })}
            onClick={() => setScheduleDay(day => day === key ? "" : key)}>
            <span>{value.toLocaleDateString(undefined, { timeZone: "UTC", weekday: "narrow" })}</span>
            <strong>{value.getUTCDate()}</strong>
          </button>)}
        </div>
        {scheduleDay && <button className="text-button" type="button" onClick={() => setScheduleDay("")}>Show all fixtures</button>}
        {fixtureResource.loading ? <p role="status">Loading fixtures…</p> :
          fixtureResource.error ? <p role="alert">{fixtureResource.error}</p> :
          scheduled.length ? <div className="ballers-schedule-stack">
            {scheduled.map(fixture => <FixtureCard key={fixture._id} fixture={fixture} teams={teamsFor(fixture)}
              onOpen={() => setFixtureId(String(fixture._id))} />)}
          </div> : <p role="status">{scheduleDay ? "No Club fixtures on this date." : "No upcoming Club fixtures."}</p>}
        {selectedFixture && <FixturePreview fixture={selectedFixture} teams={teamsFor(selectedFixture)}
          onClose={() => setFixtureId(null)} onFixtures={onFixtures} onPredictions={onPredictions} />}
      </section>}
      <section hidden={mobile && view !== "Results"} className="section-block">
        <SectionHeading
          eyebrow={mobile ? undefined : "DAY DETAILS"}
          title={selectedDay ? `${monthName(calendarMonth)} ${selectedDay}` : mobile ? "Results" : "Select a date"}
        />

        {visibleMatches.length>0?(
          <div className={mobile ? "ballers-tile-stack" : "match-list"}>
            {visibleMatches.map(match=> mobile ? (
              <MobileMatchTile key={match._id} match={match} clubs={linkedFixtures.has(String(match._id)) ? teamsFor(linkedFixtures.get(String(match._id))) : undefined}
                onOpen={() => onOpen(match._id)}
                onEdit={canEdit ? () => onEdit(match) : undefined}
                onDelete={canEdit ? () => onDelete(match._id) : undefined} />
            ) : (
              <MatchHistoryCard
                onOpen={()=>onOpen(match._id)}
                key={match._id}
                match={match}
                canEdit={canEdit}
                onEdit={()=>onEdit(match)}
                onDelete={()=>onDelete(match._id)}
              />
            ))}
          </div>
        ):!calendarLoading && !error && (
          <div className="empty-state">
            <span>📅</span>
            <h3>{mobile && !selectedDay ? "No results this month" : "No matches this day"}</h3>
            <p>{mobile && !selectedDay ? "Choose another month or browse a date in the calendar." : "Select another date to explore the archive."}</p>
          </div>
        )}
      </section>
    </section>
  );
}
