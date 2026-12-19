// views/home.js — Phase 1 stand-in. Shows that the data layer works: what's loaded, and a
// grocery checklist that exercises batched commits. Phase 2 replaces this with the real
// one-glance home screen.

import { h, icon } from '../ui.js';

export const title = 'Home';
export const files = ['groceries', 'todos', 'chores', 'notes', 'meals', 'menu', 'countdowns', 'calendar'];

export function render(root, { store }) {
  root.classList.add('stack');

  const counts = files.map((f) => h('li', {}, h('strong', {}, String(store.items(f).length || store.doc(f).events?.length || 0)), ` ${f}`));
  root.append(h('section', { class: 'card' },
    h('h2', {}, 'Data layer check'),
    h('p', { class: 'muted' }, 'The full home screen arrives in phase 2. For now this shows what’s loaded and lets you test syncing.'),
    h('ul', { style: 'columns: 4; padding-left: 1.2em; margin: 0' }, counts)));

  const list = h('ul', { style: 'list-style:none; padding:0; margin:0; display:flex; flex-wrap:wrap; gap:10px' });
  for (const g of store.items('groceries')) {
    list.append(h('li', {},
      h('button', {
        class: `chip`, type: 'button', 'aria-pressed': String(g.checked),
        onclick: () => store.put('groceries', { ...g, checked: !g.checked, checkedAt: g.checked ? null : new Date().toISOString() },
          { verb: g.checked ? 'unchecked' : 'checked', name: g.item.toLowerCase() }),
      }, g.checked ? icon('check') : null, g.item)));
  }
  root.append(h('section', { class: 'card' },
    h('h2', {}, 'Sync test: groceries'),
    h('p', { class: 'muted' }, 'Tap a few items quickly. About 3 seconds after the last tap they’re saved as one commit.'),
    store.items('groceries').length ? list : h('p', { class: 'empty' }, 'No groceries yet.')));
}
