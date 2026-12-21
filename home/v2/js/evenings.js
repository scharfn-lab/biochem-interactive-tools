// evenings.js — pure helpers for the evening plan (settings.evenings), shown on Home under
// the dinners.
//
// settings.evenings = {
//   weekly: { mon: Entry, tue: Entry, … },   // what each weekday usually is (missing = TBD)
//   dates:  { 'YYYY-MM-DD': Entry | null },  // one week's change; null = TBD that day only
// }
// Entry = { title: 'Movie night', detail: '', prompt: 'Select movie' }
//   detail  the specifics ("The Princess Bride"); prompt shows in its place while it's empty
//
// No names live in this file: the household's plan is data in the private repo.

import { WEEKDAYS, weekday, addDays } from '../../js/schema.js';

export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const KEEP_DAYS = 7; // one-week changes older than this are pruned on the next save

const tidy = (entry) => {
  if (!entry || !String(entry.title || '').trim()) return null;
  const out = { title: String(entry.title).trim(), detail: String(entry.detail || '').trim() };
  if (entry.prompt) out.prompt = String(entry.prompt).trim();
  return out;
};

/** The plan for one date: { entry, oneOff } where entry is null for TBD. */
export function eveningFor(evenings, date) {
  const dates = evenings?.dates || {};
  if (Object.hasOwn(dates, date)) return { entry: dates[date], oneOff: true };
  return { entry: evenings?.weekly?.[WEEKDAYS[weekday(date)]] || null, oneOff: false };
}

/**
 * Returns new settings.evenings with `entry` (null = TBD) set for `date`. With `repeat`, it
 * becomes that weekday's plan from now on: the weekly entry changes, and one-week changes on
 * that weekday from `date` onward are dropped so they don't hide it. Old changes are pruned.
 */
export function setEvening(evenings, date, entry, { repeat = false, today = date } = {}) {
  const weekly = { ...(evenings?.weekly || {}) };
  const dates = {};
  const wd = weekday(date);
  const keepFrom = addDays(today, -KEEP_DAYS);
  for (const [d, e] of Object.entries(evenings?.dates || {})) {
    if (d < keepFrom) continue;
    if (repeat && d >= date && weekday(d) === wd) continue;
    dates[d] = e;
  }
  const clean = tidy(entry);
  if (repeat) {
    if (clean) weekly[WEEKDAYS[wd]] = clean; else delete weekly[WEEKDAYS[wd]];
  } else {
    dates[date] = clean;
  }
  return { weekly, dates };
}

/** Text for the Home box's second line: the detail, else the prompt (shown as a hint). */
export function detailLine(entry) {
  if (!entry) return { text: '', hint: false };
  if (entry.detail) return { text: entry.detail, hint: false };
  return { text: entry.prompt || '', hint: Boolean(entry.prompt) };
}
