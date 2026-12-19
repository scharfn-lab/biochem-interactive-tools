// countdowns.js — pure date logic for countdowns.json: when each one next happens and how
// to describe it. No DOM. Dates are household (New York) days, "YYYY-MM-DD".

import { addDays, daysBetween, daysInMonth, weekday, ymd, ordinal } from './schema.js';

const WEEKDAY_INDEX = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };

/** Easter Sunday (Western), anonymous Gregorian algorithm. */
export function easter(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return ymd(year, month, day);
}

/** The nth weekday of a month (nth -1 = the last one). */
export function nthWeekday(year, month, wd, nth) {
  const target = WEEKDAY_INDEX[wd];
  if (nth === -1) {
    const last = ymd(year, month, daysInMonth(year, month));
    return addDays(last, -((weekday(last) - target + 7) % 7));
  }
  const first = ymd(year, month, 1);
  const day = addDays(first, (target - weekday(first) + 7) % 7 + (nth - 1) * 7);
  return Number(day.slice(5, 7)) === month ? day : null; // e.g. no 5th Monday that month
}

/** The date a yearly countdown falls on in `year` (Feb 29 → Feb 28 in other years). */
export function dateInYear(cd, year) {
  if (cd.rule?.easter) return easter(year);
  if (cd.rule) return nthWeekday(year, cd.rule.month, cd.rule.weekday, cd.rule.nth);
  return ymd(year, cd.month, Math.min(cd.day, daysInMonth(year, cd.month)));
}

/** The next date on or after `today`, or null for a one-time countdown already past. */
export function nextDate(cd, today) {
  if (!cd.yearly) return cd.date && cd.date >= today ? cd.date : null;
  const year = Number(today.slice(0, 4));
  for (const y of [year, year + 1, year + 2]) {
    const d = dateInYear(cd, y);
    if (d && d >= today) return d;
  }
  return null;
}

/** Upcoming countdowns, soonest first: [{ cd, date, days }]. */
export function upcoming(countdowns, today) {
  return countdowns
    .map((cd) => ({ cd, date: nextDate(cd, today) }))
    .filter((x) => x.date)
    .map((x) => ({ ...x, days: daysBetween(today, x.date) }))
    .sort((a, b) => a.days - b.days || a.cd.name.localeCompare(b.cd.name));
}

/** "Today!", "Tomorrow" or "5 days". */
export function daysText(days) {
  if (days === 0) return 'Today!';
  if (days === 1) return 'Tomorrow';
  return `${days} days`;
}

/** Extra line for anniversaries and birthdays with a known first year: "5th anniversary". */
export function milestone(cd, date) {
  if (!cd.sinceYear) return '';
  const n = Number(date.slice(0, 4)) - cd.sinceYear;
  if (n <= 0) return '';
  return cd.kind === 'birthday' ? `turns ${n}` : `${ordinal(n)} ${cd.kind === 'anniversary' ? 'anniversary' : 'year'}`;
}

/** Calendar markers for countdowns with showOnCalendar, between two dates (inclusive). */
export function calendarMarkers(countdowns, from, to) {
  const out = [];
  const years = [];
  for (let y = Number(from.slice(0, 4)); y <= Number(to.slice(0, 4)); y++) years.push(y);
  for (const cd of countdowns) {
    if (!cd.showOnCalendar) continue;
    const dates = cd.yearly ? years.map((y) => dateInYear(cd, y)) : [cd.date];
    for (const d of dates) {
      if (d && d >= from && d <= to) {
        out.push({ id: `countdown:${cd.id}:${d}`, source: 'countdown', title: `${cd.emoji || ''} ${cd.name}`.trim(), start: d, end: addDays(d, 1), allDay: true });
      }
    }
  }
  return out;
}
