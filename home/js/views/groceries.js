// views/groceries.js — the shopping list, grouped by store aisle. Big checkboxes (the whole
// row is the target), checked items sink to "In the cart", and staple chips add common items
// with one tap so the keyboard is rarely needed.

import { h, icon, toast, sheet, segmented, stepper, suggestInput } from '../ui.js';
import { nowISO } from '../schema.js';
import {
  planAdd, parseEntry, guessCategory, categoryHistory, groupByCategory, formatQty, sameItem, tidyName, UNITS,
} from '../grocery.js';

export const title = 'Groceries';
export const files = ['groceries', 'meals'];
const QUICK_COUNT = 7; // one-tap items shown beside the Add button (the first staples in Settings)

export function render(root, { store }) {
  const settings = store.settings();
  const categories = settings.categories || ['Other'];
  const items = store.items('groceries');
  const meals = store.items('meals');
  const mealName = (id) => meals.find((m) => m.id === id)?.name;
  const open = items.filter((g) => !g.checked);
  const checked = items.filter((g) => g.checked).sort((a, b) => (b.checkedAt || '').localeCompare(a.checkedAt || ''));

  root.classList.add('stack');
  root.append(addCard(store, settings, items));

  if (!items.length) {
    root.append(h('p', { class: 'empty card' }, 'The list is empty. Add something above, or tap a staple.'));
    return;
  }

  for (const { category, items: list } of groupByCategory(open, categories)) {
    root.append(h('h2', { class: 'section-title' }, category, h('span', {}, String(list.length))));
    root.append(h('ul', { class: 'rows' }, list.map((g) => groceryRow(store, g, mealName, categories))));
  }

  if (checked.length) {
    root.append(h('div', { class: 'section-title' },
      h('span', {}, `In the cart (${checked.length})`),
      h('button', { class: 'btn btn-quiet', type: 'button', style: 'text-transform:none;letter-spacing:0', onclick: () => clearChecked(store, checked) }, icon('trash'), 'Clear checked')));
    root.append(h('ul', { class: 'rows' }, checked.map((g) => groceryRow(store, g, mealName, categories))));
  }
}

// ── Adding ──────────────────────────────────────────────────────────────────

function addCard(store, settings, items) {
  const staples = settings.staples || [];
  const onList = (name) => store.items('groceries').some((g) => !g.checked && sameItem(g.item, name));
  // Typing happens in a window opened by the Add button, so the list itself shows only
  // the button and the first QUICK_COUNT staples as one-tap chips.
  const openAdd = () => openAddSheet(store);

  const chips = h('div', { class: 'chips', role: 'group', 'aria-label': 'Quick add staples' },
    h('button', { class: 'btn add-grocery', type: 'button', onclick: openAdd }, icon('plus'), 'Add'),
    staples.slice(0, QUICK_COUNT).map((s) => {
      // A staple with options (Milk: whole, 2%, …) opens a window to pick one or more kinds.
      const choices = s.options?.length ? s.options : null;
      const there = choices ? choices.some(onList) : onList(s.item);
      return h('button', {
        class: 'chip', type: 'button', 'aria-pressed': String(there), 'aria-haspopup': choices ? 'dialog' : null,
        onclick: () => (choices ? openOptionsSheet(store, s)
          : there ? toast(`${s.item} is already on the list`) : addItem(store, items, { item: s.item, qty: null, unit: '', category: s.category })),
      }, s.emoji ? h('span', { 'aria-hidden': 'true' }, s.emoji) : null, s.item, there ? icon('check') : null);
    }));
  return h('section', { class: 'card', 'aria-label': 'Add groceries' }, chips);
}

