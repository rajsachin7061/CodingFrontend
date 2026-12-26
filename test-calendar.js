import test from "node:test";
import assert from "node:assert/strict";
import { calendarDays } from "./src/calendar.js";

test("filter totals and busiest day respect range, ties and empty categories", () => {
  const calendar = { today: "2026-02-02", days: [
    { date: "2025-11-30", practice: 8 },
    { date: "2025-12-31", practice: 2, coding: 3 },
    { date: "2026-02-01", practice: 2 },
  ] };
  const view = calendarDays(calendar, 3, "practice");
  assert.equal(view.totalActivities, 4);
  assert.equal(view.activeDays, 2);
  assert.equal(view.busiest.date, "2026-02-01");
  assert.equal(view.active[0].coding, 3);
  assert.equal(calendarDays(calendar, 3, "quizzes").busiest, null);
  assert.equal(calendarDays(calendar, 6).totalActivities, 15);
});

test("month ranges include leap day and never include a future day", () => {
  const calendar = { today: "2024-03-01", days: [
    { date: "2024-02-29", coding: 2, practice: 1, quizzes: 1, contests: 0 },
    { date: "2023-12-31", coding: 1, practice: 0, quizzes: 0, contests: 0 },
  ] };
  const view = calendarDays(calendar, 3);
  assert.equal(view.cells.length, 61);
  assert.equal(view.cells[0].date, "2024-01-01");
  assert.equal(view.cells[0].weekday, 0);
  assert.equal(view.cells.at(-2).total, 4);
  assert.equal(view.cells.at(-1).date, calendar.today);
  assert.equal(view.activeDays, 1);
  assert.equal(calendarDays(calendar, 6).activeDays, 2);
  assert.equal(calendarDays(calendar, 12).labels.length, 12);
});

test("empty calendar spans the year boundary and starts each week on Monday", () => {
  const { cells, activeDays } = calendarDays({ today: "2026-01-02", days: [] }, 3);
  assert.equal(cells[0].date, "2025-11-01");
  assert.equal(cells[0].weekday, 5);
  assert.equal(cells[2].week, 2);
  assert.equal(cells[2].weekday, 0);
  assert.equal(activeDays, 0);
});
