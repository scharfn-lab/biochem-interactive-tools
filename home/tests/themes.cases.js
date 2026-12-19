// Seasonal theme dates and palettes (js/themes.js).
import {
  pickTheme, memorialDay, themeForNow, activeThemeId, rangeText, themeLabel, birthdayToday,
  halloweenIntensity, decorFor, PALETTES, THEME_IDS, THEME_RANGES, contrast,
} from '../js/themes.js';
import { addDays, weekday } from '../js/schema.js';

const SETTINGS = { people: [{ id: 'sam', name: 'Sam', theme: 'birthdayA', birthday: { month: 4, day: 12 } }, { id: 'alex', name: 'Alex', theme: 'birthdayB', birthday: { month: 2, day: 29 } }] };

export default [
  ['edge dates from the brief', (a) => {
    const expect = {
      '2026-12-01': 'christmas', '2026-12-25': 'christmas', '2026-12-26': 'christmas',
      '2026-12-27': 'newYear', '2026-12-31': 'newYear', '2027-01-01': 'newYear', '2027-01-31': 'newYear',
      '2027-02-01': 'valentines', '2027-02-28': 'valentines', '2028-02-29': 'valentines',
      '2027-03-01': 'stPatricks', '2028-03-01': 'stPatricks', '2027-03-31': 'stPatricks',
      '2027-04-01': 'birthdayA', '2027-04-30': 'birthdayA', '2027-05-01': 'birthdayB',
      '2027-08-31': 'summer', '2027-09-01': 'halloween', '2027-10-31': 'halloween',
      '2027-11-01': 'thanksgiving', '2027-11-30': 'thanksgiving',
    };
    for (const [iso, id] of Object.entries(expect)) a.equal(pickTheme(iso), id, iso);
  }],
  ['Memorial Day is the last Monday of May', (a) => {
    const known = { 2025: '2025-05-26', 2026: '2026-05-25', 2027: '2027-05-31', 2028: '2028-05-29', 2029: '2029-05-28', 2030: '2030-05-27', 2031: '2031-05-26', 2032: '2032-05-31' };
    for (const [y, iso] of Object.entries(known)) a.equal(memorialDay(Number(y)), iso, y);
    for (let y = 2025; y <= 2040; y++) {
      const md = memorialDay(y);
      a.equal(weekday(md), 1, `${md} is a Monday`);
      a.ok(addDays(md, 7).slice(5, 7) === '06', `${md} is the last one in May`);
    }
  }],
  ['Memorial Day boundary: Thursday before is the May birthday, Friday before is Summer', (a) => {
    for (let y = 2025; y <= 2040; y++) {
      const md = memorialDay(y);
      const thu = addDays(md, -4);
      const fri = addDays(md, -3);
      a.equal(weekday(thu), 4, `${thu} is a Thursday`);
      a.equal(pickTheme(thu), 'birthdayB', `${thu} (${y})`);
      a.equal(pickTheme(fri), 'summer', `${fri} (${y})`);
      a.equal(pickTheme(md), 'summer', `${md} Memorial Day (${y})`);
    }
  }],
  ['every day from 2025 to 2040 has exactly one theme (no gaps, no overlaps)', (a) => {
    for (let d = '2025-01-01'; d <= '2040-12-31'; d = addDays(d, 1)) {
      const year = Number(d.slice(0, 4));
      const md = d.slice(5);
      let hits = 0;
      for (const r of THEME_RANGES) {
        const res = (p) => (p.startsWith('memorialDay') ? addDays(memorialDay(year), Number(p.slice(11) || 0)).slice(5) : p);
        const s = res(r.start); const e = res(r.end);
        if (s <= e ? md >= s && md <= e : md >= s || md <= e) hits++;
      }
      if (hits !== 1) a.equal(hits, 1, `${d} matches ${hits} themes`);
    }
  }],
  ['the date is taken in New York time', (a) => {
    a.equal(themeForNow(new Date('2026-12-27T03:30:00Z')), 'christmas', '10:30 pm Dec 26 in New York');
    a.equal(themeForNow(new Date('2026-12-27T05:30:00Z')), 'newYear', '12:30 am Dec 27 in New York');
    a.equal(themeForNow(new Date('2027-09-01T03:59:00Z')), 'summer', '11:59 pm Aug 31 (EDT)');
    a.equal(themeForNow(new Date('2027-09-01T04:00:00Z')), 'halloween', 'midnight Sep 1 (EDT)');
  }],
  ['the override wins over the date; auto follows the date', (a) => {
    a.equal(activeThemeId({ theme: { override: 'halloween' } }, '2026-12-19'), 'halloween');
    a.equal(activeThemeId({ theme: { override: 'auto' } }, '2026-12-19'), 'christmas');
    a.equal(activeThemeId({ theme: { override: 'bogus' } }, '2026-12-19'), 'christmas');
    a.equal(activeThemeId({}, '2026-12-19'), 'christmas');
  }],
  ['range text and labels', (a) => {
    a.equal(rangeText('newYear', 2026), 'Dec 27 – Jan 31');
    a.equal(rangeText('birthdayB', 2027), 'May 1 – May 27');
    a.equal(rangeText('summer', 2027), 'May 28 – Aug 31');
    a.equal(rangeText('valentines', 2027), 'Feb 1 – Feb 28');
    a.equal(rangeText('valentines', 2028), 'Feb 1 – Feb 29');
    a.equal(themeLabel('birthdayA', SETTINGS), 'Sam’s birthday');
    a.equal(themeLabel('birthdayA', {}), 'Birthday (April)');
    a.equal(themeLabel('halloween', SETTINGS), 'Halloween');
  }],
  ['birthday banner only on the day (Feb 29 birthdays get Feb 28 in other years)', (a) => {
    a.equal(birthdayToday(SETTINGS, '2027-04-12'), 'Sam');
    a.equal(birthdayToday(SETTINGS, '2027-04-13'), null);
    a.equal(birthdayToday(SETTINGS, '2028-02-29'), 'Alex');
    a.equal(birthdayToday(SETTINGS, '2027-02-28'), 'Alex');
    a.equal(birthdayToday(SETTINGS, '2028-02-28'), null);
  }],
  ['Halloween gets spookier toward Oct 31', (a) => {
    a.equal(halloweenIntensity('2027-09-01'), 0);
    a.equal(halloweenIntensity('2027-10-31'), 1);
    const bats = (iso) => decorFor('halloween', { intensity: halloweenIntensity(iso) }).filter((d) => d.shape === 'bat').length;
    a.ok(bats('2027-09-02') < bats('2027-10-15') && bats('2027-10-15') < bats('2027-10-31'), 'more bats each week');
    a.ok(!decorFor('halloween', { intensity: 0.2 }).some((d) => d.shape === 'web'));
    a.ok(decorFor('halloween', { intensity: 1 }).some((d) => d.shape === 'web'), 'cobwebs in the last stretch');
  }],
  ['decorations are the same for the same day, and stay on screen', (a) => {
    a.deepEqual(decorFor('christmas', { seed: 20261219 }), decorFor('christmas', { seed: 20261219 }));
    for (const id of THEME_IDS) {
      const items = decorFor(id, { intensity: 1, seed: 7 });
      a.ok(items.length > 0, `${id} has decorations`);
      a.ok(items.length <= 30, `${id} stays light (${items.length} shapes)`);
      for (const d of items) a.ok(d.x >= 0 && d.x <= 100 && d.y >= 0 && d.y <= 100, `${id} ${d.shape} on screen`);
    }
  }],
  ['every palette is readable (WCAG AA)', (a) => {
    const pairs = [
      ['text', 'surface', 4.5], ['text', 'surface2', 4.5], ['textMuted', 'surface', 4.5], ['textMuted', 'surface2', 4.5],
      ['text', 'accentSoft', 4.5], ['onBg', 'bg', 4.5], ['onBgMuted', 'bg', 4.5], ['accentText', 'accent', 4.5],
      ['accent', 'surface', 3], ['topbarText', 'topbarBg', 4.5], ['navText', 'navBg', 4.5], ['navActiveText', 'navActiveBg', 4.5],
    ];
    for (const [id, p] of Object.entries(PALETTES)) {
      for (const [fg, bg, min] of pairs) {
        const c = contrast(p[fg], p[bg]);
        a.ok(c >= min, `${id}: ${fg} on ${bg} is ${c.toFixed(2)}:1, needs ${min}:1`);
      }
    }
  }],
  ['every theme has a palette', (a) => {
    for (const id of THEME_IDS) a.ok(PALETTES[id], id);
  }],
];
