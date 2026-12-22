// The v2 draft (home/v2): schedule lanes, the daily summary, jokes, the combined To Do list,
// and its Home and Calendar screens rendered against an isolated test store.
import { laneList, ownerOf, byLane, moveEvent, eventTiming } from '../v2/js/lanes.js';
import { personBrief, weatherTip } from '../v2/js/brief.js';
import { finishOptions, dueText, progress, sortProjects, toggleStep, weekEnd, monthEnd } from '../v2/js/projects.js';
import { totals, reminders, priceText, MISSING_DATE } from '../v2/js/subscriptions.js';
import * as v2Projects from '../v2/js/views/projects.js';
import * as v2Subs from '../v2/js/views/subscriptions.js';
import { JOKES, jokeFor } from '../v2/js/jokes.js';
import { eveningFor, setEvening, detailLine } from '../v2/js/evenings.js';
import { sections } from '../v2/js/views/todo.js';
import * as v2Home from '../v2/js/views/home.js';
import * as v2Calendar from '../v2/js/views/calendar.js';
import * as v2Todo from '../v2/js/views/todo.js';
import * as v2Photos from '../v2/js/views/photos.js';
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
  ['brief: one person, Calendar / Dinner / Weather', (a) => {
    const b = personBrief({
      name: 'Sam',
      events: [
        { title: 'Review', allDay: false, start: '2026-12-20T13:30:00-05:00' },
        { title: 'Trash', allDay: true, start: '2026-12-20', shared: true },
        { title: 'Dinner out', allDay: false, start: '2026-12-20T18:00:00-05:00', shared: true },
      ],
      dinner: 'Tacos', weather: { code: 61, high: 70, low: 60, rain: 70 },
    });
    a.equal(b.title, 'Sam’s day');
    a.deepEqual(b.sections, [
      { label: 'Calendar', text: 'Trash (all day) (together), Review at 1:30 PM, Dinner out at 6 PM (together).' },
      { label: 'Dinner', text: 'Tacos.' },
      { label: 'Weather', text: 'Light rain, 70° / 60°. Rain likely (70%). Grab an umbrella.' },
    ]);
    const empty = personBrief({ name: 'Alex' });
    a.deepEqual(empty.sections.map((s) => s.text), ['Nothing on the calendar.', 'Not planned yet.', 'No forecast yet.']);
    a.equal(weatherTip({ high: 80, low: 70, rain: 0 }), null, 'an ordinary day needs no tip');
    a.equal(weatherTip({ high: 95, low: 78, rain: 10 }), 'Hot one: up to 95°.');
  }],
  ['projects: finish-by buttons, due text, steps and order', (a) => {
    a.equal(weekEnd('2026-12-20'), '2026-12-20', 'Sunday ends its own week');
    a.equal(weekEnd('2026-12-21'), '2026-12-27');
    a.equal(monthEnd('2026-12-20', 2), '2027-02-28');
    const o = Object.fromEntries(finishOptions('2026-12-21').map((x) => [x.key, x.dueBy]));
    a.deepEqual([o.w0, o.w1, o.m0, o.m1, o.none], ['2026-12-27', '2027-01-03', '2026-12-31', '2027-01-31', null]);
    a.equal(dueText({ dueKind: 'month', dueBy: '2027-01-31', status: 'idea' }, '2026-12-21'), 'By end of January 2027');
    a.equal(dueText({ dueKind: 'week', dueBy: '2026-12-27', status: 'idea' }, '2026-12-21'), 'By Dec 27');
    a.equal(dueText({ dueKind: 'week', dueBy: '2026-12-13', status: 'doing' }, '2026-12-21'), 'Was due by Dec 13');
    const p = { id: 'p', title: 'Rack', status: 'idea', steps: [{ id: 'a', title: 'Plan', done: false }, { id: 'b', title: 'Build', done: false }] };
    const t = toggleStep(p, 'a');
    a.equal(t.status, 'doing', 'ticking a step starts it');
    a.deepEqual(progress(t), { done: 1, total: 2 });
    a.deepEqual(sortProjects([{ title: 'Z', status: 'done' }, { title: 'B', status: 'idea', dueBy: null }, { title: 'A', status: 'idea', dueBy: '2027-01-01' }]).map((x) => x.title), ['A', 'B', 'Z']);
  }],
  ['subscriptions: monthly totals, prices and reminders', (a) => {
    const items = [
      { name: 'Park', decision: 'renew', price: 600, period: 'year', renews: '2027-01-01' },
      { name: 'Flix', decision: 'renew', price: 17.99, period: 'month', renews: '2026-12-22' },
      { name: 'Sport', decision: 'cancel', price: 10, period: 'month', renews: '2026-12-19' },
      { name: 'Later', decision: 'renew', price: null, period: 'month', renews: null },
    ];
    const t = totals(items);
    a.equal(Math.round(t.renew * 100), 6799, '50 + 17.99');
    a.equal(t.cancel, 10);
    a.equal(priceText(items[0]), '$600/yr');
    a.equal(priceText(items[1]), '$17.99/mo');
    a.deepEqual(reminders(items, '2026-12-20').map((r) => r.text), ['Cancel Sport: renewal was 1 day ago', 'Flix renews in 2 days', 'Park renews in 12 days']);
    a.equal(MISSING_DATE, '!Enter Renewal Date!');
  }],
  ['jokes: one per day, stable, every joke has a punchline', (a) => {
    a.ok(JOKES.length >= 30);
    a.ok(JOKES.every(([q, ans]) => q.trim() && ans.trim()));
    a.deepEqual(jokeFor('2026-12-20'), jokeFor('2026-12-20'));
    a.ok(jokeFor('2026-12-20') !== jokeFor('2026-12-21'));
  }],
  ['evenings: weekly plan, one-night changes, "every week from now on"', (a) => {
    const mon = '2026-12-21'; const nextMon = '2026-12-28'; const tue = '2026-12-22';
    const plan = { weekly: { mon: { title: 'Movie night', detail: '', prompt: 'Select movie' } }, dates: {} };
    a.equal(eveningFor(plan, nextMon).entry.title, 'Movie night', 'weekly plan repeats');
    a.equal(eveningFor(plan, tue).entry, null, 'no plan = TBD');
    a.deepEqual(detailLine(eveningFor(plan, mon).entry), { text: 'Select movie', hint: true });
    let next = setEvening(plan, mon, { title: 'Movie night', detail: 'Up', prompt: 'Select movie' }, { today: mon });
    a.equal(eveningFor(next, mon).entry.detail, 'Up', 'this week only');
    a.equal(eveningFor(next, nextMon).entry.detail, '', 'next week keeps the usual plan');
    next = setEvening(next, nextMon, null, { today: mon });
    a.equal(eveningFor(next, nextMon).entry, null, 'TBD for one night');
    next = setEvening(next, mon, { title: 'Game night', detail: '' }, { repeat: true, today: mon });
    a.equal(next.weekly.mon.title, 'Game night');
    a.equal(eveningFor(next, nextMon).entry.title, 'Game night', 'repeat clears later one-night changes on that weekday');
    a.equal(eveningFor(next, '2027-01-04').entry.title, 'Game night');
    next = setEvening({ weekly: {}, dates: { '2026-12-01': null, [tue]: { title: 'Out' } } }, mon, null, { today: mon });
    a.ok(!('2026-12-01' in next.dates), 'old changes are pruned');
    a.ok(tue in next.dates, 'recent ones stay');
  }],
  ['to do: chores and to-dos share sections; done today and filters', (a) => {
    const today = '2026-12-20';
    const todos = [
      { id: 't1', title: 'Due today', assignee: 'sam', due: today, done: false },
      { id: 't2', title: 'Someday', assignee: 'alex', due: null, done: false },
      { id: 't3', title: 'Far off', assignee: 'both', due: '2027-02-01', done: false },
    ];
    const chores = [{ id: 'c1', title: 'Dishes', assignee: 'both', recurrence: { type: 'daily' }, startDate: '2026-12-01', lastCompleted: '2026-12-19', completedFor: '2026-12-19' }];
    todos.push({ id: 't4', title: 'Tomorrow', assignee: 'sam', due: '2026-12-21', done: false }, { id: 't5', title: 'In a week', assignee: 'sam', due: '2026-12-27', done: false });
    const s = sections(todos, chores, today);
    a.deepEqual(s.today.map((r) => r.item.id).sort(), ['c1', 't1']);
    a.deepEqual(s.anytime.map((r) => r.item.id), ['t2']);
    a.deepEqual(s.soon.map((r) => r.item.id), ['t4', 't5'], 'tomorrow through 7 days out is This week');
    a.deepEqual(s.later.map((r) => r.item.id), ['t3'], 'more than a week out');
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
  ['Home photo: a random pick that never repeats the current one', (a) => {
    a.equal(v2Home.randomOther(1, 0), 0);
    for (let cur = 0; cur < 4; cur++) {
      for (const r of [0, 0.3, 0.6, 0.999]) {
        const i = v2Home.randomOther(4, cur, () => r);
        a.ok(i >= 0 && i < 4 && i !== cur, `n=4 cur=${cur} r=${r} gave ${i}`);
      }
    }
    const seen = new Set(Array.from({ length: 200 }, () => v2Home.randomOther(5, 2)));
    a.deepEqual([...seen].sort(), [0, 1, 3, 4], 'every other photo comes up');
  }],
  ['v2 Home: shopping and to do sit side by side; the photo tile shows one album photo', async (a) => {
    const items = ['a', 'b', 'c'].map((x, i) => ({ id: `p_00000000${i}${i}`, url: `https://lh3.googleusercontent.com/pw/${x}`, w: 4, h: 3 }));
    await withStore({ settings: SETTINGS, photos: { version: 1, generatedAt: T, ok: true, error: null, items } }, async (store) => {
      const v = mount(v2Home, store);
      const lists = v.root.querySelector('.v2-lists');
      a.equal(lists.querySelectorAll(':scope > .v2-card').length, 2, 'two cards in the lists area');
      const tile = v.root.querySelector('.v2-photo');
      a.ok(tile, 'photo tile');
      a.equal(tile.querySelectorAll('.ph-thumb, .ph-nav, .ph-count').length, 0, 'just the photo, no slideshow controls');
      const src = () => [...tile.querySelectorAll('img')].map((i) => i.getAttribute('src')).filter(Boolean);
      a.ok(src().length === 1 && /\/pw\/[abc]=w1000-h700$/.test(src()[0]));
      const first = src()[0];
      tile.querySelector('.ph-tap').click(); // (the fake addresses never load, so the fade doesn't swap layers here)
      a.ok(src().length === 1 && src()[0] !== first, 'a tap asks for a different photo');
      a.equal(tile.querySelector('.ph-open').getAttribute('href'), '#/photos', 'corner button opens the Photos tab');
      v.unmount();
    });
    await withStore({ settings: SETTINGS }, async (store) => {
      const v = mount(v2Home, store);
      a.ok(v.root.querySelector('.v2-photo.is-empty'), 'placeholder until the album is connected');
      v.unmount();
    });
  }],
  ['v2 Home: dinners and evenings run Monday to Sunday, today marked', async (a) => {
    const today = todayISO();
    await withStore({ settings: SETTINGS }, async (store) => {
      const v = mount(v2Home, store);
      for (const sel of ['.v2-dinners:not(.v2-evenings) .dn-day', '.ev-day']) {
        const boxes = [...v.root.querySelectorAll(sel)];
        a.equal(boxes.length, 7);
        a.deepEqual(boxes.map((b) => b.getAttribute('aria-label').split(/[: ]/)[0].slice(0, 3)), ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], `${sel}: Monday first`);
        a.equal(boxes.filter((b) => b.classList.contains('is-today')).length, 1, `${sel}: one today`);
      }
      v.unmount();
    });
  }],
  ['v2 Home: evening boxes show the plan; the window changes one night or every week', async (a) => {
    const today = todayISO();
    const settings = { ...SETTINGS, evenings: { weekly: { [['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][new Date(`${today}T12:00:00Z`).getUTCDay()]]: { title: 'Movie night', detail: '', prompt: 'Select movie' } }, dates: {} } };
    await withStore({ settings }, async (store) => {
      const v = mount(v2Home, store);
      const box = () => v.root.querySelector('.ev-day.is-today');
      a.equal(v.root.querySelectorAll('.ev-day').length, 7);
      a.ok(box().textContent.includes('Movie night') && box().textContent.includes('Select movie'));
      a.ok(v.root.querySelector('.ev-day:not(.is-today)').textContent.includes('TBD'), 'no plan shows TBD');
      box().click();
      let dlg = document.querySelector('dialog.sheet[open]');
      dlg.querySelectorAll('input[type="text"]')[1].value = 'Up';
      find(dlg, 'button', 'Save').click();
      a.equal(store.settings().evenings.dates[today].detail, 'Up');
      a.equal(store.settings().evenings.weekly[Object.keys(settings.evenings.weekly)[0]].detail, '', 'weekly plan untouched');
      v.rerender();
      a.ok(box().textContent.includes('Up'));
      box().click();
      dlg = document.querySelector('dialog.sheet[open]');
      dlg.querySelector('input[type="text"]').value = 'Puzzle night';
      dlg.querySelector('input[type="checkbox"]').checked = true;
      find(dlg, 'button', 'Save').click();
      const ev = store.settings().evenings;
      a.equal(Object.values(ev.weekly)[0].title, 'Puzzle night', 'checkbox saves it for every week');
      a.ok(!(today in ev.dates), 'and drops this week\'s one-off');
      v.unmount();
      closeSheets();
    });
  }],
  ['photos: Google image sizing and newest-first order', (a) => {
    const g = 'https://lh3.googleusercontent.com/pw/AbC';
    a.equal(v2Photos.sized(g, 1920, 1080), `${g}=w1920-h1080`);
    a.equal(v2Photos.sized(g, 240, 180, true), `${g}=w240-h180-c`);
    a.equal(v2Photos.sized('../demo/photos/beach.svg', 1920, 1080), '../demo/photos/beach.svg', 'other addresses untouched');
    a.deepEqual(v2Photos.ordered([{ id: 'a', taken: '2026-01-01T00:00:00Z' }, { id: 'b', taken: '2026-06-01T00:00:00Z' }, { id: 'c', taken: null }]).map((p) => p.id), ['b', 'a', 'c']);
  }],
  ['v2 Photos: how-to when empty; next, previous and thumbnails step through', async (a) => {
    await withStore({ settings: SETTINGS, photos: { version: 1, generatedAt: null, ok: false, error: 'No album connected yet', items: [] } }, async (store) => {
      const v = mount(v2Photos, store);
      a.ok(v.root.textContent.includes('No photos yet'));
      a.ok(v.root.textContent.includes('No album connected yet'), 'shows why');
      v.unmount();
    });
    const items = ['a', 'b', 'c'].map((x, i) => ({ id: `p_00000000${i}${i}`, url: `https://lh3.googleusercontent.com/pw/${x}`, w: 4, h: 3, taken: `2026-0${3 - i}-01T00:00:00Z` }));
    await withStore({ settings: SETTINGS, photos: { version: 1, generatedAt: T, ok: true, error: null, items } }, async (store) => {
      const v = mount(v2Photos, store);
      const count = () => v.root.querySelector('.ph-count').textContent;
      find(v.root, '.ph-thumb', '').click();
      a.equal(count(), '1 / 3');
      a.ok(v.root.querySelector('.ph-img').src.endsWith('/pw/a=w1920-h1080'), 'newest first, sized for the screen');
      v.root.querySelector('.ph-next').click();
      a.equal(count(), '2 / 3');
      v.root.querySelector('.ph-prev').click();
      v.root.querySelector('.ph-prev').click();
      a.equal(count(), '3 / 3', 'wraps around');
      v.root.querySelectorAll('.ph-thumb')[1].click();
      a.equal(count(), '2 / 3');
      a.ok(v.root.querySelectorAll('.ph-thumb')[1].classList.contains('is-current'));
      v.unmount();
    });
  }],
  ['v2 Calendar: week by default, Agenda and Month from the same switch', async (a) => {
    const today = todayISO();
    await withStore({ settings: SETTINGS, calendar: { version: 1, generatedAt: T, sources: [], events: [ev('o1', 'outlook', `${addDays(today, 2)}T10:00:00-05:00`, `${addDays(today, 2)}T11:00:00-05:00`, { title: 'Review' })] } }, async (store) => {
      const v = mount(v2Calendar, store);
      a.equal(v.root.querySelectorAll('.v2-week .day').length, 7);
      a.ok(v.root.querySelector(`.v2-week .day[aria-label="${addDays(today, 2)}"]`).textContent.includes('Review'));
      a.deepEqual([...v.root.querySelectorAll('.v2-week .day')].map((d) => new Date(`${d.getAttribute('aria-label')}T12:00:00Z`).getUTCDay()), [1, 2, 3, 4, 5, 6, 0], 'Monday first, Sunday last');
      a.ok([...v.root.querySelectorAll('.v2-week .day')].every((d) => d.getAttribute('aria-label') >= today), 'never a past day');
      a.equal(v.root.querySelectorAll('.v2-week .day.is-today').length, 1);
      find(v.root, '[role="radio"]', 'Agenda').click();
      a.ok(v.root.querySelector('.event-row') || v.root.textContent.includes('Review'), 'agenda shows the event');
      a.equal(v.root.querySelectorAll('[role="radio"]').length, 3, 'one switch, three choices');
      a.deepEqual([...v.root.querySelectorAll('[role="radio"]')].map((b) => b.textContent.trim()), ['Month', 'Week', 'Agenda']);
      const spot = () => { const r = v.root.querySelector('.segmented').getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top)]; };
      find(v.root, '[role="radio"]', 'Week').click();
      const weekSpot = spot();
      find(v.root, '[role="radio"]', 'Month').click();
      a.deepEqual(spot(), weekSpot, 'Month keeps the switch where Week has it');
      find(v.root, '[role="radio"]', 'Agenda').click();
      a.deepEqual(spot(), weekSpot, 'Agenda keeps the switch where Week has it');
      find(v.root, '[role="radio"]', 'Week').click();
      v.unmount();
    });
  }],
  ['v2 To Do: a chore checks off and comes back tomorrow', async (a) => {
    const today = todayISO();
    await withStore({ settings: SETTINGS, todos: { version: 1, items: [] }, chores: { version: 1, items: [{ id: 'c_dish1234', title: 'Dishes', notes: '', assignee: 'both', recurrence: { type: 'daily' }, startDate: addDays(today, -5), lastCompleted: addDays(today, -1), completedFor: addDays(today, -1), lastCompletedBy: null, createdAt: T, updatedAt: T }] } }, async (store) => {
      const v = mount(v2Todo, store);
      a.ok(find(v.root, '.row', 'Dishes').textContent.includes('Every day'));
      a.ok(find(v.root, '.row', 'Dishes').textContent.includes('due today'));
      a.deepEqual([...v.root.querySelectorAll('.v2-todo-col > .section-title')].map((t) => t.firstChild.textContent), ['Today', 'This week', 'This month & beyond']);
      a.ok(find(v.root, '.v2-todo-col', 'Today').textContent.includes('Dishes'), 'due today goes in the Today column');
      find(v.root, '.row', 'Dishes').querySelector('.check').click();
      a.equal(store.items('chores')[0].lastCompleted, today);
      v.rerender();
      a.ok(find(find(v.root, '.v2-todo-col', 'Today'), '.v2-todo-sub', 'Done today'), 'done today sits at the bottom of the Today column');
      v.unmount();
      closeSheets();
    });
  }],
  ['v2 Projects: tick a step, set finish-by with a button', async (a) => {
    await withStore({ settings: SETTINGS, projects: { version: 1, items: [{ id: 'pj_rack1234', title: 'Wine rack', status: 'idea', owner: 'both', dueKind: null, dueBy: null, steps: [{ id: 's1', title: 'Plan', done: false }, { id: 's2', title: 'Build', done: false }], createdAt: T, updatedAt: T }] } }, async (store) => {
      const v = mount(v2Projects, store);
      find(v.root, '.v2-item', 'Plan').click();
      a.equal(store.items('projects')[0].steps[0].done, true);
      a.equal(store.items('projects')[0].status, 'doing');
      v.rerender();
      v.root.querySelector('.pj-head').click();
      const dlg = document.querySelector('dialog.sheet[open]');
      find(dlg, '[role="radio"]', 'Next month').click();
      find(dlg, '[role="radio"]', 'Sam').click();
      find(dlg, 'button', 'Save').click();
      const p = store.items('projects')[0];
      a.equal(p.dueKind, 'month');
      a.equal(p.owner, 'sam');
      a.ok(p.dueBy > todayISO());
      v.unmount();
      closeSheets();
    });
  }],
  ['v2 Subscriptions: missing date placeholder; whose and renew/cancel are taps; Home reminder', async (a) => {
    await withStore({ settings: SETTINGS, subscriptions: { version: 1, items: [
      { id: 'sb_flix1234', name: 'Flix', kind: 'streaming', who: 'other', decision: 'renew', renews: null, price: 17.99, period: 'month', priceEstimate: true, createdAt: T, updatedAt: T },
      { id: 'sb_park1234', name: 'Park', kind: 'pass', who: 'both', decision: 'renew', renews: addDays(todayISO(), 3), price: 600, period: 'year', priceEstimate: true, createdAt: T, updatedAt: T },
    ] } }, async (store) => {
      const v = mount(v2Subs, store);
      const row = (name) => find(v.root, '.sb-row', name);
      a.ok(row('Flix').textContent.includes('!Enter Renewal Date!'));
      a.ok(find(row('Flix'), '[role="radio"]', 'Other'), 'streaming offers Other');
      a.ok(find(row('Park'), '[role="radio"]', 'Both'), 'passes offer Both');
      find(row('Flix'), '[role="radio"]', 'Cancel').click();
      a.equal(store.items('subscriptions').find((i) => i.name === 'Flix').decision, 'cancel');
      find(row('Flix'), '[role="radio"]', 'Alex').click();
      a.equal(store.items('subscriptions').find((i) => i.name === 'Flix').who, 'alex');
      v.unmount();
      const home = mount(v2Home, store);
      a.ok(find(home.root, '.v2-item', 'Park renews in 3 days'), 'renewal reminder on Home');
      home.unmount();
    });
  }],
];
