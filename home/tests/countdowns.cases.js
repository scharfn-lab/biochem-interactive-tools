// Countdown dates (js/countdowns.js), night-mode window (js/screen.js), weather parsing (js/weather.js).
import { easter, nthWeekday, dateInYear, nextDate, upcoming, daysText, milestone, calendarMarkers } from '../js/countdowns.js';
import { inNight, toMinutes } from '../js/screen.js';
import { simplify, describe, forecastUrl } from '../js/weather.js';

const cd = (extra) => ({ id: 'cd_x', name: 'X', emoji: '🎉', kind: 'event', showOnCalendar: true, ...extra });

export default [
  ['Easter (known dates)', (a) => {
    const known = { 2025: '2025-04-20', 2026: '2026-04-05', 2027: '2027-03-28', 2028: '2028-04-16', 2029: '2029-04-01', 2030: '2030-04-21', 2038: '2038-04-25' };
    for (const [y, d] of Object.entries(known)) a.equal(easter(Number(y)), d, y);
  }],
  ['nth and last weekdays', (a) => {
    a.equal(nthWeekday(2026, 11, 'thu', 4), '2026-11-26', 'Thanksgiving 2026');
    a.equal(nthWeekday(2027, 11, 'thu', 4), '2027-11-25');
    a.equal(nthWeekday(2026, 5, 'sun', 2), '2026-05-10', 'Mother’s Day 2026');
    a.equal(nthWeekday(2026, 5, 'mon', -1), '2026-05-25', 'Memorial Day 2026');
    a.equal(nthWeekday(2027, 5, 'mon', -1), '2027-05-31');
    a.equal(nthWeekday(2026, 2, 'mon', 5), null, 'no 5th Monday in Feb 2026');
  }],
  ['yearly dates roll to next year once passed; Feb 29 uses Feb 28', (a) => {
    const bday = cd({ yearly: true, month: 4, day: 27 });
    a.equal(nextDate(bday, '2026-12-19'), '2027-04-27');
    a.equal(nextDate(bday, '2027-04-27'), '2027-04-27', 'on the day itself');
    a.equal(nextDate(bday, '2027-04-28'), '2028-04-27');
    const leap = cd({ yearly: true, month: 2, day: 29 });
    a.equal(dateInYear(leap, 2027), '2027-02-28');
    a.equal(dateInYear(leap, 2028), '2028-02-29');
    a.equal(nextDate(cd({ yearly: true, rule: { easter: true } }), '2026-12-19'), '2027-03-28');
  }],
  ['one-time countdowns disappear after the day', (a) => {
    const trip = cd({ yearly: false, date: '2027-03-14' });
    a.equal(nextDate(trip, '2027-03-14'), '2027-03-14');
    a.equal(nextDate(trip, '2027-03-15'), null);
  }],
  ['upcoming order, labels and milestones', (a) => {
    const list = upcoming([cd({ id: 'b', name: 'B', yearly: false, date: '2026-12-25' }), cd({ id: 'a', name: 'A', yearly: false, date: '2026-12-20' }), cd({ id: 'old', yearly: false, date: '2026-01-01' })], '2026-12-19');
    a.deepEqual(list.map((x) => [x.cd.id, x.days]), [['a', 1], ['b', 6]]);
    a.equal(daysText(0), 'Today!');
    a.equal(daysText(1), 'Tomorrow');
    a.equal(daysText(6), '6 days');
    a.equal(milestone(cd({ kind: 'anniversary', sinceYear: 2019 }), '2027-06-14'), '8th anniversary');
    a.equal(milestone(cd({ kind: 'birthday', sinceYear: 1990 }), '2027-04-27'), 'turns 37');
    a.equal(milestone(cd({ kind: 'holiday' }), '2027-01-01'), '');
  }],
  ['calendar markers cover every year in the range', (a) => {
    const m = calendarMarkers([cd({ id: 'ny', name: 'New Year', emoji: '🎆', yearly: true, month: 1, day: 1 }), cd({ id: 'hide', yearly: true, month: 1, day: 2, showOnCalendar: false })], '2026-10-01', '2028-02-01');
    a.deepEqual(m.map((x) => x.start), ['2027-01-01', '2028-01-01']);
    a.equal(m[0].title, '🎆 New Year');
    a.equal(m[0].end, '2027-01-02');
  }],
  ['night window, including across midnight', (a) => {
    const n = { enabled: true, start: '22:00', end: '06:00' };
    a.ok(inNight(n, toMinutes('23:30')));
    a.ok(inNight(n, toMinutes('02:00')));
    a.ok(!inNight(n, toMinutes('06:00')), 'ends at 6');
    a.ok(!inNight(n, toMinutes('12:00')));
    a.ok(inNight({ enabled: true, start: '13:00', end: '15:00' }, toMinutes('14:00')), 'same-day window');
    a.ok(!inNight({ ...n, enabled: false }, toMinutes('23:30')), 'off when disabled');
  }],
  ['weather: request and parsing', (a) => {
    const url = new URL(forecastUrl({ latitude: 27.95, longitude: -82.46 }));
    a.equal(url.host, 'api.open-meteo.com');
    a.equal(url.searchParams.get('temperature_unit'), 'fahrenheit');
    a.equal(url.searchParams.get('timezone'), 'America/New_York');
    const w = simplify({
      current: { temperature_2m: 71.6, apparent_temperature: 73.2, weather_code: 2, wind_speed_10m: 8.4, is_day: 1 },
      daily: { time: ['2026-12-19', '2026-12-20'], weather_code: [2, 61], temperature_2m_max: [75.4, 70.1], temperature_2m_min: [60.2, 58.8], precipitation_probability_max: [10, 70] },
    });
    a.equal(w.temp, 72);
    a.equal(w.feels, 73);
    a.deepEqual(w.days[1], { date: '2026-12-20', code: 61, high: 70, low: 59, rain: 70 });
    a.deepEqual(w.hours, [], 'no hourly block is fine');
    const hw = simplify({ current: {}, daily: {}, hourly: { time: ['2026-12-19T14:00'], temperature_2m: [70.6], weather_code: [3], precipitation_probability: [40], is_day: [1] } });
    a.deepEqual(hw.hours[0], { time: '2026-12-19T14:00', temp: 71, code: 3, rain: 40, isDay: true });
    a.equal(describe(61).label, 'Light rain');
    a.equal(describe(0, false).emoji, '🌙');
    a.equal(describe(1234).label, '—', 'unknown codes don’t break');
  }],
];
