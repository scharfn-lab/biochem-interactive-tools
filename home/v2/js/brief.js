// brief.js — pure: the daily summary card ("A busy afternoon, a quiet evening") built from
// the calendar, the menu, to-dos and the weather. No DOM, no network: nothing leaves the page.

import { clock } from '../../js/calendar.js';

const part = (hhmm) => (hhmm < '12:00' ? 'morning' : hhmm < '17:00' ? 'afternoon' : 'evening');

/**
 * @param o {
 *   lanes: [{ name, events: [{ title, allDay, start }] }]  (people's lanes, then Together)
 *   dinner: string|null, dueToday: number, overdue: number,
 *   weather: { high, low, rain } | null, use24: bool
 * }
 * @returns { title, lines: string[] }
 */
export function briefing({ lanes = [], dinner = null, dueToday = 0, overdue = 0, weather = null, use24 = false }) {
  const timed = lanes.flatMap((l) => l.events.filter((e) => !e.allDay));
  const counts = { morning: 0, afternoon: 0, evening: 0 };
  for (const e of timed) counts[part(e.start.slice(11, 16))]++;

  const lines = [];
  for (const l of lanes) {
    const list = l.events.filter((e) => !e.allDay);
    if (!list.length) continue;
    const bits = list.slice(0, 3).map((e) => `${e.title} at ${clock(e.start.slice(11, 16), use24)}`);
    const more = list.length > 3 ? `, plus ${list.length - 3} more` : '';
    lines.push(`${l.name === 'Together' ? 'Together: ' : `${l.name} has `}${joinList(bits)}${more}.`);
  }
  if (dinner) lines.push(`Dinner is ${dinner}.`);
  if (dueToday || overdue) {
    const bits = [];
    if (dueToday) bits.push(`${dueToday} to-do${dueToday === 1 ? '' : 's'} due today`);
    if (overdue) bits.push(`${overdue} overdue`);
    lines.push(`${cap(joinList(bits))}.`);
  }
  const tip = weatherTip(weather);
  if (tip) lines.push(tip);

  return { title: dayTitle(counts, timed.length), lines };
}

function dayTitle(counts, total) {
  if (!total) return 'A wide-open day';
  if (total === 1) return 'One thing on the calendar';
  const busy = (n) => (n >= 3 ? 'a full' : n >= 1 ? 'a busy' : 'a quiet');
  const order = ['morning', 'afternoon', 'evening'];
  const peak = order.reduce((a, b) => (counts[b] > counts[a] ? b : a));
  const calm = order.filter((p) => !counts[p]).pop();
  return calm && calm !== peak
    ? `${cap(busy(counts[peak]))} ${peak}, a slow ${calm}`
    : `${cap(busy(counts[peak]))} day`;
}

export function weatherTip(w) {
  if (!w) return null;
  if (w.rain != null && w.rain >= 60) return `Rain likely (${w.rain}%). Grab an umbrella.`;
  if (w.rain != null && w.rain >= 30) return `A ${w.rain}% chance of rain.`;
  if (w.high >= 92) return `Hot one: up to ${w.high}°.`;
  if (w.low <= 45) return `Chilly start: down to ${w.low}°. Grab a jacket.`;
  if (w.high - w.low >= 20) return `Big swing today, ${w.low}° to ${w.high}°. Layers.`;
  return null;
}

function joinList(a) {
  return a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`;
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
