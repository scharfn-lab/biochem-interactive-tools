// lanes.js — pure: which schedule column ("lane") each calendar event goes in. No DOM.
//
// Every person gets a lane, plus a shared "Together" lane (id 'both'). Who owns an event:
//   1. settings.laneOverrides[event.id]  (someone tapped the event and moved it)
//   2. settings.calendarOwners[event.source]  (e.g. { outlook: '<person id>', google: 'both' })
//   3. otherwise 'both'
// Names and feed owners live only in the private settings.json, never in this repo.

import { eventsOn } from '../../js/calendar.js';
import { people } from '../../js/people.js';

export const TOGETHER = 'both';

/** [{ id, name, color }] for each person, then Together. */
export function laneList(settings) {
  return [...people(settings), { id: TOGETHER, name: 'Together', color: settings?.bothColor || '#6A4C9C' }];
}

export function ownerOf(event, settings) {
  const valid = new Set(laneList(settings).map((l) => l.id));
  const pick = settings?.laneOverrides?.[event.id] ?? settings?.calendarOwners?.[event.source];
  return valid.has(pick) ? pick : TOGETHER;
}

/** { laneId: [events on iso, in order] } with every lane present (maybe empty). */
export function byLane(events, settings, iso) {
  const out = Object.fromEntries(laneList(settings).map((l) => [l.id, []]));
  for (const e of eventsOn(events, iso)) out[ownerOf(e, settings)].push(e);
  return out;
}

/**
 * The new laneOverrides after moving `event` to `laneId`. Moving it back to the lane its
 * calendar gives it drops the override, and overrides for events no longer on the calendar
 * are pruned, so the setting never grows without bound.
 */
export function moveEvent(settings, event, laneId, allEvents) {
  const live = new Set(allEvents.map((e) => e.id));
  const next = Object.fromEntries(Object.entries(settings?.laneOverrides || {}).filter(([id]) => live.has(id)));
  const natural = ownerOf(event, { ...settings, laneOverrides: {} });
  if (laneId === natural) delete next[event.id];
  else next[event.id] = laneId;
  return next;
}

/** "now" | "past" | "later" for a timed event at `hhmm` on `iso` (all-day: "later"). */
export function eventTiming(e, iso, hhmm) {
  if (e.allDay) return 'later';
  const start = e.start.slice(0, 10) < iso ? '00:00' : e.start.slice(11, 16);
  const end = !e.end ? start : e.end.slice(0, 10) > iso ? '24:00' : e.end.slice(11, 16);
  if (end <= hhmm && end !== start) return 'past';
  if (start <= hhmm && hhmm < end) return 'now';
  return start < hhmm ? 'past' : 'later';
}