/** Opens the "Add to the shopping list" window (Home and the Food tab share it). */
export function openAddSheet(store) {
  const settings = store.settings();
  const categories = settings.categories || ['Other'];
  const items = store.items('groceries');
  const meals = store.items('meals');
  const staples = settings.staples || [];
  const history = categoryHistory({ groceries: items, meals, staples });
  const onList = (name) => store.items('groceries').some((g) => !g.checked && sameItem(g.item, name));
  // Suggestions: everything ever bought or planned, minus what's already on the list.
  const names = new Map();
  for (const g of items) names.set(g.item.toLowerCase(), g.item);
  for (const s of staples) names.set(s.item.toLowerCase(), s.item);
  for (const m of meals) for (const ing of m.ingredients || []) names.set(ing.name.toLowerCase(), tidyName(ing.name));
  const suggestions = () => [...names.values()].filter((n) => !onList(n)).sort();
  return sheet((close) => [
    h('h2', {}, 'Add to the shopping list'),
    suggestInput({
      placeholder: 'Type an item, e.g. “2 lb chicken”',
      label: 'New grocery item',
      suggestions,
      onSubmit: (text) => {
        const entry = parseEntry(text);
        // Read the list fresh: several items can be added before the window closes.
        addItem(store, store.items('groceries'), { ...entry, category: guessCategory(entry.item, history, categories) });
      },
    }),
    h('div', { class: 'sheet-actions' }, h('button', { class: 'btn', type: 'button', onclick: () => close() }, 'Done')),
  ], { label: 'Add groceries' });
}

/**
 * The window a staple with options opens: one chip per kind, any number can be picked, and
 * each becomes its own grocery item in the staple's aisle. Kinds already on the list show as
 * such and can't be picked again.
 */
export function openOptionsSheet(store, staple) {
  const onList = (name) => store.items('groceries').some((g) => !g.checked && sameItem(g.item, name));
  const picked = new Set();
  return sheet((close) => {
    const addBtn = h('button', { class: 'btn', type: 'button', disabled: true, onclick: () => { addMany(store, [...picked], staple.category); close(); } }, 'Add');
    const refresh = () => {
      addBtn.disabled = !picked.size;
      addBtn.textContent = picked.size > 1 ? `Add ${picked.size} items` : 'Add';
    };
    const chips = staple.options.map((opt) => {
      const there = onList(opt);
      const chip = h('button', {
        class: 'chip option-chip', type: 'button', 'aria-pressed': 'false', disabled: there,
        onclick: () => {
          if (picked.has(opt)) picked.delete(opt); else picked.add(opt);
          chip.setAttribute('aria-pressed', String(picked.has(opt)));
          refresh();
        },
      }, there ? icon('check') : null, opt, there ? h('small', {}, ' · on the list') : null);
      return chip;
    });
    return [
      h('h2', {}, staple.emoji ? `${staple.emoji} ` : '', staple.item),
      h('p', { class: 'muted' }, 'Pick one or more. Each goes on the list separately.'),
      h('div', { class: 'chips option-chips', role: 'group', 'aria-label': `Kinds of ${staple.item.toLowerCase()}` }, chips),
      h('div', { class: 'sheet-actions' },
        h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => close() }, 'Cancel'),
        addBtn),
    ];
  }, { label: staple.item });
}

/** Adds several items at once with one toast, whose Undo takes them all back. */
function addMany(store, names, category) {
  const added = [];
  for (const name of names) {
    const items = store.items('groceries');
    const plan = planAdd(items, { item: name, qty: null, unit: '', category });
    if (plan.action === 'exists') continue;
    const before = items.find((g) => g.id === plan.item.id) || null;
    const verb = { add: 'added', bump: 'added more', uncheck: 'added back' }[plan.action];
    const saved = store.put('groceries', plan.item, { verb, name: plan.item.item.toLowerCase() });
    added.push({ saved, before });
  }
  if (!added.length) return;
  toast(`Added ${added.map((x) => x.saved.item).join(', ')}`, {
    undo: () => added.forEach(({ saved, before }) => (before
      ? store.put('groceries', before, { verb: 'undid', name: saved.item.toLowerCase() })
      : store.remove('groceries', saved.id, { verb: 'removed', name: saved.item.toLowerCase() }))),
  });
}

function addItem(store, items, entry) {
  const plan = planAdd(items, entry);
  const name = plan.item.item;
  if (plan.action === 'exists') {
    toast(`${name} is already on the list`);
    return;
  }
  const verb = { add: 'added', bump: 'added more', uncheck: 'added back' }[plan.action];
  const saved = store.put('groceries', plan.item, { verb, name: name.toLowerCase() });
  const before = items.find((g) => g.id === plan.item.id);
  toast(plan.action === 'add' ? `Added ${name} (${saved.category})` : plan.action === 'bump' ? `${name}: now ${formatQty(saved.qty, saved.unit)}` : `${name} is back on the list`, {
    undo: () => (before
      ? store.put('groceries', before, { verb: 'undid', name: name.toLowerCase() })
      : store.remove('groceries', saved.id, { verb: 'removed', name: name.toLowerCase() })),
  });
}

