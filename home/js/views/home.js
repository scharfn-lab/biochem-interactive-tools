// views/home.js — the one-glance screen. It must never scroll on a 1366×768 or 1920×1080
// laptop: every list sits in a fixed-height card, and fitList() hides what doesn't fit and
// shows "+N more" instead. Chores and to-dos can be completed right here with one tap.

import { h, icon, fitList } from '../ui.js';
import { fillEmblem } from '../themes.js';
import { todayISO, longDate, shortWeekday, choreStatus, TZ, addDays } from '../schema.js';
import { eventsOn, timeLabel } from '../calendar.js';
import { upcoming, daysText, milestone, calendarMarkers } from '../countdowns.js';
import * as weather from '../weather.js';
import { person } from '../people.js';
import { markDone } from './chores.js';
import { complete } from './todos.js';
import { isExpired } from './notes.js';

export const title = 'Home';
export const files = ['todos', 'chores', 'notes', 'meals', 'menu', 'countdowns', 'calendar', 'settings'];

export function render(root, { store, navigate }) {
  const settings = store.settings();
  const today = todayISO();
  const cleanups = [];

  // ── Column 1: clock, weather, dinner ──
  const clock = h('div', { class: 'clock', 'aria-live': 'off' });
  const dateLine = h('div', { class: 'clock-date' });
  const tick = () => {
    const now = new Date();
    const use24 = settings.display?.clock24h;
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit', hourCycle: use24 ? 'h23' : 'h12' }).formatToParts(now);
    const time = parts.filter((p) => p.type !== 'dayPeriod').map((p) => p.value).join('').trim();
    const period = parts.find((p) => p.type === 'dayPeriod')?.value;
    clock.replaceChildren(time, period ? h('span', { class: 'ampm' }, period) : null);
    dateLine.textContent = longDate(todayISO(now));
  };
  tick();
  const timer = setInterval(tick, 1000);
  cleanups.push(() => clearInterval(timer));

  const col1 = h('div', { class: 'home-col' },
    clockCard(clock, dateLine),
    weatherCard(settings, cleanups),
    dinnerCard(store, today, navigate));

  // ── Column 2: agenda, chores ──
  const col2 = h('div', { class: 'home-col' },
    agendaCard(store, settings, today, cleanups),
    choresCard(store, settings, today, cleanups));

  // ── Column 3: to-dos, countdowns, pinned notes ──
  const col3 = h('div', { class: 'home-col' },
    todosCard(store, settings, today, cleanups),
    countdownsCard(store, today, cleanups),
    notesCard(store, today, cleanups));

  root.append(col1, col2, col3);
  return () => cleanups.forEach((fn) => fn());
}

function cardHeader(text, href, extra) {
  return h('h2', {}, h('a', { href }, text), extra || null);
}

function dinnerCard(store, today, navigate) {
  const day = store.items('menu').find((d) => d.id === today);
  const slot = day?.dinner;
  const meal = slot?.meal ? store.items('meals').find((m) => m.id === slot.meal) : null;
  const text = meal?.name || slot?.text;
  return h('section', { class: 'card home-card', 'aria-label': 'Tonight’s dinner' },
    cardHeader('Tonight’s dinner', '#/menu'),
    text
      ? h('div', { class: 'home-dinner' }, '🍽️ ', text)
      : h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => navigate('menu') }, 'Nothing planned. Pick something'));
}

// Today's events, then tomorrow's under a small heading; fitList trims what doesn't fit.
function agendaCard(store, settings, today, cleanups) {
  const cal = store.doc('calendar');
  const events = [...(cal.events || []), ...calendarMarkers(store.items('countdowns'), today, addDays(today, 1))];
  const use24 = Boolean(settings.display?.clock24h);
  const tomorrow = addDays(today, 1);
  const row = (e, iso) => h('li', {}, h('div', {
    class: 'home-item event-item', style: `--who:${e.source === 'countdown' ? '#8A4B12' : settings.calendarColors?.[e.source] || 'var(--accent)'}`,
  },
  h('span', { class: 'sub event-when' }, timeLabel(e, iso, use24)),
  h('span', { class: 'grow' }, e.title)));
  const todays = eventsOn(events, today);
  const tomorrows = eventsOn(events, tomorrow);
  const items = [
    ...todays.map((e) => row(e, today)),
    ...(tomorrows.length ? [h('li', { class: 'home-subhead' }, 'Tomorrow'), ...tomorrows.map((e) => row(e, tomorrow))] : []),
  ];
  const list = h('ul', { class: 'home-list' }, items);
  const more = h('div', { class: 'home-more' });
  if (items.length) cleanups.push(fitList(list, more, (n) => (n ? `+${n} more on the calendar` : '')));
  const empty = cal.generatedAt ? 'Nothing on the calendar today or tomorrow.' : 'Your calendar appears here once it’s connected (see “Calendar” in SETUP.md).';
  return h('section', { class: 'card home-card grow', 'aria-label': 'Today' },
    cardHeader('Today', '#/calendar'),
    items.length && !todays.length ? h('p', { class: 'soon' }, 'Nothing today.') : null,
    items.length ? list : h('p', { class: 'soon' }, empty),
    items.length ? more : null);
}

