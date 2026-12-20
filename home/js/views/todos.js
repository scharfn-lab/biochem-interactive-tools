// views/todos.js — one-off tasks: quick add with suggestions, filter by person, tap or swipe
// right to complete, and a "Done today" list that empties itself at midnight.

import { h, icon, toast, sheet, segmented, suggestInput, swipeToComplete } from '../ui.js';
import { todayISO, friendlyDate, addDays, weekday, nowISO } from '../schema.js';
import { assignees, person } from '../people.js';

export const title = 'To-Do';
export const files = ['todos'];

// Remembered while the dashboard is open, so a re-render (e.g. a phone edit) keeps your place.
const ui = { filter: 'all', assignee: 'both', due: null, high: false };

export function render(root, { store, rerender }) {
  const settings = store.settings();
  const today = todayISO();
  const all = store.items('todos');
  const matches = (t) => ui.filter === 'all' || t.assignee === ui.filter || (ui.filter !== 'both' && t.assignee === 'both');
  const open = all.filter((t) => !t.done && matches(t)).sort(byUrgency);
  const doneToday = all.filter((t) => t.done && t.doneAt && todayISO(new Date(t.doneAt)) === today && matches(t));

  root.classList.add('stack');
  root.append(quickAdd(store, settings, all, today));

  root.append(h('div', { class: 'toolbar' },
    segmented({
      label: 'Show to-dos for',
      value: ui.filter,
      options: [{ value: 'all', label: 'Everyone' }, ...assignees(settings).map((p) => ({ value: p.id, label: p.id === 'both' ? 'Shared' : p.name, color: p.color }))],
      onChange: (v) => { ui.filter = v; rerender(); },
    }),
    h('span', { class: 'muted' }, ui.filter === 'all' || ui.filter === 'both' ? '' : 'includes shared to-dos')));

  const list = h('ul', { class: 'rows' });
  for (const t of open) list.append(todoRow(store, settings, t, today));
  root.append(open.length ? list : h('p', { class: 'empty card' }, 'Nothing to do. Nice!'));

  if (doneToday.length) {
    root.append(h('h2', { class: 'section-title' }, `Done today (${doneToday.length})`, h('span', { class: 'muted', style: 'text-transform:none;letter-spacing:0;font-weight:500' }, 'clears at midnight')));
    const done = h('ul', { class: 'rows' });
    for (const t of doneToday) done.append(todoRow(store, settings, t, today));
    root.append(done);
  }
}

function byUrgency(a, b) {
  const due = (t) => t.due || '9999-12-31';
  const pri = { high: 0, normal: 1, low: 2 };
  return due(a).localeCompare(due(b)) || (pri[a.priority] ?? 1) - (pri[b.priority] ?? 1) || a.createdAt.localeCompare(b.createdAt);
}

// ── Quick add ───────────────────────────────────────────────────────────────

export function quickAdd(store, settings, all, today) {
  const openTitles = new Set(all.filter((t) => !t.done).map((t) => t.title.toLowerCase()));
  // Suggestions: titles you've used before (most recent first) that aren't open right now.
  const history = [...new Map(all.slice().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).map((t) => [t.title.toLowerCase(), t.title])).values()]
    .filter((t) => !openTitles.has(t.toLowerCase()));

  const box = suggestInput({
    placeholder: 'Add a to-do…',
    label: 'New to-do',
    suggestions: () => history,
    showWhenEmpty: true,
    max: 6,
    onSubmit: (text) => {
      store.put('todos', {
        title: text, notes: '', assignee: ui.assignee, due: ui.due, priority: ui.high ? 'high' : 'normal', done: false, doneAt: null,
      }, { verb: 'added', name: text.toLowerCase() });
      toast(`Added “${text}”`);
    },
  });

  return h('section', { class: 'card stack', 'aria-label': 'Add a to-do' },
    box,
    h('div', { class: 'btn-row' },
      h('span', { class: 'muted', style: 'font-weight:600' }, 'For'),
      segmented({
        label: 'For',
        value: ui.assignee,
        options: assignees(settings).map((p) => ({ value: p.id, label: p.name, color: p.color })),
        onChange: (v) => { ui.assignee = v; },
      }),
      h('span', { class: 'muted', style: 'font-weight:600;margin-left:8px' }, 'Due'),
      segmented({
        label: 'Due',
        value: ui.due,
        options: dueChoices(today),
        onChange: (v) => { ui.due = v; },
      }),
      h('button', {
        class: 'chip', type: 'button', 'aria-pressed': String(ui.high),
        onclick: (e) => { ui.high = !ui.high; e.currentTarget.setAttribute('aria-pressed', String(ui.high)); },
      }, '❗ High priority')));
}

function dueChoices(today) {
  const saturday = addDays(today, (6 - weekday(today) + 7) % 7 || 7);
  return [
    { value: null, label: 'No date' },
    { value: today, label: 'Today' },
    { value: addDays(today, 1), label: 'Tomorrow' },
    { value: saturday, label: 'Weekend' },
    { value: addDays(today, 7), label: 'Next week' },
  ];
}

