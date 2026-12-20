// views/projects.js (draft v2) — household projects as cards. Everything is a tap: steps tick
// off on the card, and the Edit window sets status, owner and a finish-by week or month with
// buttons. Steps themselves are added from a phone (ask Claude), so no typing on the screen.

import { h, icon, toast, sheet, segmented } from '../../../js/ui.js';
import { todayISO } from '../../../js/schema.js';
import { assignees, person } from '../../../js/people.js';
import { STATUSES, finishOptions, dueText, progress, sortProjects, toggleStep } from '../projects.js';

export const title = 'Projects';
export const files = ['projects'];
const ui = { show: 'active' };

export function render(root, { store, rerender }) {
  const settings = store.settings();
  const today = todayISO();
  const all = sortProjects(store.items('projects'));
  const shown = all.filter((p) => (ui.show === 'all' ? true : ui.show === 'done' ? p.status === 'done' : p.status !== 'done'));

  root.classList.add('v2-projects');
  root.append(h('div', { class: 'toolbar' },
    segmented({
      label: 'Show projects', value: ui.show,
      options: [
        { value: 'active', label: `Active (${all.filter((p) => p.status !== 'done').length})` },
        { value: 'done', label: `Done (${all.filter((p) => p.status === 'done').length})` },
        { value: 'all', label: 'All' },
      ],
      onChange: (v) => { ui.show = v; rerender(); },
    }),
    h('span', { class: 'muted' }, 'New projects and steps: ask Claude on your phone.')));

  if (!shown.length) {
    root.append(h('p', { class: 'empty card' }, ui.show === 'done' ? 'Nothing finished yet.' : 'No projects. Ask Claude on your phone to add one.'));
    return;
  }
  root.append(h('div', { class: 'pj-grid' }, shown.map((p) => card(store, settings, p, today))));
}

function card(store, settings, p, today) {
  const who = person(settings, p.owner);
  const { done, total } = progress(p);
  const due = dueText(p, today);
  const late = due.startsWith('Was');
  const status = STATUSES.find((s) => s.value === p.status)?.label || p.status;
  return h('section', { class: `pj-card pj-${p.status}`, style: `--who:${who.color}`, 'aria-label': p.title },
    h('button', { class: 'pj-head', type: 'button', 'aria-label': `Edit ${p.title}`, onclick: () => editProject(store, settings, p) },
      h('span', { class: 'pj-title serif' }, p.title),
      h('span', { class: 'pj-meta' },
        h('span', { class: 'pj-status' }, status),
        h('span', { class: 'who' }, h('span', { class: 'dot', 'aria-hidden': 'true' }), who.name),
        due ? h('span', { class: late ? 'flag' : '' }, due) : null),
      h('span', { class: 'pj-edit', 'aria-hidden': 'true' }, icon('edit'))),
    total ? h('div', { class: 'pj-bar', role: 'img', 'aria-label': `${done} of ${total} steps done` }, h('i', { style: `width:${(done / total) * 100}%` })) : null,
    h('ul', { class: 'pj-steps' }, (p.steps || []).map((s) => h('li', {}, h('button', {
      class: `v2-item${s.done ? ' done' : ''}`, type: 'button', 'aria-pressed': String(s.done),
      onclick: () => {
        const next = toggleStep(p, s.id);
        store.put('projects', next, { verb: s.done ? 'unticked' : 'ticked', name: `${s.title.toLowerCase()} (${p.title.toLowerCase()})` });
        if (next.steps.every((x) => x.done) && next.status !== 'done') {
          toast(`Every step of ${p.title} is done. Tap the title to mark it Done.`);
        }
      },
    }, h('span', { class: 'ring', 'aria-hidden': 'true' }, icon('check')), h('span', { class: 'v2-item-t' }, s.title))))));
}

export function editProject(store, settings, p) {
  const today = todayISO();
  const draft = { ...p };
  const opts = finishOptions(today);
  const picked = opts.find((o) => o.dueBy === draft.dueBy && o.dueKind === draft.dueKind);
  return sheet((close) => [
    h('h2', {}, p.title),
    h('div', { class: 'field' }, h('span', {}, 'Status'), segmented({
      label: 'Status', value: draft.status, options: STATUSES, onChange: (v) => { draft.status = v; },
    })),
    h('div', { class: 'field' }, h('span', {}, 'Whose'), segmented({
      label: 'Whose', value: draft.owner,
      options: assignees(settings).map((x) => ({ value: x.id, label: x.name, color: x.color })),
      onChange: (v) => { draft.owner = v; },
    })),
    h('div', { class: 'field' }, h('span', {}, 'Finish by'), segmented({
      label: 'Finish by', value: picked ? picked.key : (draft.dueBy ? 'keep' : 'none'),
      options: [...opts.map((o) => ({ value: o.key, label: o.label })), ...(draft.dueBy && !picked ? [{ value: 'keep', label: dueText(draft, today) }] : [])],
      onChange: (v) => {
        const o = opts.find((x) => x.key === v);
        if (o) { draft.dueKind = o.dueKind; draft.dueBy = o.dueBy; }
      },
    })),
    h('div', { class: 'sheet-actions' },
      h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => close() }, 'Cancel'),
      h('button', {
        class: 'btn', type: 'button',
        onclick: () => { close(); store.put('projects', draft, { verb: 'updated', name: p.title.toLowerCase() }); },
      }, 'Save')),
  ], { label: `Edit ${p.title}` });
}
