// views/chores.js — recurring tasks. Each person has their own color (plus a name label).
// Tapping Done records today's completion, and the next due date follows from the recurrence
// rule (schema.js → nextDue). Overdue chores get a soft warm tint, not an alarm.

import { h, icon, toast, sheet, segmented, stepper } from '../ui.js';
import {
  todayISO, choreStatus, completeChore, reopenChore, describeRecurrence, friendlyDate, dueDay, weekday, WEEKDAYS, titleCase, plural, ordinal,
} from '../schema.js';
import { assignees, person, people } from '../people.js';

export const title = 'Chores';
export const files = ['chores'];

const ui = { filter: 'all' };

export function render(root, { store, rerender }) {
  const settings = store.settings();
  const today = todayISO();
  const matches = (c) => ui.filter === 'all' || c.assignee === ui.filter || (ui.filter !== 'both' && c.assignee === 'both');
  const chores = store.items('chores').filter(matches)
    .map((c) => ({ c, s: choreStatus(c, today), doneToday: c.lastCompleted === today }))
    .sort((a, b) => a.s.due.localeCompare(b.s.due) || a.c.title.localeCompare(b.c.title));

  const needs = chores.filter((x) => !x.doneToday && x.s.state !== 'upcoming');
  const done = chores.filter((x) => x.doneToday);
  const soon = chores.filter((x) => !x.doneToday && x.s.state === 'upcoming' && x.s.days <= 7);
  const later = chores.filter((x) => !x.doneToday && x.s.state === 'upcoming' && x.s.days > 7);

  root.classList.add('stack');
  root.append(h('div', { class: 'toolbar' },
    segmented({
      label: 'Show chores for',
      value: ui.filter,
      options: [{ value: 'all', label: 'Everyone' }, ...assignees(settings).map((p) => ({ value: p.id, label: p.id === 'both' ? 'Shared' : p.name, color: p.color }))],
      onChange: (v) => { ui.filter = v; rerender(); },
    }),
    h('button', { class: 'btn', type: 'button', onclick: () => editChore(store, settings, null) }, icon('plus'), 'New chore')));

  const section = (label, list, note) => {
    if (!list.length) return;
    root.append(h('h2', { class: 'section-title' }, label, note ? h('span', { style: 'text-transform:none;letter-spacing:0;font-weight:500' }, note) : null));
    root.append(h('ul', { class: 'rows' }, list.map((x) => choreRow(store, settings, x, today))));
  };
  if (!chores.length) root.append(h('p', { class: 'empty card' }, 'No chores yet. Tap “New chore” to add one.'));
  else if (!needs.length) root.append(h('p', { class: 'card', style: 'font-weight:600' }, '✨ All caught up for today.'));
  section('To do today', needs);
  section('Done today', done);
  section('Coming up this week', soon);
  section('Later', later);
}

function statusText({ state, due, days }, today) {
  if (state === 'overdue') return days === 1 ? 'Was due yesterday' : `Was due ${plural(days, 'day')} ago`;
  if (state === 'today') return 'Due today';
  return `Next: ${friendlyDate(due, today)}`;
}

export function choreRow(store, settings, { c, s, doneToday }, today) {
  const who = person(settings, c.assignee);
  const by = c.lastCompletedBy ? person(settings, c.lastCompletedBy).name : null;
  return h('li', { class: `row ${s.state === 'overdue' && !doneToday ? 'is-overdue' : ''} ${doneToday ? 'is-done' : ''}`, style: `--who:${who.color}` },
    h('button', { class: 'row-main', type: 'button', onclick: () => editChore(store, settings, c), 'aria-label': `Edit “${c.title}”` },
      h('span', { class: 'row-title' }, c.title),
      h('span', { class: 'row-meta' },
        h('span', { class: 'who' }, h('span', { class: 'dot', 'aria-hidden': 'true' }), who.name),
        h('span', {}, describeRecurrence(c.recurrence)),
        doneToday
          ? h('span', {}, `Done today${by ? ` by ${by}` : ''} · next ${friendlyDate(choreStatus(c, today).due, today)}`)
          : h('span', { style: s.state === 'overdue' ? 'color:var(--text);font-weight:600' : '' }, statusText(s, today)))),
    doneToday
      ? h('button', {
        class: 'btn btn-quiet chore-done-btn', type: 'button', 'aria-pressed': 'true',
        'aria-label': `“${c.title}” is done. Tap to mark it not done.`,
        onclick: () => {
          store.put('chores', reopenChore(c, today), { verb: 'reopened', name: c.title.toLowerCase() });
          toast(`“${c.title}” is back on today’s list`);
        },
      }, icon('check'), 'Done')
      : h('button', {
        // Upcoming chores can be done early, but their button stays quiet so today's stand out.
        class: `btn chore-done-btn ${s.state === 'upcoming' ? 'btn-quiet' : ''}`, type: 'button',
        style: s.state === 'upcoming' ? `border:2px solid ${who.color}` : `background:${who.color}`,
        'aria-label': s.state === 'upcoming' ? `Done early: ${c.title}` : `Done: ${c.title}`,
        onclick: () => markDone(store, settings, c, today),
      }, icon('check'), 'Done'));
}

export function markDone(store, settings, c, today = todayISO()) {
  const doer = people(settings).some((p) => p.id === c.assignee) ? c.assignee : null;
  const next = { ...completeChore(c, today), lastCompletedBy: doer };
  store.put('chores', next, { verb: 'did', name: c.title.toLowerCase() });
  toast(`Done: ${c.title}. Due again ${dueDay(choreStatus(next, today).due, today)}.`, {
    undo: () => store.put('chores', c, { verb: 'undid', name: c.title.toLowerCase() }),
  });
}