// ── Rows ────────────────────────────────────────────────────────────────────

function todoRow(store, settings, t, today) {
  const who = person(settings, t.assignee);
  const overdue = !t.done && t.due && t.due < today;
  const toggle = () => (t.done ? reopen(store, t) : complete(store, t));
  const li = h('li', { class: `row todo-row ${t.done ? 'is-done' : ''} ${overdue ? 'is-overdue' : ''}`, style: `--who:${who.color}` },
    h('button', {
      class: 'check', type: 'button', 'aria-pressed': String(t.done),
      'aria-label': t.done ? `Mark “${t.title}” not done` : `Complete “${t.title}”`,
      onclick: toggle,
    }, icon('check')),
    h('button', { class: 'row-main', type: 'button', onclick: () => editTodo(store, settings, t), 'aria-label': `Edit “${t.title}”` },
      h('span', { class: 'row-title' }, t.title),
      h('span', { class: 'row-meta' },
        h('span', { class: 'who' }, h('span', { class: 'dot', 'aria-hidden': 'true' }), who.name),
        t.due ? h('span', { class: overdue ? 'flag' : '' }, overdue ? `Was due ${friendlyDate(t.due, today)}` : `Due ${friendlyDate(t.due, today)}`) : null,
        t.priority === 'high' ? h('span', { class: 'flag' }, '❗ High') : null,
        t.notes ? h('span', {}, '📝 ', t.notes.length > 40 ? `${t.notes.slice(0, 40)}…` : t.notes) : null)));
  if (!t.done) swipeToComplete(li, () => complete(store, t));
  return li;
}

export function complete(store, t) {
  store.put('todos', { ...t, done: true, doneAt: nowISO() }, { verb: 'completed', name: t.title.toLowerCase() });
  toast(`Done: ${t.title}`, { undo: () => store.put('todos', { ...t, done: false, doneAt: null }, { verb: 'reopened', name: t.title.toLowerCase() }) });
}

function reopen(store, t) {
  store.put('todos', { ...t, done: false, doneAt: null }, { verb: 'reopened', name: t.title.toLowerCase() });
}

// ── Edit sheet ──────────────────────────────────────────────────────────────

export function editTodo(store, settings, t) {
  const today = todayISO();
  const draft = { ...t };
  const date = h('input', { class: 'input', type: 'date', value: draft.due || '', 'aria-label': 'Pick a due date', style: 'max-width: 240px', onchange: (e) => { draft.due = e.target.value || null; } });
  return sheet((close) => [
    h('h2', {}, 'Edit to-do'),
    h('label', { class: 'field' }, h('span', {}, 'What'), h('input', { class: 'input', value: draft.title, enterkeyhint: 'done', oninput: (e) => { draft.title = e.target.value; } })),
    h('label', { class: 'field' }, h('span', {}, 'Notes'), h('textarea', { class: 'input', rows: 3, oninput: (e) => { draft.notes = e.target.value; } }, draft.notes || '')),
    h('div', { class: 'field' }, h('span', {}, 'For'), segmented({
      label: 'For', value: draft.assignee,
      options: assignees(settings).map((p) => ({ value: p.id, label: p.name, color: p.color })),
      onChange: (v) => { draft.assignee = v; },
    })),
    h('div', { class: 'field' }, h('span', {}, 'Due'),
      segmented({ label: 'Due', value: dueChoices(today).some((c) => c.value === draft.due) ? draft.due : undefined, options: dueChoices(today), onChange: (v) => { draft.due = v; date.value = v || ''; } }),
      date),
    h('div', { class: 'field' }, h('span', {}, 'Priority'), segmented({
      label: 'Priority', value: draft.priority || 'normal',
      options: [{ value: 'low', label: 'Low' }, { value: 'normal', label: 'Normal' }, { value: 'high', label: '❗ High' }],
      onChange: (v) => { draft.priority = v; },
    })),
    h('div', { class: 'sheet-actions' },
      h('button', {
        class: 'btn btn-quiet', type: 'button', style: 'margin-right:auto',
        onclick: () => {
          close();
          store.remove('todos', t.id, { verb: 'deleted', name: t.title.toLowerCase() });
          toast(`Deleted “${t.title}”`, { undo: () => store.put('todos', t, { verb: 'restored', name: t.title.toLowerCase() }) });
        },
      }, icon('trash'), 'Delete'),
      h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => close() }, 'Cancel'),
      h('button', {
        class: 'btn', type: 'button',
        onclick: () => {
          if (!draft.title.trim()) return;
          close();
          store.put('todos', { ...draft, title: draft.title.trim() }, { verb: 'updated', name: draft.title.trim().toLowerCase() });
        },
      }, 'Save')),
  ], { label: 'Edit to-do' });
}