function choresCard(store, settings, today, cleanups) {
  const all = store.items('chores');
  const due = all
    .map((c) => ({ c, s: choreStatus(c, today) }))
    .filter(({ c, s }) => c.lastCompleted !== today && s.state !== 'upcoming')
    .sort((a, b) => a.s.due.localeCompare(b.s.due));
  const doneCount = all.filter((c) => c.lastCompleted === today).length;
  const list = h('ul', { class: 'home-list' }, due.map(({ c, s }) => {
    const who = person(settings, c.assignee);
    return h('li', {}, h('button', {
      class: `home-item ${s.state === 'overdue' ? 'is-overdue' : ''}`, type: 'button', style: `--who:${who.color}`,
      'aria-label': `Mark “${c.title}” done (${who.name})`,
      onclick: () => markDone(store, settings, c, today),
    },
    h('span', { class: 'mini-check', 'aria-hidden': 'true' }),
    h('span', { class: 'grow' }, c.title),
    h('span', { class: 'sub' }, s.state === 'overdue' ? `${who.name} · late` : who.name)));
  }));
  const more = h('div', { class: 'home-more' });
  cleanups.push(fitList(list, more, (n) => (n ? `+${n} more chores` : '')));
  return h('section', { class: 'card home-card grow', 'aria-label': 'Chores today' },
    cardHeader('Chores today', '#/chores', doneCount ? h('span', { class: 'sub muted', style: 'font-size:0.9rem;font-weight:600' }, `${doneCount} done ✓`) : null),
    due.length ? list : h('p', { class: 'soon' }, all.length ? '✨ All done for today.' : 'No chores set up yet.'),
    due.length ? more : null);
}

function todosCard(store, settings, today, cleanups) {
  const max = settings.display?.homeTodoCount || 5;
  const pri = { high: 0, normal: 1, low: 2 };
  const open = store.items('todos').filter((t) => !t.done)
    .sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999') || (pri[a.priority] ?? 1) - (pri[b.priority] ?? 1));
  const shown = open.slice(0, max);
  const list = h('ul', { class: 'home-list' }, shown.map((t) => {
    const who = person(settings, t.assignee);
    const overdue = t.due && t.due < today;
    return h('li', {}, h('button', {
      class: `home-item ${overdue ? 'is-overdue' : ''}`, type: 'button', style: `--who:${who.color}`,
      'aria-label': `Complete “${t.title}” (${who.name})`,
      onclick: () => complete(store, t),
    },
    h('span', { class: 'mini-check square', 'aria-hidden': 'true' }, icon('check')),
    h('span', { class: 'grow' }, t.priority === 'high' ? '❗ ' : '', t.title),
    h('span', { class: 'sub' }, t.due === today ? 'today' : overdue ? 'late' : who.name)));
  }));
  const more = h('div', { class: 'home-more' });
  const extra = open.length - shown.length;
  cleanups.push(fitList(list, more, (n) => (n + extra ? `+${n + extra} more` : '')));
  return h('section', { class: 'card home-card grow', 'aria-label': 'To-dos' },
    cardHeader('To-do', '#/todos'),
    open.length ? list : h('p', { class: 'soon' }, 'Nothing to do. Nice!'),
    open.length ? more : null);
}

function notesCard(store, today, cleanups) {
  const pinned = store.items('notes').filter((n) => n.pinned && !isExpired(n, today))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const list = h('ul', { class: 'home-list' }, pinned.map((n) => h('li', {},
    h('a', { class: `home-sticky note-${n.color || 'yellow'}`, href: '#/notes', style: 'display:block;text-decoration:none' },
      n.title ? h('strong', {}, n.title) : null,
      n.body ? h('span', {}, n.body) : null))));
  const more = h('div', { class: 'home-more' });
  cleanups.push(fitList(list, more, (n) => (n ? `+${n} more notes` : '')));
  return h('section', { class: 'card home-card grow', 'aria-label': 'Pinned notes' },
    cardHeader('Notes', '#/notes', h('span', { 'aria-hidden': 'true' }, icon('pin'))),
    pinned.length ? list : h('p', { class: 'soon' }, 'Pin a note to show it here.'),
    pinned.length ? more : null);
}

