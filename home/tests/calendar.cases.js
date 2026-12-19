// Calendar event helpers (js/calendar.js).
import { lastDay, eventsOn, timeLabel, clock, agenda, monthWeeks, shiftMonth } from '../js/calendar.js';
import { resolveRelativeDates } from '../js/store.js';

const ev = (start, end, allDay = false, title = 'x') => ({ id: title + start, source: 'google', title, start, end, allDay });

export default [
  ['all-day events: the end date is exclusive', (a) => {
    a.equal(lastDay(ev('2026-12-24', '2026-12-25', true)), '2026-12-24');
    a.equal(lastDay(ev('2026-12-24', '2026-12-27', true)), '2026-12-26');
    a.equal(lastDay(ev('2026-12-24', '2026-12-24', true)), '2026-12-24', 'zero-length still shows on its day');
  }],
  ['timed events: crossing midnight, and ending exactly at midnight', (a) => {
    a.equal(lastDay(ev('2026-12-24T22:00:00-05:00', '2026-12-25T01:30:00-05:00')), '2026-12-25');
    a.equal(lastDay(ev('2026-12-24T20:00:00-05:00', '2026-12-25T00:00:00-05:00')), '2026-12-24');
    a.equal(lastDay(ev('2026-12-24T20:00:00-05:00', '2026-12-24T20:00:00-05:00')), '2026-12-24');
  }],
  ['events on a day: all-day first, then by time', (a) => {
    const list = [
      ev('2026-12-24T18:00:00-05:00', '2026-12-24T19:00:00-05:00', false, 'Dinner'),
      ev('2026-12-23', '2026-12-26', true, 'Trip'),
      ev('2026-12-24T09:00:00-05:00', '2026-12-24T10:00:00-05:00', false, 'Coffee'),
      ev('2026-12-25T09:00:00-05:00', '2026-12-25T10:00:00-05:00', false, 'Tomorrow'),
    ];
    a.deepEqual(eventsOn(list, '2026-12-24').map((e) => e.title), ['Trip', 'Coffee', 'Dinner']);
    a.deepEqual(eventsOn(list, '2026-12-26').map((e) => e.title), [], 'trip ended the day before');
  }],
  ['time labels', (a) => {
    a.equal(clock('18:00'), '6 PM');
    a.equal(clock('09:30'), '9:30 AM');
    a.equal(clock('00:15'), '12:15 AM');
    a.equal(clock('12:00'), '12 PM');
    a.equal(clock('18:00', true), '18:00');
    const late = ev('2026-12-24T22:00:00-05:00', '2026-12-25T01:30:00-05:00');
    a.equal(timeLabel(ev('2026-12-24T18:00:00-05:00', '2026-12-24T19:30:00-05:00'), '2026-12-24'), '6 PM – 7:30 PM');
    a.equal(timeLabel(late, '2026-12-24'), '10 PM →');
    a.equal(timeLabel(late, '2026-12-25'), 'until 1:30 AM');
    a.equal(timeLabel(ev('2026-12-23', '2026-12-26', true), '2026-12-24'), 'All day');
    a.equal(timeLabel(ev('2026-12-24T18:00:00-05:00', '2026-12-24T18:00:00-05:00'), '2026-12-24'), '6 PM');
  }],
  ['agenda lists only days with events, multi-day events on each day', (a) => {
    const days = agenda([ev('2026-12-24', '2026-12-26', true, 'Trip')], '2026-12-23', 7);
    a.deepEqual(days.map((d) => d.date), ['2026-12-24', '2026-12-25']);
  }],
  ['month grid: Sunday-first full weeks', (a) => {
    const dec = monthWeeks(2026, 12);
    a.equal(dec[0][0], '2026-11-29', 'Dec 1 2026 is a Tuesday');
    a.equal(dec.at(-1)[6], '2027-01-02');
    a.equal(dec.length, 5);
    const feb = monthWeeks(2026, 2); // starts on a Sunday, 28 days
    a.equal(feb[0][0], '2026-02-01');
    a.equal(feb.length, 4);
    a.equal(monthWeeks(2026, 8).length, 6, 'Aug 2026 needs six rows');
    a.deepEqual(shiftMonth({ year: 2026, month: 12 }, 1), { year: 2027, month: 1 });
    a.deepEqual(shiftMonth({ year: 2027, month: 1 }, -1), { year: 2026, month: 12 });
  }],
  ['sample data: "@+1T18:00" becomes a time tomorrow', (a) => {
    a.equal(resolveRelativeDates('@+1T18:00:00-05:00', '2026-12-31'), '2027-01-01T18:00:00-05:00');
    a.equal(resolveRelativeDates('@-2', '2026-12-01'), '2026-11-29');
    a.equal(resolveRelativeDates('@home', '2026-12-01'), '@home');
  }],
];
