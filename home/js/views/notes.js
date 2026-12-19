// views/notes.js — the info board: colored sticky notes that can be pinned (pinned notes also
// show on Home) and can expire (hidden after their date).

import { h, icon, toast, sheet, segmented } from '../ui.js';
import { todayISO, addDays, friendlyDate } from '../schema.js';

export const title = 'Notes';
export const files = ['notes'];

export const COLORS = ['yellow', 'pink', 'blue', 'green', 'purple', 'orange'];
const ui = { showExpired: false };

export function isExpired(n, today = todayISO()) {
  return Boolean(n.expires && n.expires < today);
}

export function render(root, { store, rerender }) {
  const today = todayISO();
  const notes = store.items('notes');
  const live = notes.filter((n) => !isExpired(n, today))
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt));
  const expired = notes.filter((n) => isExpired(n, today));

  root.classList.add('stack');
  root.append(
    h('p', { class: 'notice', role: 'note' },
      h('span', { 'aria-hidden': 'true' }, '🔒'),
      h('span', {}, h('strong', {}, 'No passwords here. '), 'Don’t put passwords, PINs, door codes, or account or card numbers on the board. It’s visible to anyone in the kitchen and stored in your notes file. Use a password manager instead.')),
    h('div', { class: 'toolbar' },
      h('button', { class: 'btn', type: 'button', onclick: () => editNote(store, null) }, icon('plus'), 'New note'),
      expired.length ? h('button', {
        class: 'chip', type: 'button', 'aria-pressed': String(ui.showExpired),
        onclick: () => { ui.showExpired = !ui.showExpired; rerender(); },
      }, `Expired (${expired.length})`) : null));

  if (!live.length) root.append(h('p', { class: 'empty card' }, 'No notes yet.'));
  else root.append(h('div', { class: 'notes-grid' }, live.map((n) => stickyNote(store, n, today))));

  if (ui.showExpired && expired.length) {
    root.append(h('div', { class: 'section-title' }, h('span', {}, 'Expired'),
      h('button', {
        class: 'btn btn-quiet', type: 'button', style: 'text-transform:none;letter-spacing:0',
        onclick: () => {
          store.removeMany('notes', expired.map((n) => ({ id: n.id, label: { verb: 'cleared', name: (n.title || 'note').toLowerCase() } })));
          toast(`Deleted ${expired.length} expired ${expired.length === 1 ? 'note' : 'notes'}`, {
            undo: () => store.putMany('notes', expired.map((n) => ({ item: n, label: { verb: 'restored', name: (n.title || 'note').toLowerCase() } }))),
          });
        },
      }, icon('trash'), 'Delete expired')));
    root.append(h('div', { class: 'notes-grid' }, expired.map((n) => stickyNote(store, n, today))));
  }
}

function stickyNote(store, n, today) {
  const expiredNow = isExpired(n, today);
  return h('div', { style: 'position:relative' },
    h('button', {
      class: `sticky note-${n.color || 'yellow'} ${expiredNow ? 'is-expired' : ''}`, type: 'button',
      onclick: () => editNote(store, n), 'aria-label': `Edit note: ${n.title || n.body.slice(0, 30)}`,
    },
    n.title ? h('h3', {}, n.title) : null,
    n.body ? h('p', {}, n.body) : null,
    n.expires ? h('span', { class: 'meta' }, expiredNow ? `Expired ${friendlyDate(n.expires, today)}` : `Until ${friendlyDate(n.expires, today)}`) : null),
    h('button', {
      class: 'pin-btn', type: 'button', 'aria-pressed': String(n.pinned),
      'aria-label': n.pinned ? 'Unpin from Home' : 'Pin to Home',
      onclick: () => store.put('notes', { ...n, pinned: !n.pinned }, { verb: n.pinned ? 'unpinned' : 'pinned', name: (n.title || 'note').toLowerCase() }),
    }, icon('pin')));
}

function editNote(store, existing) {
  const today = todayISO();
  const draft = existing ? { ...existing } : { title: '', body: '', color: 'yellow', pinned: true, expires: null };
  const expiryChoices = [
    { value: null, label: 'Never' },
    { value: addDays(today, 1), label: 'Tomorrow' },
    { value: addDays(today, 7), label: 'In a week' },
    { value: addDays(today, 30), label: 'In a month' },
  ];
  const date = h('input', { class: 'input', type: 'date', value: draft.expires || '', style: 'max-width:240px', 'aria-label': 'Pick an expiry date', onchange: (e) => { draft.expires = e.target.value || null; } });
  const swatches = h('div', { class: 'swatches', role: 'radiogroup', 'aria-label': 'Color' });
  const drawSwatches = () => swatches.replaceChildren(...COLORS.map((c) => h('button', {
    type: 'button', role: 'radio', class: `note-${c}`, 'aria-checked': String(draft.color === c), 'aria-label': c,
    onclick: () => { draft.color = c; drawSwatches(); },
  }, icon('check'))));
  drawSwatches();
  const titleInput = h('input', { class: 'input', value: draft.title, placeholder: 'Title', oninput: (e) => { draft.title = e.target.value; } });

  return sheet((close) => [
    h('h2', {}, existing ? 'Edit note' : 'New note'),
    h('label', { class: 'field' }, h('span', {}, 'Title'), titleInput),
    h('label', { class: 'field' }, h('span', {}, 'Note'), h('textarea', { class: 'input', rows: 4, oninput: (e) => { draft.body = e.target.value; } }, draft.body)),
    h('p', { class: 'muted', style: 'margin-top:-6px' }, '🔒 No passwords, PINs, door codes or account numbers.'),
    h('div', { class: 'field' }, h('span', {}, 'Color'), swatches),
    h('label', { class: 'switch' }, h('span', { style: 'font-weight:600' }, 'Pin to Home screen'),
      h('input', { type: 'checkbox', checked: draft.pinned, onchange: (e) => { draft.pinned = e.target.checked; } })),
    h('div', { class: 'field' }, h('span', {}, 'Remove after'),
      segmented({ label: 'Expires', value: expiryChoices.some((c) => c.value === draft.expires) ? draft.expires : undefined, options: expiryChoices, onChange: (v) => { draft.expires = v; date.value = v || ''; } }),
      date),
    h('div', { class: 'sheet-actions' },
      existing ? h('button', {
        class: 'btn btn-quiet', type: 'button', style: 'margin-right:auto',
        onclick: () => {
          close();
          store.remove('notes', existing.id, { verb: 'deleted', name: (existing.title || 'note').toLowerCase() });
          toast('Note deleted', { undo: () => store.put('notes', existing, { verb: 'restored', name: (existing.title || 'note').toLowerCase() }) });
        },
      }, icon('trash'), 'Delete') : null,
      h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => close() }, 'Cancel'),
      h('button', {
        class: 'btn', type: 'button',
        onclick: () => {
          if (!draft.title.trim() && !draft.body.trim()) { titleInput.focus(); return; }
          close();
          store.put('notes', { ...draft, title: draft.title.trim(), body: draft.body.trim() }, { verb: existing ? 'updated' : 'added', name: (draft.title.trim() || 'note').toLowerCase() });
        },
      }, existing ? 'Save' : 'Add note')),
  ], { label: existing ? 'Edit note' : 'New note' });
}
