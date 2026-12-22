// views/calendar.js (draft v2) — opens on a superscreen-style week: seven columns from today,
// each with that day's forecast, and events colored by whose they are. Agenda and Month are
// the main dashboard's views, shown under this page's own switch (Month · Week · Agenda).

import { h, segmented, fitList } from '../../../js/ui.js';
import { todayISO, shortWeekday, upcomingWeek } from '../../../js/schema.js';
import { timeLabel } from '../../../js/calendar.js';
import { calendarMarkers } from '../../../js/countdowns.js';
import * as weather from '../../../js/weather.js';
import * as classic from '../../../js/views/calendar.js';
import { laneList, byLane, ownerOf } from '../lanes.js';
import { pickLane } from './home.js';

export const title = 'Calendar';
export const files = ['calendar', 'settings', 'countdowns'];
const MARKER_COLOR = '#8A4B12';
const ui = { mode: 'week', offset: 0 }; // offset in weeks from today

export function render(root, ctx) {
  const { store, rerender } = ctx;
  const switcher = segmented({
    label: 'Calendar view', value: ui.mode,
    options: [{ value: 'month', label: 'Month' }, { value: 'week', label: 'Week' }, { value: 'agenda', label: 'Agenda' }],
    onChange: (v) => { ui.mode = v; rerender(); },
  });
  if (ui.mode !== 'week') {
    // The main dashboard draws Agenda and Month. Its toolbar takes this page's bar styling
    // and switch, so the buttons stay in the same spot in every mode.
    classic.calendarUi.mode = ui.mode;
    root.classList.add('v2-cal', 'v2-cal-classic');
    const out = classic.render(root, ctx);
    const bar = root.querySelector('.toolbar');
    bar?.classList.add('v2-cal-bar');
    bar?.querySelector('.segmented')?.replaceWith(switcher);
    return out;
  }

  const settings = store.settings();
  const today = todayISO();
  // Always Monday → Sunday; each column is that weekday's next date (today counts), so on a
  // Wednesday the Monday and Tuesday columns are next week's. ‹ › move a week at a time.
  const days = upcomingWeek(today, ui.offset);
  const cal = store.doc('calendar');
  const events = [...(cal.events || []), ...calendarMarkers(store.items('countdowns'), days[0], days[6])];
  const lanes = laneList(settings);
  const colorOf = (e) => (e.source === 'countdown' ? MARKER_COLOR : lanes.find((l) => l.id === ownerOf(e, settings)).color);
  const forecast = new Map((weather.cached()?.data?.days || []).map((d) => [d.date, d]));
  const use24 = Boolean(settings.display?.clock24h);
  const cleanups = [];

  root.classList.add('v2-cal');
  root.append(h('div', { class: 'toolbar v2-cal-bar' },
    switcher,
    h('div', { class: 'week-nav', role: 'group', 'aria-label': 'Choose week' },
      h('button', { class: 'btn btn-quiet btn-icon', type: 'button', 'aria-label': 'Earlier week', disabled: ui.offset <= 0, onclick: () => { ui.offset -= 1; rerender(); } }, '‹'),
      h('button', { class: 'btn btn-quiet', type: 'button', disabled: !ui.offset, onclick: () => { ui.offset = 0; rerender(); } }, ui.offset ? 'Back to today' : 'Next 7 days'),
      h('button', { class: 'btn btn-quiet btn-icon', type: 'button', 'aria-label': 'Later week', onclick: () => { ui.offset += 1; rerender(); } }, '›')),
    h('span', { class: 'v2-legend' }, lanes.map((l) => h('span', { style: `--c:${l.color}` }, h('i', { 'aria-hidden': 'true' }), l.name)))));

  root.append(h('div', { class: 'v2-week' }, days.map((date) => {
    const list = Object.values(byLane(events, settings, date)).flat()
      .sort((a, b) => (b.allDay - a.allDay) || a.start.localeCompare(b.start));
    const w = forecast.get(date);
    const wx = w ? weather.describe(w.code, true) : null;
    const ul = h('div', { class: 'day-list' }, list.map((e) => h('button', {
      class: `ev${e.allDay ? ' ev-all' : ''}`, type: 'button', style: `--c:${colorOf(e)}`,
      'aria-label': `${timeLabel(e, date, use24)}: ${e.title}`,
      onclick: e.source === 'countdown' ? undefined : () => pickLane(store, settings, e, cal.events || []),
    }, e.allDay ? null : h('span', { class: 'ev-time' }, timeLabel(e, date, use24)), h('span', { class: 'ev-title' }, e.title))));
    const more = h('div', { class: 'c-more' });
    if (list.length) cleanups.push(fitList(ul, more, (n) => (n ? `+${n} more` : '')));
    return h('section', { class: `day${date === today ? ' is-today' : ''}`, 'aria-label': date },
      h('div', { class: 'day-head' },
        h('div', {}, h('b', {}, date === today ? `${shortWeekday(date)} · Today` : shortWeekday(date)), h('span', { class: 'serif' }, String(Number(date.slice(8))))),
        wx ? h('div', { class: 'day-wx', 'aria-label': `${wx.label}, high ${w.high}, low ${w.low}` },
          h('span', { class: 'ic', 'aria-hidden': 'true' }, wx.emoji), h('b', {}, `${w.high}°`), h('span', {}, ` ${w.low}°`),
          w.rain >= 20 ? h('span', { class: 'pop' }, `${w.rain}%`) : null) : null),
      list.length ? ul : h('p', { class: 'c-empty' }, 'Nothing planned'),
      more);
  })));
  return () => cleanups.forEach((fn) => fn());
}
