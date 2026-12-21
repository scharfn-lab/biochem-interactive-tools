// views/todo.js (draft v2) — to-dos and chores in three columns: Today, This week, This month & beyond. Chores carry a ↻ and their
// schedule ("Every Tue"); checking one off brings it back on its next date. Tapping the
// title opens the main dashboard's editor for that to-do or chore.

import { h, icon, toast, segmented } from '../../../js/ui.js';
import { todayISO, choreStatus, describeRecurrence, dueDay, reopenChore, addDays } from '../../../js/schema.js';
import { assignees, person } from '../../../js/people.js';
import { complete, quickAdd, editTodo } from '../../../js/views/todos.js';
import { markDone, editChore } from '../../../js/views/chores.js';

export const title = 'To Do';
export const files = ['todos', 'chores'];
const ui = { filter: 'all', scroll: {} };

/** Pure: sorts to-dos and chores into the page's sections. Exported for tests. */
export function sections(todos, chores, today, filter = 'all') {
  const mine = (x) => filter === 'all' || x.assignee === filter || (filter !== 'both' && x.assignee === 'both');
  const rows = [
    ...todos.filter(mine).map((t) => ({ kind: 'todo', item: t, due: t.done ? null : t.due, done: t.done && t.doneAt && todayISO(new Date(t.doneAt)) === today, gone: t.done })),
    ...chores.filter(mine).map((c) => {
      const s = choreStatus(c, today);
      const doneToday = c.lastCompleted === today;
      return { kind: 'chore', item: c, status: s, due: doneToday ? null : s.due, done: doneToday, gone: false };
    }),
  ];
  const by = (a, b) => (a.due || '9999').localeCompare(b.due || '9999') || a.item.title.localeCompare(b.item.title);
  const week = (iso) => iso <= addDays(today, 7);
  return {
    today: rows.filter((r) => !r.done && !r.gone && r.due && r.due <= today).sort(by),
    soon: rows.filter((r) => !r.done && !r.gone && r.due && r.due > today && week(r.due)).sort(by),
    anytime: rows.filter((r) => !r.done && !r.gone && !r.due).sort(by),
    later: rows.filter((r) => !r.done && !r.gone && r.due && !week(r.due)).sort(by),
    done: rows.filter((r) => r.done).sort(by),
  };
}

export function render(root, { store, rerender }) {
  const settings = store.settings();
  const today = todayISO();
  const s = sections(store.items('todos'), store.items('chores'), today, ui.filter);

  root.classList.add('stack', 'v2-todo');
  root.append(h('div', { class: 'v2-todo-top' },
    quickAdd(store, settings, store.items('todos'), today),
    h('div', { class: 'stack' },
      h('button', { class: 'btn', type: 'button', onclick: () => editChore(store, settings, null) }, icon('repeat'), 'New repeating chore'),
      segmented({
        label: 'Show', value: ui.filter,
        options: [{ value: 'all', label: 'Everyone' }, ...assignees(settings).map((p) => ({ value: p.id, label: p.id === 'both' ? 'Shared' : p.name, color: p.color }))],
        onChange: (v) => { ui.filter = v; rerender(); },
      }))));

  // Three columns: due today (or overdue), due within the next week, and further out.
  // To-dos with no date and today's finished items sit at the bottom of the Today column.
  const list = (rows) => h('ul', { class: 'rows' }, rows.map((r) => row(store, settings, r, today)));
  const sub = (label, rows, note) => (rows.length
    ? [h('h3', { class: 'v2-todo-sub' }, label, h('span', {}, note || String(rows.length))), list(rows)] : []);
  const column = (key, label, count, body, emptyText) => {
    const scroller = h('div', { class: 'v2-todo-scroll' }, body.length ? body : h('p', { class: 'c-empty' }, emptyText));
    keepScroll(scroller, key);
    return h('section', { class: 'v2-todo-col', 'aria-label': label },
      h('h2', { class: 'section-title' }, label, h('span', {}, String(count))), scroller);
  };
  root.append(h('div', { class: 'v2-todo-cols' },
    column('day', 'Today', s.today.length + s.anytime.length,
      [...(s.today.length ? [list(s.today)] : []), ...sub('Anytime', s.anytime), ...sub('Done today', s.done, 'clears at midnight')],
      'Nothing due today. Nice!'),
    column('week', 'This week', s.soon.length, s.soon.length ? [list(s.soon)] : [], 'Nothing in the next 7 days.'),
    column('month', 'This month & beyond', s.later.length, s.later.length ? [list(s.later)] : [], 'Nothing further out.')));
}

// The view is rebuilt after every tap, so put each column back where it was scrolled.
function keepScroll(el, key) {
  el.addEventListener('scroll', () => { ui.scroll[key] = el.scrollTop; }, { passive: true });
  setTimeout(() => { if (el.isConnected && ui.scroll[key]) el.scrollTop = ui.scroll[key]; }, 0);
}

function row(store, settings, r, today) {
  const x = r.item;
  const who = person(settings, x.assignee);
  const late = !r.done && r.due && r.due < today;
  const when = r.kind === 'chore'
    ? h('span', { class: 'v2-repeat' }, icon('repeat'), describeRecurrence(x.recurrence), r.done ? '' : ` · ${late ? 'was due' : 'due'} ${dueDay(r.due, today)}`)
    : x.due && !r.done ? h('span', { class: late ? 'flag' : '' }, `${late ? 'Was due' : 'Due'} ${dueDay(x.due, today)}`) : null;
  const check = () => {
    if (r.kind === 'chore') {
      if (r.done) { store.put('chores', reopenChore(x, today), { verb: 'reopened', name: x.title.toLowerCase() }); toast(`“${x.title}” is back on today’s list`); } else markDone(store, settings, x, today);
    } else if (r.done) {
      store.put('todos', { ...x, done: false, doneAt: null }, { verb: 'reopened', name: x.title.toLowerCase() });
    } else complete(store, x);
  };
  return h('li', { class: `row todo-row ${r.done ? 'is-done' : ''} ${late ? 'is-overdue' : ''}`, style: `--who:${who.color}` },
    h('button', {
      class: 'check', type: 'button', 'aria-pressed': String(r.done),
      'aria-label': r.done ? `Mark “${x.title}” not done` : `Done: ${x.title}`, onclick: check,
    }, icon('check')),
    h('button', {
      class: 'row-main', type: 'button', 'aria-label': `Edit “${x.title}”`,
      onclick: () => (r.kind === 'chore' ? editChore(store, settings, x) : editTodo(store, settings, x)),
    },
    h('span', { class: 'row-title' }, x.priority === 'high' ? '❗ ' : '', x.title),
    h('span', { class: 'row-meta' }, h('span', { class: 'who' }, h('span', { class: 'dot', 'aria-hidden': 'true' }), who.name), when)));
}