// ── Add / edit sheet ────────────────────────────────────────────────────────

export function editChore(store, settings, existing) {
  const today = todayISO();
  const draft = existing ? structuredClone(existing) : {
    title: '', notes: '', assignee: 'both', recurrence: { type: 'weekly', days: [WEEKDAYS[weekday(today)]] },
    startDate: today, lastCompleted: null, completedFor: null, lastCompletedBy: null,
  };
  // Keep settings for every recurrence type, so switching back and forth doesn't lose them.
  const rules = {
    daily: { type: 'daily' },
    weekly: { type: 'weekly', days: draft.recurrence.days || [WEEKDAYS[weekday(today)]] },
    interval: { type: 'interval', every: draft.recurrence.every || 3 },
    monthly: { type: 'monthly', day: draft.recurrence.day || Number(today.slice(8)), every: draft.recurrence.every || 1 },
  };
  let type = draft.recurrence.type;
  const options = h('div', {});
  const showOptions = () => {
    if (type === 'weekly') {
      const picker = h('div', { class: 'weekday-picker', role: 'group', 'aria-label': 'Days of the week' });
      for (const d of ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']) {
        picker.append(h('button', {
          type: 'button', 'aria-pressed': String(rules.weekly.days.includes(d)),
          onclick: (e) => {
            const on = rules.weekly.days.includes(d);
            if (on && rules.weekly.days.length === 1) return; // keep at least one day
            rules.weekly.days = on ? rules.weekly.days.filter((x) => x !== d) : [...rules.weekly.days, d];
            e.currentTarget.setAttribute('aria-pressed', String(!on));
          },
        }, titleCase(d)));
      }
      options.replaceChildren(h('div', { class: 'field' }, h('span', {}, 'On'), picker));
    } else if (type === 'interval') {
      options.replaceChildren(h('div', { class: 'field' }, h('span', {}, 'Every'),
        stepper({ value: rules.interval.every, min: 2, max: 90, label: 'days', format: (v) => `${v} days`, onChange: (v) => { rules.interval.every = v; } }),
        h('small', {}, 'Counted from the day it was last done.')));
    } else if (type === 'monthly') {
      options.replaceChildren(h('div', { class: 'field' }, h('span', {}, 'On day'),
        stepper({ value: rules.monthly.day, min: 1, max: 31, label: 'day of month', format: (v) => ordinal(v), onChange: (v) => { rules.monthly.day = v; } }),
        stepper({ value: rules.monthly.every, min: 1, max: 12, label: 'months between', format: (v) => (v === 1 ? 'every month' : `every ${v} months`), onChange: (v) => { rules.monthly.every = v; } }),
        h('small', {}, '29–31 use the last day in shorter months.')));
    } else {
      options.replaceChildren();
    }
  };
  showOptions();

  const titleInput = h('input', { class: 'input', value: draft.title, placeholder: 'e.g. Take out trash', enterkeyhint: 'done', oninput: (e) => { draft.title = e.target.value; } });
  const startInput = h('input', { class: 'input', type: 'date', value: draft.startDate, style: 'max-width:240px', onchange: (e) => { draft.startDate = e.target.value || today; } });

  return sheet((close) => [
    h('h2', {}, existing ? 'Edit chore' : 'New chore'),
    h('label', { class: 'field' }, h('span', {}, 'Chore'), titleInput),
    h('div', { class: 'field' }, h('span', {}, 'Who'), segmented({
      label: 'Who', value: draft.assignee,
      options: assignees(settings).map((p) => ({ value: p.id, label: p.name, color: p.color })),
      onChange: (v) => { draft.assignee = v; },
    })),
    h('div', { class: 'field' }, h('span', {}, 'How often'), segmented({
      label: 'How often', value: type,
      options: [{ value: 'daily', label: 'Daily' }, { value: 'weekly', label: 'Weekly' }, { value: 'interval', label: 'Every few days' }, { value: 'monthly', label: 'Monthly' }],
      onChange: (v) => { type = v; showOptions(); },
    })),
    options,
    existing ? null : h('label', { class: 'field' }, h('span', {}, 'Starting'), startInput, h('small', {}, 'The first day it’s due.')),
    h('label', { class: 'field' }, h('span', {}, 'Notes'), h('input', { class: 'input', value: draft.notes || '', oninput: (e) => { draft.notes = e.target.value; } })),
    h('div', { class: 'sheet-actions' },
      existing ? h('button', {
        class: 'btn btn-quiet', type: 'button', style: 'margin-right:auto',
        onclick: () => {
          close();
          store.remove('chores', existing.id, { verb: 'deleted', name: existing.title.toLowerCase() });
          toast(`Deleted “${existing.title}”`, { undo: () => store.put('chores', existing, { verb: 'restored', name: existing.title.toLowerCase() }) });
        },
      }, icon('trash'), 'Delete') : null,
      h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => close() }, 'Cancel'),
      h('button', {
        class: 'btn', type: 'button',
        onclick: () => {
          const name = draft.title.trim();
          if (!name) { titleInput.focus(); return; }
          close();
          const recurrence = structuredClone(rules[type]);
          if (recurrence.type === 'monthly' && !(recurrence.every > 1)) delete recurrence.every; // plain monthly stays { type, day }
          if (type === 'weekly') recurrence.days = WEEKDAYS.filter((d) => recurrence.days.includes(d));
          store.put('chores', { ...draft, title: name, recurrence }, { verb: existing ? 'updated' : 'added', name: name.toLowerCase() });
          if (!existing) toast(`Added “${name}”, ${describeRecurrence(recurrence).toLowerCase()}`);
        },
      }, existing ? 'Save' : 'Add chore')),
  ], { label: existing ? 'Edit chore' : 'New chore' });
}
