// The v2 draft (home/v2): schedule lanes, the daily summary, jokes, the combined To Do list,
// and its Home and Calendar screens rendered against an isolated test store.
import { laneList, ownerOf, byLane, moveEvent, eventTiming } from '../v2/js/lanes.js';
import { briefing, weatherTip } from '../v2/js/brief.js';
import { JOKES, jokeFor } from '../v2/js/jokes.js';
import { sections } from '../v2/js/views/todo.js';
import * as v2Home from '../v2/js/views/home.js';
import * as v2Calendar from '../v2/js/views/calendar.js';
import * as v2Todo from '../v2/js/views/todo.js';
import { withStore } from './sync.cases.js';
import { todayISO, addDays } from '../js/schema.js';

const SETTINGS = {
  version: 1,
  people: [{ id: 'sam', name: 'Sam', color: '#B8336A' }, { id: 'alex', name: 'Alex', color: '#1F6FB2' }],
  bothColor: '#6A4C9C', categories: ['Other'], staples: [], display: {},
  calendarOwners: { outlook: 'alex', google: 'both' },
};
const T = '2026-12-01T10:00:00Z';
const ev = (id, source, start, end, extra = {}) => ({ id, source, title: id, start, end, allDay: false, ...extra });

function mount(view, store) {
  const root = document.createElement('div');
  document.getElementById('view-sandbox').append(root);
  let cleanup;
  const ctx = { store, navigate: () => {}, rerender: () => { cleanup?.(); root.replaceChildren(); cleanup = view.render(root, ctx); } };
  cleanup = view.render(root, ctx);
  return { root, rerender: ctx.rerender, unmount: () => { cleanup?.(); root.remove(); } };
}
const find = (root, selector, text) => [...root.querySelectorAll(selector)].find((el) => el.textContent.includes(text));
const closeSheets = () => { for (const d of document.querySelectorAll('dialog.sheet')) d.close(); document.getElementById('toasts').replaceChildren(); };

