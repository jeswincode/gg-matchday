import {useEffect,useRef,useState} from "react";
import MatchHistoryCard from "../../components/ui/MatchHistoryCard";
import SectionHeading from "../../components/ui/SectionHeading";
import useResource from "../../components/useResource";
import MobileMatchTile from "../ballers/MobileMatchTile";
import MobileSegments from "../ballers/MobileSegments";
import { FixtureCard, FixturePreview } from "../ballers/FixtureSchedule";
import { clubDateKey } from "../clubs/clubPresentation";
import { matchDateKey } from "../../lib/date";
import { useMatchClubs } from "../ballers/useMatchClubs";
import { MatchFixtureRow, MatchResultRows } from "../matches/MobileMatchRows";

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

export default function Calendar({desktopFixtures,canEdit,onOpen,onEdit,onDelete,refreshKey,mobile,onFixtures,onFixture,onPredictions,onRecord,onArchive,headingActions,active,fixtureEntry,onFixtureEntryUsed,polished,onResults}){
  const today=new Date();
  const todayKey = clubDateKey();
  const [todayYear, todayMonth, todayDay] = mobile ? todayKey.split("-").map(Number)
    : [today.getFullYear(), today.getMonth() + 1, today.getDate()];
  const [fixtureId, setFixtureId] = useState(null);
  const [calendarMonth,setCalendarMonth]=useState(todayMonth);
  const [calendarYear,setCalendarYear]=useState(todayYear);
  const [hoveredDay,setHoveredDay]=useState(null);
  const [selectedDay,setSelectedDay]=useState(() => mobile ? null : todayDay);
  const [showMonth, setShowMonth] = useState(false);
  const [section, setSection] = useState("results");
  useEffect(() => {
    if (!mobile || !active || !fixtureEntry) return;
    const [year, month, day] = fixtureEntry.date.split("-").map(Number);
    const frame = requestAnimationFrame(() => {
      setCalendarYear(year);
      setCalendarMonth(month);
      setSelectedDay(day);
      setSection("upcoming");
      setFixtureId(fixtureEntry.id);
      onFixtureEntryUsed();
    });
    return () => cancelAnimationFrame(frame);
  }, [mobile, active, fixtureEntry, onFixtureEntryUsed]);
  const quickDates = useRef(null);
  const [retry, setRetry] = useState(0);
  const {data,loading: calendarLoading,error} = useResource(
    `/stats/calendar?year=${calendarYear}&month=${calendarMonth}`,
    desktopFixtures ? `${refreshKey}:${retry}` : refreshKey,
  );
  const calendarMatches = Array.isArray(data?.matches) ? data.matches : [];
  const mobileFixtures = useMatchClubs(mobile);
  const { revision: clubRevision, fixtures: fixtureResource, teamsFor, clubsForMatch } = desktopFixtures || mobileFixtures;
  const fixtures = fixtureResource.data;
  const upcoming = Array.isArray(fixtures) ? fixtures
    .filter(fixture => fixture.status === "accepted" && fixture.source !== "unbooked" && fixture.fixtureDate >= todayKey)
    .sort((a, b) => a.fixtureDate.localeCompare(b.fixtureDate)) : [];
  const calendarMonthKey = `${calendarYear}-${String(calendarMonth).padStart(2, "0")}-`;
  const dateKey = day => calendarMonthKey + String(day).padStart(2, "0");
  const selectedKey = selectedDay ? dateKey(selectedDay) : "";
  const future = selectedKey > todayKey;
  const scheduledDays = new Set(upcoming.map(fixture => fixture.fixtureDate));
  const scheduled = upcoming.filter(fixture => selectedKey ? fixture.fixtureDate === selectedKey : fixture.fixtureDate.startsWith(calendarMonthKey));
  const selectedFixture = upcoming.find(fixture => String(fixture._id) === fixtureId);
  useEffect(() => {
    const strip = quickDates.current;
    const active = strip?.querySelector('[aria-pressed="true"]') || strip?.querySelector('[aria-current="date"]');
    if (active) strip.scrollLeft = active.offsetLeft - strip.offsetLeft - (strip.clientWidth - active.offsetWidth) / 2;
    else if (strip) strip.scrollLeft = 0;
  }, [calendarMonth, calendarYear, selectedDay]);
  const matchesByDay = new Map();
  for (const match of calendarMatches) {
    const key = matchDateKey(match.date);
    if (!key.startsWith(calendarMonthKey)) continue;
    const day = Number(key.slice(-2));
    if (!matchesByDay.has(day)) matchesByDay.set(day, []);
    matchesByDay.get(day).push(match);
  }

  function matchesForDay(day){
    return matchesByDay.get(day) ?? [];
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

  const visibleMatches = future && mobile ? [] : mobile && !selectedDay ? calendarMatches : matchesForDay(selectedDay);

  function selectDate(day) {
    setSelectedDay(day);
    const key = day ? dateKey(day) : "";
    if (key && (key > todayKey || (scheduledDays.has(key) && !matchesForDay(day).length))) setSection("upcoming");
    else if (day && matchesForDay(day).length) setSection("results");
  }
  function changeEntries(value) {
    setSection(value);
    setSelectedDay(null);
  }
  const calendarEntries = polished ? <MobileSegments label="Calendar entries" value={section}
    options={[["results", "Results"], ["upcoming", "Upcoming"]]} onChange={changeEntries} />
    : mobile && <div className="ballers-flow-switch"
    role="group" aria-label="Calendar entries">
    <button type="button" aria-pressed={section === "results"} onClick={() => changeEntries("results")}>Results</button>
    <button type="button" aria-pressed={section === "upcoming"} onClick={() => changeEntries("upcoming")}>Upcoming</button>
  </div>;
  return (
    <section className="tab-content ballers-matches" data-polished-calendar={polished || undefined}>
      <div className={polished ? "bl-matches-subhead" : mobile ? "ballers-screen-heading" : "page-title"}>
        {!mobile && <p className="eyebrow">MATCH JOURNAL</p>}
        <h2>Calendar</h2>
        {mobile && <div className="ballers-screen-actions">
          {onRecord && <button type="button" className="ballers-matte-record" onClick={onRecord}>+ Record</button>}
          {headingActions}
          {polished && onFixtures && <button type="button" className="bl-matches-text-control" onClick={onFixtures}>Fixture list</button>}
        </div>}
        {!mobile && <p>Browse Matchday history day by day.</p>}
      </div>

      {!polished && calendarEntries}
      {mobile && <div className="ballers-calendar-quick ballers-matte-date-rail" data-no-tab-swipe>
        <div className="ballers-quick-month">
          <button type="button" aria-label="Previous month" onClick={previousMonth}>‹</button>
          <button className="ballers-matte-month" type="button" aria-expanded={showMonth}
            onClick={() => setShowMonth(open => !open)}>
            Calendar <span aria-hidden="true">·</span> {monthName(calendarMonth)} {calendarYear} <span aria-hidden="true">⌄</span>
          </button>
          <button type="button" aria-label="Next month" onClick={nextMonth}>›</button>
        </div>
        <div className="ballers-matte-date-controls" role="group" aria-label="Quick calendar dates">
          <button type="button" aria-pressed={!selectedDay} onClick={() => setSelectedDay(null)}>All dates</button>
          <div className="ballers-date-strip" ref={quickDates}>
          {getCalendarDays(calendarYear, calendarMonth).filter(Boolean).map(day => <button key={day} type="button"
            aria-pressed={selectedDay === day} aria-current={dateKey(day) === todayKey ? "date" : undefined}
            data-has-match={matchesByDay.has(day) || scheduledDays.has(dateKey(day)) || undefined}
            aria-label={monthName(calendarMonth) + " " + day} onClick={() => selectDate(day)}>
            <small>{new Date(dateKey(day) + "T12:00:00Z").toLocaleDateString(undefined,{ weekday:"short",timeZone:"UTC" })}</small>
            <strong>{day}</strong>
          </button>)}
          </div>
        </div>
      </div>}
      {mobile && onArchive && <div className="ballers-flow-links" aria-label="Match collections">
        <button type="button" className="secondary-button" onClick={() => onArchive("archive")}>Archive</button>
        <button type="button" className="secondary-button" onClick={() => onArchive("clasico")}>El Clásico</button>
      </div>}
      <section hidden={mobile && !showMonth} className="card calendar-card" data-companion-surface="calendar-panel">
        <div className="calendar-header">
          {!mobile && <button type="button" className="calendar-nav" aria-label="Previous month" onClick={previousMonth}>‹</button>}
          <div>
            <h3>{monthName(calendarMonth)} {calendarYear}</h3>
            <span>{calendarMatches.length} matches</span>
          </div>
          {!mobile && <button type="button" className="calendar-nav" aria-label="Next month" onClick={nextMonth}>›</button>}
        </div>

        {calendarLoading ? (
          <div className="loading-panel" role={desktopFixtures ? "status" : undefined}>Loading calendar...</div>
        ) : error ? <p role="alert">{error} {desktopFixtures &&
          <button type="button" className="secondary-button" onClick={() => setRetry(value => value + 1)}>Retry calendar</button>}</p> : (
          <>
            <div className={mobile ? "mc-calendar-month" : undefined} style={mobile ? undefined : { display: "contents" }}>
            <div className="calendar-weekdays">
              <span>Sun</span><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span>
            </div>

            <div className="calendar-grid">
              {getCalendarDays(calendarYear,calendarMonth).map((day,index)=>{
                const dayMatches=matchesForDay(day);
                const hasFixture=day && scheduledDays.has(dateKey(day));
                const isToday=calendarYear===todayYear&&calendarMonth===todayMonth&&day===todayDay;
                return (
                  <button
                    key={`${calendarYear}-${calendarMonth}-${index}`}
                    type="button"
                    disabled={!day}
                    aria-hidden={!day || undefined}
                    aria-label={desktopFixtures && day ? `${monthName(calendarMonth)} ${day}, ${calendarYear}${dayMatches.length ? ", " + dayMatches.length + " results" : ""}${hasFixture ? ", upcoming fixture" : ""}` : undefined}
                    aria-current={isToday?"date":undefined}
                    aria-pressed={day?selectedDay===day:undefined}
                    data-upcoming={hasFixture || undefined}
                    className={`calendar-day ${dayMatches.length || hasFixture ?"has-match":""} ${selectedDay===day?"selected-day":""}`}
                    onMouseEnter={()=>setHoveredDay(day)}
                    onMouseLeave={()=>setHoveredDay(null)}
                    onClick={()=>selectDate(day)}
                  >
                    {day&&(
                      <>
                        <strong>{day}</strong>
                        {(dayMatches.length>0 || hasFixture)&&<span className="calendar-dot" aria-label={hasFixture ? "Upcoming fixture" : undefined}/>}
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
            </div>
          </>
        )}
      </section>
      {polished && calendarEntries}
      {mobile && section === "results" && error && !showMonth && <p role="alert">{error}</p>}
      {mobile && section === "results" && calendarLoading && !showMonth && <p role="status">Loading results…</p>}
      {mobile && section === "upcoming" && <section className="ballers-fixtures">
        {polished ? <h3 className="bl-matches-calendar-title">Upcoming matches</h3>
          : <SectionHeading title="Upcoming matches" action="Clubs fixtures" onAction={onFixtures} />}
        {fixtureResource.loading ? <p role="status">Loading fixtures…</p> :
          fixtureResource.error ? <p role="alert">{fixtureResource.error}</p> :
          scheduled.length ? polished ? <ul className="bl-match-rows">
            {scheduled.map(fixture => <li key={fixture._id}>
              <MatchFixtureRow fixture={fixture} teams={teamsFor(fixture)} onOpen={() => onFixture(fixture._id)} />
            </li>)}
          </ul> : <div className="ballers-schedule-stack">
            {scheduled.map(fixture => <FixtureCard key={fixture._id} fixture={fixture} teams={teamsFor(fixture)}
              onOpen={() => onFixture ? onFixture(fixture._id) : setFixtureId(String(fixture._id))} />)}
          </div> : <div className={polished ? "bl-matches-empty" : undefined}>
            <p role="status">No Club fixtures on this date.</p>
            {polished && <button type="button" className="bl-matches-text-control" onClick={onResults}>See recent results</button>}
          </div>}
        {active && selectedFixture && <FixturePreview fixture={selectedFixture} teams={teamsFor(selectedFixture)} revision={clubRevision}
          onClose={() => setFixtureId(null)} onFixtures={onFixtures} onPredictions={onPredictions} />}
      </section>}
      <section hidden={mobile && section !== "results"} className="section-block">
        {polished ? <h3 className="bl-matches-calendar-title">{selectedDay ? `${monthName(calendarMonth)} ${selectedDay}` : "Results this month"}</h3>
        : <SectionHeading
          eyebrow={mobile ? undefined : "DAY DETAILS"}
          title={selectedDay ? `${monthName(calendarMonth)} ${selectedDay}` : mobile ? "Results" : "Select a date"}
        />}

        {desktopFixtures && <div className="bl-day-fixtures">
          {fixtureResource.error && <p role="alert">{fixtureResource.error}</p>}
          {fixtureResource.loading && <p role="status">Checking fixtures…</p>}
          {scheduled.map(item => <FixtureCard key={item._id} fixture={item} teams={teamsFor(item)} onOpen={() => onFixture(item._id)} />)}
        </div>}
        {visibleMatches.length > 0 && polished ? <MatchResultRows matches={visibleMatches} clubsForMatch={clubsForMatch} idPrefix="mobile-calendar-result"
          onOpen={onOpen} onEdit={canEdit ? onEdit : undefined} onDelete={canEdit ? onDelete : undefined} />
        : visibleMatches.length>0?(
          <div className={mobile ? "ballers-tile-stack" : "match-list"}>
            {visibleMatches.map((match,index)=> mobile ? (
              <MobileMatchTile compact={index > 0} key={match._id} match={match} clubs={clubsForMatch(match._id)}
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
        ):desktopFixtures ? !calendarLoading && !error && !fixtureResource.loading && !fixtureResource.error && !scheduled.length && <p role="status" className="muted">
          {selectedDay ? "No results on this date." : "Choose a day to see match details."}
        </p> : !calendarLoading && !error && (
          polished ? <p className="bl-matches-status" role="status">{selectedDay ? "No results on this date." : "No results this month."}</p>
          : <div className="empty-state">
            <span>📅</span>
            <h3>{mobile && !selectedDay ? "No results this month" : "No matches this day"}</h3>
            <p>{mobile && !selectedDay ? "Choose another month or browse a date in the calendar." : "Select another date to explore the archive."}</p>
          </div>
        )}
      </section>
    </section>
  );
}
