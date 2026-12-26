import { useState } from "react";

// Only dates represented in the loaded archive are selectable. The full
// Calendar route owns the schedule and its separate monthly requests.
export default function ArchiveDays({ dates, value, onChange, onCalendar, children }) {
  const [view, setView] = useState(null);
  const months = [...new Set(dates.map(day => day.slice(0, 7)))];
  const selection = value.slice(0, 7);
  const month = view?.selection === selection && months.includes(view.month) ? view.month : selection || months[0];
  if (!month) return null;

  const start = new Date(month + "-01T12:00:00");
  const offset = (start.getDay() + 6) % 7;
  const count = new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate();
  const page = months.indexOf(month);
  const move = delta => setView({ selection, month: months[page + delta] });

  return <aside className="bl-archive-days" aria-label="Filter loaded results by date">
    <header>
      <h3>Calendar</h3>
      <button type="button" disabled={page === months.length - 1} onClick={() => move(1)} aria-label="Earlier results month">‹</button>
      <strong aria-live="polite">{start.toLocaleDateString("en", { month: "short", year: "numeric" })}</strong>
      <button type="button" disabled={!page} onClick={() => move(-1)} aria-label="Later results month">›</button>
    </header>
    <div className="bl-archive-month">
      {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(day => <small key={day}>{day}</small>)}
      {Array.from({ length: count }, (_, index) => {
        const day = index + 1;
        const key = month + "-" + String(day).padStart(2, "0");
        const style = index === 0 ? { gridColumn: offset + 1 } : undefined;
        return dates.includes(key)
          ? <button type="button" key={key} style={style} aria-label={"Results on " + key} aria-pressed={key === value}
            onClick={() => onChange(key === value ? "" : key)}>{day}</button>
          : <span key={key} style={style}>{day}</span>;
      })}
    </div>
    <footer>
      <button type="button" className="text-button" onClick={onCalendar}>Full calendar →</button>
      {value && <button type="button" className="text-button" onClick={() => onChange("")}>Clear date</button>}
    </footer>
    {children}
  </aside>;
}
