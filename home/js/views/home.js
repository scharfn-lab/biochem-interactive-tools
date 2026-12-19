// views/home.js — the one-glance screen. It must never scroll on a 1366×768 or 1920×1080
// laptop: every list sits in a fixed-height card, and fitList() hides what doesn't fit and
// shows "+N more" instead. Chores and to-dos can be completed right here with one tap.

import { h, icon, fitList } from '../ui.js';
import { fillEmblem } from '../themes.js';
import { todayISO, longDate, choreStatus, TZ } from '../schema.js';
import { person } from '../people.js';
import { markDone } from './chores.js';
import { complete } from './todos.js';
import { isExpired } from './notes.js';

export const title = 'Home';
export const files = ['todos', 'chores', 'notes', 'meals', 'menu', 'countdowns', 'calendar'];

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
    h('section', { class: 'card home-card', 'aria-label': 'Weather' },
      h('h2', {}, 'Weather'),
      h('p', { class: 'soon' }, `Current conditions and a 5-day forecast for ${settings.weather?.name || 'your town'} arrive in build phase 5.`)),
    dinnerCard(store, today, navigate));

  // ── Column 2: agenda, chores ──
  const col2 = h('div', { class: 'home-col' },
    agendaCard(store, today),
    choresCard(store, settings, today, cleanups));

  // ── Column 3: to-dos, countdowns, pinned notes ──
  const col3 = h('div', { class: 'home-col' },
    todosCard(store, settings, today, cleanups),
    h('section', { class: 'card home-card', 'aria-label': 'Countdowns' },
      h('h2', {}, 'Countdowns'),
      h('p', { class: 'soon' }, 'Days until birthdays and holidays arrive in build phase 5.')),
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

function agendaCard(store, today) {
  const cal = store.doc('calendar');
  const events = (cal.events || []).filter((e) => e.start.slice(0, 10) === today);
  return h('section', { class: 'card home-card grow', 'aria-label': 'Today' },
    cardHeader('Today', '#/calendar'),
    events.length
      ? h('ul', { class: 'home-list' }, events.map((e) => h('li', {}, h('div', { class: 'home-item' }, h('span', { class: 'grow' }, e.title)))))
      : h('p', { class: 'soon' }, cal.generatedAt ? 'Nothing on the calendar today.' : 'Your calendar appears here once it’s connected (build phase 4).'));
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
