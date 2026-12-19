// calendar.js — pure helpers for calendar.json events. No DOM.
//
// Events come from the calendar Action already in America/New_York:
//   all-day:  start "2026-12-24", end "2026-12-26" (exclusive), allDay true
//   timed:    start "2026-12-24T18:00:00-05:00", end "2026-12-24T19:30:00-05:00"
// So the household date and clock time can be read straight from the text, with no Date math
// and no dependence on the laptop's own time zone.

import { addDays, weekday } from './schema.js';

const dateOf = (s) => s.slice(0, 10);
const timeOf = (s) => (s.length > 10 ? s.slice(11, 16) : null); // "18:00"

/** The last household day an event covers (inclusive). */
export function lastDay(e) {
  const start = dateOf(e.start);
  if (e.allDay) return e.end && e.end > start ? addDays(dateOf(e.end), -1) : start;
  const endDay = dateOf(e.end || e.start);
  // Ending exactly at midnight means it finished the day before.
  const last = timeOf(e.end || '') === '00:00' && endDay > start ? addDays(endDay, -1) : endDay;
  return last < start ? start : last;
}

/** Events touching household day `iso`, all-day first, then by start time. */
export function eventsOn(events, iso) {
  return events
    .filter((e) => dateOf(e.start) <= iso && lastDay(e) >= iso)
    .sort(compare);
}

function compare(a, b) {
  return (b.allDay - a.allDay) || a.start.localeCompare(b.start) || a.title.localeCompare(b.title);
}

/** "6 PM", "6:30 PM", or "18:30" with the 24-hour clock. */
export function clock(hhmm, use24 = false) {
  const [h, m] = hhmm.split(':').map(Number);
  if (use24) return hhmm;
  const ampm = h < 12 ? 'AM' : 'PM';
  const h12 = h % 12 || 12;
  return m ? `${h12}:${String(m).padStart(2, '0')} ${ampm}` : `${h12} ${ampm}`;
}

/** What to show in the time column for an event on day `iso`. */
export function timeLabel(e, iso, use24 = false) {
  if (e.allDay) return 'All day';
  const first = dateOf(e.start) === iso;
  const last = lastDay(e) === iso;
  const s = timeOf(e.start);
  const end = timeOf(e.end || '');
  if (first && last) {
    if (!end || end === s) return clock(s, use24);
    return `${clock(s, use24)} – ${clock(end, use24)}`;
  }
  if (first) return `${clock(s, use24)} →`;
  if (last && end && end !== '00:00') return `until ${clock(end, use24)}`;
  return 'All day';
}

/** Days from `from` for `count` days that have events: [{ date, events }]. */
export function agenda(events, from, count) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const date = addDays(from, i);
    const list = eventsOn(events, date);
    if (list.length) out.push({ date, events: list });
  }
  return out;
}

/** The weeks (Sunday first) covering a month: array of 7-date arrays. `month` is 1–12. */
export function monthWeeks(year, month) {
  const first = `${year}-${String(month).padStart(2, '0')}-01`;
  let day = addDays(first, -weekday(first));
  const weeks = [];
  do {
    weeks.push(Array.from({ length: 7 }, (_, i) => addDays(day, i)));
    day = addDays(day, 7);
  } while (Number(day.slice(5, 7)) === month);
  return weeks;
}

/** Shifts a { year, month } by n months. */
export function shiftMonth({ year, month }, n) {
  const index = year * 12 + (month - 1) + n;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

