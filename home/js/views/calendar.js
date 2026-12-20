// views/calendar.js — read-only calendar from calendar.json (refreshed every 15 minutes by the
// data repo's GitHub Action). Agenda (the next 3 weeks) and Month views. Events are added in
// Google Calendar or Outlook, never here.

import { h, sheet, segmented } from '../ui.js';
import { todayISO, shortWeekday, longDate, addDays } from '../schema.js';
import { eventsOn, timeLabel, agenda, monthWeeks, shiftMonth } from '../calendar.js';
import { calendarMarkers } from '../countdowns.js';

export const title = 'Calendar';
export const files = ['calendar', 'settings', 'countdowns'];
const MARKER_COLOR = '#8A4B12'; // birthdays and holidays from countdowns.json

const AGENDA_DAYS = 21;
const MONTH_LINES = 3; // event titles shown in a month cell before "+N more"
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const ui = { mode: 'agenda', month: null }; // kept while the app is open
export { ui as calendarUi }; // the v2 draft drives Agenda/Month from its own switch

export function render(root, { store, rerender }) {
  const cal = store.doc('calendar');
  const settings = store.settings();
  const events = cal.events || [];
  const today = todayISO();
  const ctx = { settings, use24: Boolean(settings.display?.clock24h), today };
  if (!ui.month) ui.month = { year: Number(today.slice(0, 4)), month: Number(today.slice(5, 7)) };

  root.classList.add('stack');
  const modes = segmented({
    label: 'Calendar view', value: ui.mode,
    options: [{ value: 'agenda', label: 'Agenda' }, { value: 'month', label: 'Month' }],
    onChange: (v) => { ui.mode = v; rerender(); },
  });
  const toolbar = h('div', { class: 'toolbar' }, modes);
  root.append(toolbar);

  const notice = statusNotice(cal);
  if (notice) root.append(notice);

  if (ui.mode === 'month') {
    const label = `${MONTHS[ui.month.month - 1]} ${ui.month.year}`;
    const isThisMonth = ui.month.year === Number(today.slice(0, 4)) && ui.month.month === Number(today.slice(5, 7));
    toolbar.append(h('div', { class: 'week-nav', role: 'group', 'aria-label': 'Choose month' },
      h('button', { class: 'btn btn-quiet btn-icon', type: 'button', 'aria-label': 'Previous month', onclick: () => { ui.month = shiftMonth(ui.month, -1); rerender(); } }, '‹'),
      h('button', {
        class: 'btn btn-quiet week-label', type: 'button', disabled: isThisMonth,
        onclick: () => { ui.month = null; rerender(); },
      }, isThisMonth ? label : h('span', {}, label, h('small', {}, ' · back to today'))),
      h('button', { class: 'btn btn-quiet btn-icon', type: 'button', 'aria-label': 'Next month', onclick: () => { ui.month = shiftMonth(ui.month, 1); rerender(); } }, '›')));
    const weeks = monthWeeks(ui.month.year, ui.month.month);
    root.append(monthView([...events, ...calendarMarkers(store.items('countdowns'), weeks[0][0], weeks.at(-1)[6])], ctx));
  } else {
    root.append(agendaView([...events, ...calendarMarkers(store.items('countdowns'), today, addDays(today, AGENDA_DAYS))], ctx));
  }
}

function statusNotice(cal) {
  if (!cal.generatedAt) {
    return h('p', { class: 'notice' }, 'The calendar isn’t connected yet. Add your Google Calendar’s secret iCal address to the data repo (see “Calendar” in SETUP.md). Events then appear within 15 minutes.');
  }
  const failed = (cal.sources || []).filter((s) => s.ok === false);
  if (!failed.length) return null;
  return h('p', { class: 'notice' }, failed.map((s) => `${s.label} couldn’t be refreshed (${s.error}). Showing its last saved events.`).join(' '));
}

/** The source's color from settings.calendarColors. */
function colorOf(settings, e) {
  if (e.source === 'countdown') return MARKER_COLOR;
  return settings.calendarColors?.[e.source] || 'var(--accent)';
}

function dayName(iso, today) {
  if (iso === today) return 'Today';
  if (iso === addDays(today, 1)) return 'Tomorrow';
  return `${shortWeekday(iso)}, ${longDate(iso).replace(/^\w+, /, '')}`;
}

export function eventRow(e, iso, { settings, use24 }) {
  return h('li', { class: 'row event-row', style: `--who:${colorOf(settings, e)}` },
    h('span', { class: 'event-time' }, timeLabel(e, iso, use24)),
    h('span', { class: 'event-text' },
      h('span', { class: 'event-title' }, e.title),
      e.location ? h('span', { class: 'event-where' }, e.location) : null));
}

function agendaView(events, ctx) {
  const days = agenda(events, ctx.today, AGENDA_DAYS);
  if (!days.length) return h('p', { class: 'empty card' }, `Nothing on the calendar in the next ${AGENDA_DAYS / 7} weeks.`);
  return h('div', { class: 'stack agenda' }, days.map(({ date, events: list }) => h('section', { class: 'agenda-day', 'aria-label': longDate(date) },
    h('h2', { class: `section-title${date === ctx.today ? ' is-today' : ''}` }, h('span', {}, dayName(date, ctx.today))),
    h('ul', { class: 'rows' }, list.map((e) => eventRow(e, date, ctx))))));
}

function monthView(events, ctx) {
  const weeks = monthWeeks(ui.month.year, ui.month.month);
  const grid = h('div', { class: 'month-grid', role: 'grid', 'aria-label': `${MONTHS[ui.month.month - 1]} ${ui.month.year}`, style: `--weeks:${weeks.length}` });
  for (const name of ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']) grid.append(h('div', { class: 'month-head', role: 'columnheader' }, name));
  for (const week of weeks) {
    for (const date of week) {
      const list = eventsOn(events, date);
      const outside = Number(date.slice(5, 7)) !== ui.month.month;
      const extra = list.length - MONTH_LINES;
      grid.append(h('button', {
        class: `month-cell${date === ctx.today ? ' is-today' : ''}${outside ? ' is-outside' : ''}${date < ctx.today ? ' is-past' : ''}`,
        type: 'button', role: 'gridcell',
        'aria-label': `${longDate(date)}: ${list.length ? list.map((e) => e.title).join(', ') : 'nothing planned'}`,
        onclick: () => dayDetails(date, list, ctx),
      },
      h('span', { class: 'month-date' }, String(Number(date.slice(8)))),
      list.slice(0, extra > 0 ? MONTH_LINES - 1 : MONTH_LINES).map((e) => h('span', { class: `month-event${e.allDay ? ' is-allday' : ''}`, style: `--who:${colorOf(ctx.settings, e)}` }, e.title)),
      extra > 0 ? h('span', { class: 'month-more' }, `+${extra + 1} more`) : null));
    }
  }
  return grid;
}

function dayDetails(date, list, ctx) {
  return sheet((close) => [
    h('h2', {}, dayName(date, ctx.today) === 'Today' ? `Today, ${longDate(date)}` : longDate(date)),
    list.length ? h('ul', { class: 'rows' }, list.map((e) => eventRow(e, date, ctx))) : h('p', { class: 'muted' }, 'Nothing on the calendar.'),
    h('div', { class: 'sheet-actions' }, h('button', { class: 'btn', type: 'button', onclick: () => close() }, 'Close')),
  ], { label: longDate(date) });
}