function clockCard(clock, dateLine) {
  // The seasonal emblem sits beside the time, never on top of it.
  const emblem = h('div', { class: 'theme-emblem', 'aria-hidden': 'true' });
  fillEmblem(emblem);
  return h('section', { class: 'card clock-card', style: 'display:flex;align-items:center;gap:12px' },
    h('div', { style: 'flex:1;min-width:0' }, clock, dateLine),
    emblem);
}

// ── Weather ─────────────────────────────────────────────────────────────────

function weatherCard(settings, cleanups) {
  const place = settings.weather;
  const body = h('div', { class: 'weather-body' });
  const card = h('section', { class: 'card home-card', 'aria-label': 'Weather' }, body);
  const draw = (entry) => {
    if (!entry?.data) {
      body.replaceChildren(h('h2', {}, 'Weather'), h('p', { class: 'soon' }, place?.latitude ? `Loading the forecast for ${place.name || 'your town'}…` : 'Set a town for the weather in settings.json.'));
      return;
    }
    const w = entry.data;
    const now = weather.describe(w.code, w.isDay);
    const today = w.days[0];
    const old = weather.isStale(entry)
      ? h('span', { class: 'weather-age' }, `as of ${new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit', weekday: 'short' }).format(entry.fetchedAt)}`)
      : null;
    body.replaceChildren(
      h('div', { class: 'weather-now' },
        h('span', { class: 'weather-icon', 'aria-hidden': 'true' }, now.emoji),
        h('span', { class: 'weather-temp' }, `${w.temp}°`),
        h('span', { class: 'weather-desc' },
          h('strong', {}, now.label),
          h('span', {}, `Feels ${w.feels}° · ${today ? `H ${today.high}° L ${today.low}°` : ''}`),
          today?.rain != null ? h('span', {}, `💧 ${today.rain}% rain · 💨 ${w.wind} mph`) : null,
          old)),
      h('ol', { class: 'weather-days', 'aria-label': '5-day forecast' }, w.days.slice(1, 6).map((d) => {
        const x = weather.describe(d.code, true);
        return h('li', { 'aria-label': `${shortWeekday(d.date)}: ${x.label}, high ${d.high}, low ${d.low}${d.rain != null ? `, ${d.rain}% rain` : ''}` },
          h('span', { class: 'wd' }, shortWeekday(d.date)),
          h('span', { class: 'wi', 'aria-hidden': 'true' }, x.emoji),
          h('span', { class: 'wh' }, `${d.high}°`),
          h('span', { class: 'wl' }, `${d.low}°`),
          d.rain != null && d.rain >= 20 ? h('span', { class: 'wr' }, `${d.rain}%`) : h('span', { class: 'wr' }, ''));
      })));
  };
  draw(weather.cached());
  const update = () => weather.refresh(place).then(draw);
  update();
  const timer = setInterval(update, weather.REFRESH_MS);
  cleanups.push(() => clearInterval(timer));
  return card;
}

// ── Countdowns ──────────────────────────────────────────────────────────────

function countdownsCard(store, today, cleanups) {
  const next = upcoming(store.items('countdowns'), today);
  const list = h('ul', { class: 'home-list countdown-list' }, next.map(({ cd, date, days }) => {
    const extra = milestone(cd, date);
    return h('li', {}, h('div', { class: `home-item countdown${days === 0 ? ' is-today' : ''}` },
      h('span', { class: 'cd-emoji', 'aria-hidden': 'true' }, cd.emoji || '📅'),
      h('span', { class: 'grow' }, cd.name, extra ? h('span', { class: 'sub' }, ` · ${extra}`) : null),
      h('span', { class: 'cd-days' }, daysText(days))));
  }));
  const more = h('div', { class: 'home-more' });
  if (next.length) cleanups.push(fitList(list, more, (n) => (n ? `+${n} more` : '')));
  return h('section', { class: 'card home-card grow', 'aria-label': 'Countdowns' },
    h('h2', {}, 'Countdowns'),
    next.length ? list : h('p', { class: 'soon' }, 'No countdowns yet. Ask Claude on your phone to add one.'),
    next.length ? more : null);
}
