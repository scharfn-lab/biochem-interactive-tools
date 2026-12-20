// brief.js — pure: "Today in brief" for one person, in three sections:
//   Calendar: their events plus shared (Together) ones · Dinner · Weather
// Built on the page from data already loaded. No DOM, no network.

import { clock } from '../../js/calendar.js';
import { describe } from '../../js/weather.js';

const MAX_EVENTS = 4;

/**
 * @param o { name, events: [{ title, allDay, start, shared }], dinner, weather: { code, high, low, rain, temp }|null, use24 }
 * @returns { title, sections: [{ label, text }] }
 */
export function personBrief({ name, events = [], dinner = null, weather = null, use24 = false }) {
  const list = events.slice().sort((a, b) => (b.allDay - a.allDay) || a.start.localeCompare(b.start));
  const bit = (e) => `${e.title}${e.allDay ? ' (all day)' : ` at ${clock(e.start.slice(11, 16), use24)}`}${e.shared ? ' (together)' : ''}`;
  const extra = list.length > MAX_EVENTS ? `, plus ${list.length - MAX_EVENTS} more` : '';
  return {
    title: `${name}’s day`,
    sections: [
      { label: 'Calendar', text: list.length ? `${list.slice(0, MAX_EVENTS).map(bit).join(', ')}${extra}.` : 'Nothing on the calendar.' },
      { label: 'Dinner', text: dinner ? `${dinner}.` : 'Not planned yet.' },
      { label: 'Weather', text: weatherText(weather) },
    ],
  };
}

function weatherText(w) {
  if (!w) return 'No forecast yet.';
  const base = `${describe(w.code).label}, ${w.high}° / ${w.low}°.`;
  const tip = weatherTip(w);
  return tip ? `${base} ${tip}` : base;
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
