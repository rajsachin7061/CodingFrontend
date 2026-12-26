const dayMs = 86400000;
const iso = date => date.toISOString().slice(0, 10);
const empty = { coding: 0, practice: 0, quizzes: 0, contests: 0 };

// Treat the server's IST keys as calendar labels, independent of browser timezone.
export function calendarDays({ today, days }, months, filter = "all") {
  const lookup = new Map(days.map(row => [row.date, row]));
  const start = new Date(today);
  start.setUTCDate(1);
  start.setUTCMonth(start.getUTCMonth() - months + 1);
  const offset = (start.getUTCDay() + 6) % 7;
  const end = Date.parse(today);
  const cells = [];
  const labels = [];
  const active = [];
  let totalActivities = 0;
  let busiest = null;
  for (let time = +start; time <= end; time += dayMs) {
    const date = new Date(time);
    const key = iso(date);
    const values = { ...empty, ...lookup.get(key) };
    const total = filter === "all"
      ? values.coding + values.practice + values.quizzes + values.contests
      : values[filter];
    const position = offset + cells.length;
    const week = Math.floor(position / 7) + 1;
    if (date.getUTCDate() === 1) labels.push({ week, key });
    const cell = { ...values, date: key, total, week, weekday: position % 7 };
    cells.push(cell);
    if (total > 0) {
      active.push(cell);
      totalActivities += total;
      // Prefer the most recent day when several days share the peak.
      if (!busiest || total >= busiest.total) busiest = cell;
    }
  }
  return { cells, labels, activeDays: active.length, active, totalActivities, busiest };
}
