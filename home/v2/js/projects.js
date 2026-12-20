// projects.js — pure helpers for projects.json. No DOM.
//
// A project: { id, title, status, owner, dueKind, dueBy, steps: [{ id, title, done }] }
//   status   'idea' | 'planning' | 'doing' | 'done'
//   owner    a person id or 'both'
//   dueKind  'week' | 'month' | null, dueBy the last day of that week (Sunday) or month
// Finish-by dates are picked from buttons ("Next week", "In 2 months"), never typed.

import { addDays, weekday, daysInMonth, ymd } from '../../js/schema.js';

export const MAX_STEPS = 5;
export const STATUSES = [
  { value: 'idea', label: 'Idea' },
  { value: 'planning', label: 'Planning' },
  { value: 'doing', label: 'In progress' },
  { value: 'done', label: 'Done' },
];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** The Sunday that ends the (Monday-first) week containing iso. */
export function weekEnd(iso) {
  return addDays(iso, (7 - weekday(iso)) % 7);
}

/** The last day of the month `n` months after iso's month. */
export function monthEnd(iso, n = 0) {
  const idx = Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7)) - 1 + n;
  const y = Math.floor(idx / 12); const m = (idx % 12) + 1;
  return ymd(y, m, daysInMonth(y, m));
}

/** The finish-by buttons, relative to today. */
export function finishOptions(today) {
  return [
    { key: 'none', label: 'No date', dueKind: null, dueBy: null },
    { key: 'w0', label: 'This week', dueKind: 'week', dueBy: weekEnd(today) },
    { key: 'w1', label: 'Next week', dueKind: 'week', dueBy: addDays(weekEnd(today), 7) },
    { key: 'w2', label: 'In 2 weeks', dueKind: 'week', dueBy: addDays(weekEnd(today), 14) },
    { key: 'm0', label: 'This month', dueKind: 'month', dueBy: monthEnd(today, 0) },
    { key: 'm1', label: 'Next month', dueKind: 'month', dueBy: monthEnd(today, 1) },
    { key: 'm2', label: 'In 2 months', dueKind: 'month', dueBy: monthEnd(today, 2) },
    { key: 'm3', label: 'In 3 months', dueKind: 'month', dueBy: monthEnd(today, 3) },
    { key: 'm6', label: 'In 6 months', dueKind: 'month', dueBy: monthEnd(today, 6) },
  ];
}

/** "By Sun, Jan 3" / "By end of February" / "Was due by …" / "" (no date). */
export function dueText(p, today) {
  if (!p.dueBy) return '';
  const [y, m, d] = p.dueBy.split('-').map(Number);
  const when = p.dueKind === 'month'
    ? `end of ${MONTHS[m - 1]}${y !== Number(today.slice(0, 4)) ? ` ${y}` : ''}`
    : `${SHORT[m - 1]} ${d}`;
  return p.status !== 'done' && p.dueBy < today ? `Was due by ${when}` : `By ${when}`;
}

export function progress(p) {
  const steps = p.steps || [];
  return { done: steps.filter((s) => s.done).length, total: steps.length };
}

/** Active projects first (late, then soonest due, then no date), done ones last. */
export function sortProjects(list) {
  const rank = { doing: 0, planning: 1, idea: 2, done: 3 };
  return list.slice().sort((a, b) => ((a.status === 'done') - (b.status === 'done'))
    || (a.dueBy || '9999').localeCompare(b.dueBy || '9999')
    || (rank[a.status] ?? 2) - (rank[b.status] ?? 2)
    || a.title.localeCompare(b.title));
}

/** Toggles one step. Ticking the first step moves an idea along to "In progress". */
export function toggleStep(p, stepId) {
  const steps = p.steps.map((s) => (s.id === stepId ? { ...s, done: !s.done } : s));
  let status = p.status;
  if (steps.some((s) => s.done) && (status === 'idea' || status === 'planning')) status = 'doing';
  return { ...p, steps, status };
}
