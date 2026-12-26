import { useEffect, useMemo, useRef, useState } from "react";
import { calendarDays } from "../calendar";
import "./ActivityCalendar.css";

const dateLabel = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC", weekday: "short", day: "numeric", month: "short", year: "numeric",
});
const month = new Intl.DateTimeFormat("en", { month: "short", timeZone: "UTC" });
const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const level = n => n === 0 ? 0 : n === 1 ? 1 : n <= 3 ? 2 : n <= 6 ? 3 : 4;
const types = { coding: "Problems solved", practice: "Practice solves", quizzes: "Quizzes", contests: "Contests" };
const shortDate = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", day: "numeric", month: "short" });
const describe = (day, filter) => dateLabel.format(new Date(day.date)) + " · " +
  (filter === "all" ? day.total + (day.total === 1 ? " activity" : " activities")
    : types[filter] + " " + day.total);

export default function ActivityCalendar({ calendar }) {
  const [months, setMonths] = useState(6);
  const [filter, setFilter] = useState("all");
  const [selected, setSelected] = useState(null);
  const scroll = useRef(null);
  const { cells, labels, active, totalActivities, busiest } = useMemo(
    () => calendarDays(calendar, months, filter), [calendar, months, filter]);
  const current = cells.find(cell => cell.date === selected) || cells.at(-1);
  const previous = active.findLast(cell => cell.date < current.date);
  const next = active.find(cell => cell.date > current.date);
  const weeks = cells.at(-1).week;
  useEffect(() => {
    const container = scroll.current;
    const reveal = () => {
      const button = container.querySelector('[aria-pressed="true"]');
      const bounds = container.getBoundingClientRect();
      const rect = button.getBoundingClientRect();
      if (rect.left < bounds.left + 4 || rect.right > bounds.right - 4) {
        container.scrollLeft += rect.left - bounds.left - (bounds.width - rect.width) / 2;
      }
    };
    reveal();
    const observer = new ResizeObserver(reveal);
    observer.observe(container);
    return () => observer.disconnect();
  }, [months, current.date]);

  function move(event, index) {
    const offsets = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1,
      Home: -index, End: cells.length - 1 - index };
    if (!Object.hasOwn(offsets, event.key)) return;
    event.preventDefault();
    const next = index + offsets[event.key];
    if (cells[next]) scroll.current.querySelectorAll("button")[next].focus();
  }

  return <section className="activity-calendar" aria-label="Learning activity calendar">
    <div className="ac-top">
      <div>
        <h2>Learning activity</h2>
        <p>{shortDate.format(new Date(cells[0].date))} {cells[0].date.slice(0, 4)} – {shortDate.format(new Date(calendar.today))} {calendar.today.slice(0, 4)} · India time</p>
      </div>
      <div className="ac-controls">
      <select aria-label="Activity type" value={filter} onChange={event => setFilter(event.target.value)}>
        <option value="all">All activities</option>
        {Object.entries(types).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
      <select aria-label="Calendar range" value={months} onChange={event => {
        setMonths(Number(event.target.value));
        setSelected(null);
      }}>
        {[3, 6, 12].map(n => <option key={n} value={n}>Last {n} months</option>)}
      </select>
      </div>
    </div>
    <dl className="ac-summary" aria-live="polite">
      <div><dt>{types[filter] || "Total activities"}</dt><dd>{totalActivities}</dd></div>
      <div><dt>Active days</dt><dd>{active.length} <small>of {cells.length}</small></dd></div>
      <div><dt>Busiest day</dt><dd>{busiest ?
        <button type="button" title={describe(busiest, filter)} onClick={() => setSelected(busiest.date)}>
          {shortDate.format(new Date(busiest.date))} <small>({busiest.total})</small>
        </button> : "—"}</dd></div>
    </dl>
    {!active.length && <p role="status">No matching activity in this period. Try another filter or a longer range.</p>}
    <div className="ac-body">
      <div className="ac-weekdays" aria-hidden="true">
        {weekdays.map(day => <span key={day}>{day}</span>)}
      </div>
      <div className="ac-scroll" ref={scroll}>
        <div className="ac-grid" style={{ "--weeks": weeks }}>
          {labels.map(({ week, key }) => <span key={key} aria-hidden="true"
            style={{ gridColumn: week, gridRow: 1 }}>{month.format(new Date(key))}</span>)}
          {cells.map((cell, i) => <button key={cell.date} type="button"
            style={{ gridColumn: cell.week, gridRow: cell.weekday + 2 }}
            data-level={level(cell.total)} aria-label={describe(cell, filter)} title={describe(cell, filter)}
            aria-pressed={current.date === cell.date} tabIndex={current.date === cell.date ? 0 : -1}
            aria-current={cell.date === calendar.today ? "date" : undefined}
            onKeyDown={event => move(event, i)} onFocus={() => setSelected(cell.date)}
            onClick={() => setSelected(cell.date)} />)}
        </div>
      </div>
    </div>
    <div className="ac-footer">
    <div className="ac-jump" role="group" aria-label="Calendar navigation">
      <button type="button" disabled={!previous} onClick={() => setSelected(previous.date)}>Previous active day</button>
      <button type="button" disabled={current.date === calendar.today} onClick={() => setSelected(null)}>Today</button>
      <button type="button" disabled={!next} onClick={() => setSelected(next.date)}>Next active day</button>
    </div>
    <div className="ac-legend" aria-label="Daily activity count">
      {[0, 1, "2–3", "4–6", "7+"].map((value, i) => <span key={i}><i data-level={i} />{value}</span>)}
    </div>
    </div>
    <div className="ac-detail" aria-live="polite" aria-atomic="true">
      <strong>{dateLabel.format(new Date(current.date))}</strong>
      {Object.entries(types).map(([key, label]) =>
        <span key={key} className={filter === key ? "ac-match" : undefined}>{label} <b>{current[key]}</b></span>)}
    </div>
    <p>Each problem or practice exercise counts once per day. Quizzes and contests count when finished.</p>
  </section>;
}