// ── Rows ────────────────────────────────────────────────────────────────────

function groceryRow(store, g, mealName, categories) {
  const amount = formatQty(g.qty, g.unit);
  const forMeals = [...new Set((g.fromMeals || []).map((f) => mealName(f.meal)).filter(Boolean))];
  return h('li', { class: 'row grocery-row', 'aria-checked': String(g.checked) },
    h('button', {
      class: 'row-main', type: 'button', role: 'checkbox', 'aria-checked': String(g.checked),
      style: 'display:flex;align-items:center;gap:14px',
      onclick: () => toggle(store, g),
    },
    h('span', { class: 'box', 'aria-hidden': 'true' }, icon('check')),
    h('span', { style: 'display:grid;gap:3px;min-width:0' },
      h('span', { class: 'row-title' }, amount ? h('span', { class: 'qty' }, `${amount} `) : null, g.item),
      forMeals.length ? h('span', { class: 'row-meta' }, forMeals.map((m) => h('span', { class: 'tag' }, `for ${m}`))) : null)),
    h('button', { class: 'btn btn-quiet btn-icon', type: 'button', 'aria-label': `Edit ${g.item}`, onclick: () => editItem(store, g, categories) }, icon('edit')));
}

export function toggle(store, g) {
  const checked = !g.checked;
  store.put('groceries', { ...g, checked, checkedAt: checked ? nowISO() : null }, { verb: checked ? 'checked' : 'unchecked', name: g.item.toLowerCase() });
}

export function clearChecked(store, checked) {
  store.removeMany('groceries', checked.map((g) => ({ id: g.id, label: { verb: 'cleared', name: g.item.toLowerCase() } })));
  toast(`Cleared ${checked.length} checked ${checked.length === 1 ? 'item' : 'items'}`, {
    undo: () => store.putMany('groceries', checked.map((g) => ({ item: g, label: { verb: 'restored', name: g.item.toLowerCase() } }))),
  });
}

// ── Edit sheet ──────────────────────────────────────────────────────────────

function editItem(store, g, categories) {
  const draft = { ...g };
  return sheet((close) => [
    h('h2', {}, `Edit ${g.item}`),
    h('label', { class: 'field' }, h('span', {}, 'Item'), h('input', { class: 'input', value: draft.item, enterkeyhint: 'done', oninput: (e) => { draft.item = e.target.value; } })),
    h('div', { class: 'field' }, h('span', {}, 'How many'),
      stepper({ value: draft.qty ?? 0, min: 0, max: 99, step: 1, label: 'quantity', format: (v) => (v ? String(v) : 'Any'), onChange: (v) => { draft.qty = v || null; } }),
      segmented({
        label: 'Unit', value: draft.unit || '',
        options: [{ value: '', label: '—' }, ...UNITS.map((u) => ({ value: u, label: u }))],
        onChange: (v) => { draft.unit = v; },
      })),
    h('div', { class: 'field' }, h('span', {}, 'Aisle'), segmented({
      label: 'Aisle', value: draft.category,
      options: (categories.includes(draft.category) ? categories : [...categories, draft.category]).map((c) => ({ value: c, label: c })),
      onChange: (v) => { draft.category = v; },
    })),
    h('div', { class: 'sheet-actions' },
      h('button', {
        class: 'btn btn-quiet', type: 'button', style: 'margin-right:auto',
        onclick: () => {
          close();
          store.remove('groceries', g.id, { verb: 'removed', name: g.item.toLowerCase() });
          toast(`Removed ${g.item}`, { undo: () => store.put('groceries', g, { verb: 'restored', name: g.item.toLowerCase() }) });
        },
      }, icon('trash'), 'Remove'),
      h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => close() }, 'Cancel'),
      h('button', {
        class: 'btn', type: 'button',
        onclick: () => {
          if (!draft.item.trim()) return;
          close();
          store.put('groceries', { ...draft, item: tidyName(draft.item) }, { verb: 'updated', name: draft.item.trim().toLowerCase() });
        },
      }, 'Save')),
  ], { label: `Edit ${g.item}` });
}