export default [
  ['lanes: people, then Together; owner from overrides, then the feed', (a) => {
    a.deepEqual(laneList(SETTINGS).map((l) => l.id), ['sam', 'alex', 'both']);
    a.equal(ownerOf(ev('x', 'outlook', '2026-12-20T09:00:00-05:00'), SETTINGS), 'alex');
    a.equal(ownerOf(ev('y', 'google', '2026-12-20T09:00:00-05:00'), SETTINGS), 'both');
    a.equal(ownerOf(ev('z', 'icloud', '2026-12-20T09:00:00-05:00'), SETTINGS), 'both', 'unknown feeds are shared');
    a.equal(ownerOf(ev('y', 'google', ''), { ...SETTINGS, laneOverrides: { y: 'sam' } }), 'sam');
    a.equal(ownerOf(ev('y', 'google', ''), { ...SETTINGS, laneOverrides: { y: 'gone' } }), 'both', 'a removed person falls back');
    const lanes = byLane([ev('a', 'outlook', '2026-12-20T13:00:00-05:00'), ev('b', 'google', '2026-12-20T09:00:00-05:00'), ev('c', 'google', '2026-12-21T09:00:00-05:00')], SETTINGS, '2026-12-20');
    a.deepEqual(Object.fromEntries(Object.entries(lanes).map(([k, v]) => [k, v.map((e) => e.id)])), { sam: [], alex: ['a'], both: ['b'] });
  }],
  ['lanes: moving an event, moving it back, and pruning old overrides', (a) => {
    const e = ev('g1', 'google', '2026-12-20T09:00:00-05:00');
    const s1 = { ...SETTINGS, laneOverrides: { old: 'sam' } };
    const o1 = moveEvent(s1, e, 'sam', [e]);
    a.deepEqual(o1, { g1: 'sam' }, 'old override for a vanished event is pruned');
    a.deepEqual(moveEvent({ ...SETTINGS, laneOverrides: o1 }, e, 'both', [e]), {}, 'back to its natural lane = no override');
  }],
  ['lanes: past / now / later', (a) => {
    const e = ev('t', 'google', '2026-12-20T13:00:00-05:00', '2026-12-20T14:00:00-05:00');
    a.equal(eventTiming(e, '2026-12-20', '12:59'), 'later');
    a.equal(eventTiming(e, '2026-12-20', '13:00'), 'now');
    a.equal(eventTiming(e, '2026-12-20', '14:00'), 'past');
    const overnight = ev('o', 'google', '2026-12-19T22:00:00-05:00', '2026-12-20T02:00:00-05:00');
    a.equal(eventTiming(overnight, '2026-12-20', '01:00'), 'now', 'started yesterday');
    a.equal(eventTiming({ ...e, allDay: true }, '2026-12-20', '23:00'), 'later');
  }],
  ['summary: title, per-person lines, dinner, to-dos, weather tip', (a) => {
    const b = briefing({
      lanes: [
        { name: 'Sam', events: [{ title: 'Dentist', allDay: false, start: '2026-12-20T16:00:00-05:00' }] },
        { name: 'Alex', events: [{ title: 'Standup', allDay: false, start: '2026-12-20T09:00:00-05:00' }, { title: 'Review', allDay: false, start: '2026-12-20T13:30:00-05:00' }] },
        { name: 'Together', events: [{ title: 'Trash', allDay: true, start: '2026-12-20' }] },
      ],
      dinner: 'Tacos', dueToday: 2, overdue: 1, weather: { high: 70, low: 60, rain: 70 },
    });
    a.equal(b.title, 'A busy afternoon, a slow evening');
    a.deepEqual(b.lines, [
      'Sam has Dentist at 4 PM.',
      'Alex has Standup at 9 AM and Review at 1:30 PM.',
      'Dinner is Tacos.',
      '2 to-dos due today and 1 overdue.',
      'Rain likely (70%). Grab an umbrella.',
    ]);
    a.equal(briefing({}).title, 'A wide-open day');
    a.equal(weatherTip({ high: 80, low: 70, rain: 0 }), null, 'an ordinary day needs no tip');
    a.equal(weatherTip({ high: 95, low: 78, rain: 10 }), 'Hot one: up to 95°.');
  }],
  ['jokes: one per day, stable, every joke has a punchline', (a) => {
    a.ok(JOKES.length >= 30);
    a.ok(JOKES.every(([q, ans]) => q.trim() && ans.trim()));
    a.deepEqual(jokeFor('2026-12-20'), jokeFor('2026-12-20'));
    a.ok(jokeFor('2026-12-20') !== jokeFor('2026-12-21'));
  }],
  ['to do: chores and to-dos share sections; done today and filters', (a) => {
    const today = '2026-12-20';
    const todos = [
      { id: 't1', title: 'Due today', assignee: 'sam', due: today, done: false },
      { id: 't2', title: 'Someday', assignee: 'alex', due: null, done: false },
      { id: 't3', title: 'Far off', assignee: 'both', due: '2027-02-01', done: false },
    ];
    const chores = [{ id: 'c1', title: 'Dishes', assignee: 'both', recurrence: { type: 'daily' }, startDate: '2026-12-01', lastCompleted: '2026-12-19', completedFor: '2026-12-19' }];
    const s = sections(todos, chores, today);
    a.deepEqual(s.today.map((r) => r.item.id).sort(), ['c1', 't1']);
    a.deepEqual(s.anytime.map((r) => r.item.id), ['t2']);
    a.deepEqual(s.later.map((r) => r.item.id), ['t3']);
    const samOnly = sections(todos, chores, today, 'sam');
    a.deepEqual(samOnly.today.map((r) => r.item.id).sort(), ['c1', 't1'], 'shared items show for each person');
    a.equal(samOnly.anytime.length, 0);
  }],
  ['v2 Home: lanes from the feed owner, tap to move, shopping and to-do', async (a) => {
    const today = todayISO();
    const calendar = { version: 1, generatedAt: T, sources: [], events: [
      ev('w1', 'outlook', `${today}T23:00:00-05:00`, `${today}T23:30:00-05:00`, { title: 'Late call' }),
      ev('g1', 'google', `${today}T23:10:00-05:00`, `${today}T23:40:00-05:00`, { title: 'Movie night' }),
    ] };
    await withStore({
      settings: SETTINGS, calendar,
      groceries: { version: 1, items: [{ id: 'g_milk1234', item: 'Milk', qty: null, unit: '', category: 'Other', checked: false, checkedAt: null, manual: true, fromMeals: [], createdAt: T, updatedAt: T }] },
      todos: { version: 1, items: [{ id: 't_aaaa1111', title: 'Mail cards', notes: '', assignee: 'sam', due: today, priority: 'normal', done: false, doneAt: null, createdAt: T, updatedAt: T }] },
    }, async (store) => {
      const v = mount(v2Home, store);
      const col = (name) => find(v.root, '.c-col', name);
      a.ok(col('Alex').textContent.includes('Late call'), 'Outlook → Alex');
      a.ok(col('Together').textContent.includes('Movie night'), 'Google → Together');
      find(v.root, '.c-row', 'Movie night').click();
      const dlg = document.querySelector('dialog.sheet[open]');
      find(dlg, 'button', 'Sam').click();
      a.equal(store.settings().laneOverrides.g1, 'sam');
      v.rerender();
      a.ok(col('Sam').textContent.includes('Movie night'), 'moved and remembered');

      find(v.root, '.v2-item', 'Milk').click();
      a.equal(store.items('groceries')[0].checked, true, 'tap checks it off');
      v.rerender();
      a.ok(find(v.root, '.clear-btn', 'Clear 1'));
      find(v.root, '.v2-item', 'Mail cards').click();
      a.equal(store.items('todos')[0].done, true);
      a.ok(v.root.querySelector('.spot'), 'joke / summary card');
      v.unmount();
      closeSheets();
    });
  }],
  ['v2 Calendar: week by default, Agenda and Month from the same switch', async (a) => {
    const today = todayISO();
    await withStore({ settings: SETTINGS, calendar: { version: 1, generatedAt: T, sources: [], events: [ev('o1', 'outlook', `${addDays(today, 2)}T10:00:00-05:00`, `${addDays(today, 2)}T11:00:00-05:00`, { title: 'Review' })] } }, async (store) => {
      const v = mount(v2Calendar, store);
      a.equal(v.root.querySelectorAll('.v2-week .day').length, 7);
      a.ok(v.root.querySelectorAll('.v2-week .day')[2].textContent.includes('Review'));
      find(v.root, '[role="radio"]', 'Agenda').click();
      a.ok(v.root.querySelector('.event-row') || v.root.textContent.includes('Review'), 'agenda shows the event');
      a.equal(v.root.querySelectorAll('[role="radio"]').length, 3, 'one switch, three choices');
      find(v.root, '[role="radio"]', 'Week').click();
      v.unmount();
    });
  }],
  ['v2 To Do: a chore checks off and comes back tomorrow', async (a) => {
    const today = todayISO();
    await withStore({ settings: SETTINGS, todos: { version: 1, items: [] }, chores: { version: 1, items: [{ id: 'c_dish1234', title: 'Dishes', notes: '', assignee: 'both', recurrence: { type: 'daily' }, startDate: addDays(today, -5), lastCompleted: addDays(today, -1), completedFor: addDays(today, -1), lastCompletedBy: null, createdAt: T, updatedAt: T }] } }, async (store) => {
      const v = mount(v2Todo, store);
      a.ok(find(v.root, '.row', 'Dishes').textContent.includes('Every day'));
      find(v.root, '.row', 'Dishes').querySelector('.check').click();
      a.equal(store.items('chores')[0].lastCompleted, today);
      v.rerender();
      a.ok(find(v.root, '.section-title', 'Done today'));
      v.unmount();
      closeSheets();
    });
  }],
];
