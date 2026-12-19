// views/menu.js — the weekly menu (a 7-day grid of breakfast, lunch and dinner) and the meal
// library. Putting a library meal on the menu adds its ingredients to the grocery list, and
// taking it off removes what it added (see js/menu.js for the rules).

import { h, icon, toast, sheet, segmented, suggestInput } from '../ui.js';
import { todayISO, shortWeekday, longDate, newId } from '../schema.js';
import { parseEntry, guessCategory, categoryHistory, formatQty, tidyName } from '../grocery.js';
import {
  SLOTS, SLOT_LABELS, QUICK_TEXT, weekDates, slotKey, slotInfo, setSlot, mealsByUse,
  slotChangeGroceries, detachMeal, unshoppedSlots, addMealToGroceries,
} from '../menu.js';

export const title = 'Menu';
export const files = ['menu', 'meals', 'groceries'];

// Kept across re-renders while the app is open.
const ui = { tab: 'week', offset: 0 };
const AUTO_KEY = 'hd:menu:addIngredients'; // a per-device preference, not household data

function autoAdd() { return localStorage.getItem(AUTO_KEY) !== 'false'; }
function setAutoAdd(on) { localStorage.setItem(AUTO_KEY, String(on)); }

export function render(root, { store, rerender }) {
  const tabs = segmented({
    label: 'Menu or meal library',
    value: ui.tab,
    options: [{ value: 'week', label: 'Menu' }, { value: 'library', label: 'Meal library' }],
    onChange: (v) => { ui.tab = v; rerender(); },
  });
  root.classList.add('stack');
  if (ui.tab === 'library') {
    root.append(h('div', { class: 'toolbar' }, tabs,
      h('button', { class: 'btn', type: 'button', onclick: () => editMeal(store) }, icon('plus'), 'New meal')));
    root.append(library(store));
    return;
  }
  root.append(weekView(store, tabs, rerender));
}

// ── Week grid ───────────────────────────────────────────────────────────────

function weekView(store, tabs, rerender) {
  const today = todayISO();
  const dates = weekDates(today, ui.offset);
  const menu = store.items('menu');
  const meals = store.items('meals');
  const groceries = store.items('groceries');
  const range = `${shortDate(dates[0])} – ${shortDate(dates[6])}`;
  const pending = unshoppedSlots(menu, meals, groceries, dates.filter((d) => d >= today));

  const nav = h('div', { class: 'week-nav', role: 'group', 'aria-label': 'Choose week' },
    h('button', { class: 'btn btn-quiet btn-icon', type: 'button', 'aria-label': 'Previous week', onclick: () => { ui.offset--; rerender(); } }, '‹'),
    h('button', { class: 'btn btn-quiet week-label', type: 'button', disabled: ui.offset === 0, onclick: () => { ui.offset = 0; rerender(); } },
      ui.offset === 0 ? `This week · ${range}` : h('span', {}, range, h('small', {}, ' · back to this week'))),
    h('button', { class: 'btn btn-quiet btn-icon', type: 'button', 'aria-label': 'Next week', onclick: () => { ui.offset++; rerender(); } }, '›'));

  const shop = pending.length
    ? h('button', { class: 'btn', type: 'button', onclick: () => addWeek(store, pending) }, icon('cart'),
      `Add ${pending.length === 1 ? '1 meal’s' : `${pending.length} meals’`} ingredients`)
    : null;

  const grid = h('div', { class: 'menu-grid', role: 'grid', 'aria-label': `Menu for ${range}` });
  grid.append(h('div', { class: 'menu-corner', role: 'presentation' }));
  for (const d of dates) {
    grid.append(h('div', { class: `menu-day${d === today ? ' is-today' : ''}${d < today ? ' is-past' : ''}`, role: 'columnheader' },
      h('strong', {}, shortWeekday(d)), h('span', {}, d === today ? 'Today' : String(Number(d.slice(8))))));
  }
  for (const s of SLOTS) {
    grid.append(h('div', { class: 'menu-slot-name', role: 'rowheader' }, SLOT_LABELS[s]));
    for (const d of dates) grid.append(cell(store, menu, meals, groceries, d, s, today));
  }

  return h('div', { class: 'stack menu-week' },
    h('div', { class: 'toolbar' }, tabs, nav, shop),
    grid);
}

function cell(store, menu, meals, groceries, date, slot, today) {
  const day = menu.find((d) => d.id === date);
  const info = slotInfo(day, slot, meals);
  const key = slotKey(date, slot);
  const shopped = info?.meal && groceries.some((g) => (g.fromMeals || []).some((f) => f.slot === key));
  const label = `${SLOT_LABELS[slot]}, ${longDate(date)}: ${info ? info.name : 'nothing planned'}`;
  return h('button', {
    class: `menu-cell slot-${slot}${info ? ' is-set' : ''}${info?.meal ? ' is-meal' : ''}${date === today ? ' is-today' : ''}${date < today ? ' is-past' : ''}`,
    type: 'button', role: 'gridcell', 'aria-label': label,
    onclick: () => pickForSlot(store, date, slot),
  },
  info
    ? [h('span', { class: 'menu-cell-name' }, info.name), shopped ? h('span', { class: 'menu-cell-tag' }, icon('cart'), 'on list') : null]
    : h('span', { class: 'menu-cell-add', 'aria-hidden': 'true' }, icon('plus')));
}

// ── Picking a meal for a slot ───────────────────────────────────────────────

function pickForSlot(store, date, slot) {
  const meals = store.items('meals');
  const day = store.items('menu').find((d) => d.id === date);
  const current = day?.[slot] || null;
  const info = slotInfo(day, slot, meals);
  let addIngredients = autoAdd();

  return sheet((close) => {
    const choose = (value) => { close(); placeInSlot(store, date, slot, value, { addGroceries: addIngredients }); };
    const chooseText = (text) => {
      const meal = store.items('meals').find((m) => m.name.toLowerCase() === text.trim().toLowerCase());
      choose(meal ? { meal: meal.id } : { text: tidyName(text) });
    };
    const box = suggestInput({
      placeholder: 'Type a meal, or anything (“Grill out”)',
      label: 'Meal or note',
      key: 'menu-pick',
      buttonLabel: 'Use',
      suggestions: () => [...meals.map((m) => m.name), ...QUICK_TEXT],
      onSubmit: chooseText,
    });
    const recipe = info?.meal?.recipeUrl;
    return [
      h('h2', {}, `${SLOT_LABELS[slot]} · ${shortWeekday(date)} ${shortDate(date)}`),
      info ? h('div', { class: 'menu-current' },
        h('span', { class: 'grow' }, 'Planned: ', h('strong', {}, info.name)),
        recipe ? h('a', { class: 'btn btn-quiet', href: recipe, target: '_blank', rel: 'noopener noreferrer' }, icon('external'), 'Recipe') : null,
        info.meal ? h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => { close(); editMeal(store, info.meal); } }, icon('edit'), 'Edit meal') : null,
        h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => choose(null) }, icon('trash'), 'Clear')) : null,
      meals.length ? h('div', { class: 'field' }, h('span', {}, 'Your meals'),
        h('div', { class: 'chips' }, mealsByUse(meals, store.items('menu')).map((m) => h('button', {
          class: 'chip', type: 'button', 'aria-pressed': String(current?.meal === m.id), onclick: () => choose({ meal: m.id }),
        }, m.name)))) : h('p', { class: 'muted' }, 'No saved meals yet. Add one with “New meal”, and its ingredients can fill the grocery list.'),
      h('div', { class: 'field' }, h('span', {}, 'Or just a note'),
        h('div', { class: 'chips' }, QUICK_TEXT.map((t) => h('button', { class: 'chip', type: 'button', onclick: () => choose({ text: t }) }, t)))),
      box,
      h('label', { class: 'switch' },
        h('span', {}, h('strong', {}, 'Add ingredients to groceries'), h('br'), h('small', { class: 'muted' }, 'For saved meals. Clearing the meal takes them back off.')),
        h('input', { type: 'checkbox', checked: addIngredients, onchange: (e) => { addIngredients = e.target.checked; setAutoAdd(addIngredients); } })),
      h('div', { class: 'sheet-actions' },
        h('button', { class: 'btn btn-quiet', type: 'button', style: 'margin-right:auto', onclick: async () => {
          close();
          const meal = await editMeal(store);
          if (meal) placeInSlot(store, date, slot, { meal: meal.id }, { addGroceries: addIngredients });
        } }, icon('plus'), 'New meal'),
        h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => close() }, 'Cancel')),
    ];
  }, { label: `Choose ${SLOT_LABELS[slot].toLowerCase()}` });
}

/**
 * Writes one slot change and its grocery changes together, with one Undo for both.
 * Exported for the view tests.
 */
export function placeInSlot(store, date, slot, value, { addGroceries = true } = {}) {
  const meals = store.items('meals');
  const menu = store.items('menu');
  const groceries = store.items('groceries');
  const before = menu.find((d) => d.id === date) || null;
  const oldValue = before?.[slot] || null;
  if (JSON.stringify(oldValue) === JSON.stringify(value)) return;

  const key = slotKey(date, slot);
  const name = (v) => (v?.meal ? meals.find((m) => m.id === v.meal)?.name : v?.text) || '';
  const where = `${shortWeekday(date).toLowerCase()} ${Number(date.slice(5, 7))}/${Number(date.slice(8))} ${slot}`;
  const next = setSlot(before, date, slot, value);
  if (next) store.put('menu', next, { verb: value ? 'planned' : 'cleared', name: `${(name(value) || name(oldValue)).toLowerCase()} on ${where}` });
  else store.remove('menu', date, { verb: 'cleared', name: `${name(oldValue).toLowerCase()} on ${where}` });

  const g = slotChangeGroceries(groceries, meals, key, oldValue, value, { addGroceries });
  const label = (verb) => (item) => ({ verb, name: item.item.toLowerCase() });
  const saved = g.puts.length ? store.putMany('groceries', g.puts.map((item) => ({ item, label: label(item.id ? 'updated' : 'added')(item) }))) : [];
  if (g.dels.length) store.removeMany('groceries', g.dels.map((id) => ({ id, label: label('removed')(groceries.find((x) => x.id === id)) })));

  const undo = () => {
    if (before) store.put('menu', before, { verb: 'undid', name: where });
    else store.remove('menu', date, { verb: 'undid', name: where });
    const restore = [];
    const drop = [];
    for (const s of saved) {
      const old = groceries.find((x) => x.id === s.id);
      if (old) restore.push({ item: old, label: { verb: 'undid', name: old.item.toLowerCase() } });
      else drop.push({ id: s.id, label: { verb: 'undid', name: s.item.toLowerCase() } });
    }
    for (const id of g.dels) {
      const old = groceries.find((x) => x.id === id);
      restore.push({ item: old, label: { verb: 'restored', name: old.item.toLowerCase() } });
    }
    if (restore.length) store.putMany('groceries', restore);
    if (drop.length) store.removeMany('groceries', drop);
  };

  const parts = [];
  const day = `${shortWeekday(date)} ${SLOT_LABELS[slot].toLowerCase()}`;
  parts.push(value ? `${name(value)} on ${day}` : `Cleared ${day}`);
  if (g.added) parts.push(`${g.added} ${g.added === 1 ? 'item' : 'items'} added to groceries`);
  if (g.removed) parts.push(`${g.removed} grocery ${g.removed === 1 ? 'item' : 'items'} taken off`);
  toast(parts.join(' · '), { undo });
}

/** "Add N meals' ingredients": the planned meals this week whose ingredients aren't on the list. */
export function addWeek(store, pending) {
  const before = store.items('groceries');
  const changed = new Map();
  let added = 0;
  for (const p of pending) {
    const list = [...before.filter((g) => !changed.has(g.id)), ...changed.values()];
    const r = addMealToGroceries(list, p.meal, p.key);
    for (const item of r.puts) {
      if (!item.id) item.id = newId('groceries'); // so a later meal needing the same thing finds it
      changed.set(item.id, item);
    }
    added += r.added;
  }
  const isNew = (item) => !before.some((b) => b.id === item.id);
  const saved = store.putMany('groceries', [...changed.values()].map((item) => ({ item, label: { verb: isNew(item) ? 'added' : 'updated', name: item.item.toLowerCase() } })));
  toast(`Added ${added} ${added === 1 ? 'item' : 'items'} for ${pending.length} ${pending.length === 1 ? 'meal' : 'meals'}`, {
    undo: () => {
      const restore = saved.map((s) => before.find((b) => b.id === s.id)).filter(Boolean);
      if (restore.length) store.putMany('groceries', restore.map((item) => ({ item, label: { verb: 'undid', name: item.item.toLowerCase() } })));
      const drop = saved.filter((s) => !before.some((b) => b.id === s.id));
      if (drop.length) store.removeMany('groceries', drop.map((s) => ({ id: s.id, label: { verb: 'undid', name: s.item.toLowerCase() } })));
    },
  });
}

// ── Meal library ────────────────────────────────────────────────────────────

function library(store) {
  const meals = store.items('meals');
  const menu = store.items('menu');
  if (!meals.length) return h('p', { class: 'empty card' }, 'No saved meals yet. Tap “New meal” to add one with its ingredients.');
  const today = todayISO();
  const nextUse = (id) => menu.filter((d) => d.id >= today && SLOTS.some((s) => d[s]?.meal === id)).map((d) => d.id).sort()[0];
  return h('ul', { class: 'meal-grid' }, mealsByUse(meals, menu).map((m) => {
    const next = nextUse(m.id);
    return h('li', {},
      h('button', { class: 'card meal-card', type: 'button', onclick: () => editMeal(store, m) },
        h('strong', { class: 'meal-name' }, m.name),
        h('span', { class: 'muted' }, `${m.ingredients.length} ${m.ingredients.length === 1 ? 'ingredient' : 'ingredients'}`),
        next ? h('span', { class: 'meal-next' }, `On the menu ${next === today ? 'today' : `${shortWeekday(next)} ${shortDate(next)}`}`) : null,
        (m.tags || []).length ? h('span', { class: 'row-meta' }, m.tags.map((t) => h('span', { class: 'tag' }, t))) : null));
  }));
}

/**
 * Opens the meal editor (new meal when `meal` is omitted). Resolves with the saved meal, or
 * undefined if cancelled or deleted. Exported for the view tests.
 */
export function editMeal(store, meal) {
  const settings = store.settings();
  const categories = settings.categories || ['Other'];
  const allMeals = store.items('meals');
  const history = categoryHistory({ groceries: store.items('groceries'), meals: allMeals, staples: settings.staples || [] });
  const draft = {
    name: meal?.name || '', recipeUrl: meal?.recipeUrl || '', notes: meal?.notes || '',
    tags: [...(meal?.tags || [])], ingredients: (meal?.ingredients || []).map((i) => ({ ...i })),
  };
  const knownTags = [...new Set(allMeals.flatMap((m) => m.tags || []))].sort();
  const knownIngredients = () => {
    const names = new Map();
    for (const m of allMeals) for (const i of m.ingredients) names.set(i.name.toLowerCase(), tidyName(i.name));
    for (const g of store.items('groceries')) names.set(g.item.toLowerCase(), g.item);
    const have = new Set(draft.ingredients.map((i) => i.name.toLowerCase()));
    return [...names.entries()].filter(([k]) => !have.has(k)).map(([, v]) => v).sort();
  };

  return sheet((close) => {
    const list = h('ul', { class: 'rows ingredient-list', 'aria-label': 'Ingredients' });
    const count = h('span', {});
    const drawIngredients = () => {
      count.textContent = draft.ingredients.length ? ` (${draft.ingredients.length})` : '';
      list.replaceChildren(...draft.ingredients.map((ing, i) => h('li', { class: 'row ingredient-row' },
        h('input', {
          class: 'input', value: `${formatQty(ing.qty ?? null, ing.unit || '')} ${ing.name}`.trim(), 'aria-label': `Ingredient ${i + 1}`, enterkeyhint: 'done',
          onchange: (e) => {
            const p = parseEntry(e.target.value);
            if (!p.item.trim()) return;
            Object.assign(ing, { name: tidyName(p.item), qty: p.qty, unit: p.unit });
          },
        }),
        h('select', {
          class: 'input aisle-select', 'aria-label': `Aisle for ${ing.name}`,
          onchange: (e) => { ing.category = e.target.value; },
        }, (categories.includes(ing.category) ? categories : [...categories, ing.category]).map((c) => h('option', { value: c, selected: c === ing.category }, c))),
        h('button', { class: 'btn btn-quiet btn-icon', type: 'button', 'aria-label': `Remove ${ing.name}`, onclick: () => { draft.ingredients.splice(i, 1); drawIngredients(); } }, icon('close')))));
      if (!draft.ingredients.length) list.append(h('li', { class: 'muted', style: 'padding:6px 4px' }, 'No ingredients yet. Add them below, e.g. “1 lb ground beef”.'));
    };
    drawIngredients();

    const addBox = suggestInput({
      placeholder: 'Add an ingredient, e.g. “1 lb ground beef”',
      label: 'New ingredient',
      key: 'meal-ingredient',
      suggestions: knownIngredients,
      onSubmit: (text) => {
        const p = parseEntry(text);
        draft.ingredients.push({ name: tidyName(p.item), qty: p.qty, unit: p.unit, category: guessCategory(p.item, history, categories) });
        drawIngredients();
      },
    });

    const tagChips = h('div', { class: 'chips', role: 'group', 'aria-label': 'Tags' });
    const drawTags = () => {
      const all = [...new Set([...knownTags, ...draft.tags])].sort();
      tagChips.replaceChildren(...all.map((t) => h('button', {
        class: 'chip', type: 'button', 'aria-pressed': String(draft.tags.includes(t)),
        onclick: () => { draft.tags = draft.tags.includes(t) ? draft.tags.filter((x) => x !== t) : [...draft.tags, t]; drawTags(); },
      }, t)));
    };
    drawTags();
    const newTag = h('input', {
      class: 'input', placeholder: 'New tag', 'aria-label': 'New tag', enterkeyhint: 'done', style: 'max-width:220px',
      onkeydown: (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        const t = e.target.value.trim().toLowerCase();
        if (t && !draft.tags.includes(t)) draft.tags.push(t);
        e.target.value = '';
        drawTags();
      },
    });

    const error = h('p', { class: 'notice', role: 'alert', hidden: true });
    const save = () => {
      const name = tidyName(draft.name || '');
      const url = draft.recipeUrl.trim();
      const clash = allMeals.find((m) => m.id !== meal?.id && m.name.toLowerCase() === name.toLowerCase());
      const problem = !name ? 'Give the meal a name.'
        : clash ? `There’s already a meal called ${clash.name}.`
          : url && !/^https?:\/\//i.test(url) ? 'The recipe link must start with http:// or https://.' : '';
      if (problem) { error.textContent = problem; error.hidden = false; return; }
      const saved = store.put('meals', {
        ...(meal || {}), name, recipeUrl: url, notes: draft.notes.trim(), tags: draft.tags,
        ingredients: draft.ingredients.map(({ name: n, qty, unit, category }) => ({ name: n, qty: qty ?? null, unit: unit || '', category })),
      }, { verb: meal ? 'updated' : 'added', name: name.toLowerCase() });
      toast(meal ? `Saved ${name}` : `Added ${name} to your meals`);
      close(saved);
    };

    return [
      h('h2', {}, meal ? `Edit ${meal.name}` : 'New meal'),
      h('label', { class: 'field' }, h('span', {}, 'Name'),
        h('input', { class: 'input', value: draft.name, placeholder: 'e.g. Chicken stir-fry', enterkeyhint: 'done', autocapitalize: 'sentences', oninput: (e) => { draft.name = e.target.value; } })),
      h('div', { class: 'field' }, h('span', {}, 'Ingredients', count), list, addBox),
      h('div', { class: 'field' }, h('span', {}, 'Tags'), tagChips, newTag),
      h('label', { class: 'field' }, h('span', {}, 'Recipe link (optional)'),
        h('input', { class: 'input', type: 'url', value: draft.recipeUrl, placeholder: 'https://…', inputmode: 'url', oninput: (e) => { draft.recipeUrl = e.target.value; } })),
      h('label', { class: 'field' }, h('span', {}, 'Notes (optional)'),
        h('textarea', { class: 'input', rows: 2, oninput: (e) => { draft.notes = e.target.value; } }, draft.notes)),
      error,
      h('div', { class: 'sheet-actions' },
        meal ? h('button', { class: 'btn btn-quiet', type: 'button', style: 'margin-right:auto', onclick: () => { close(); deleteMeal(store, meal); } }, icon('trash'), 'Delete') : null,
        h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => close() }, 'Cancel'),
        h('button', { class: 'btn', type: 'button', onclick: save }, 'Save')),
    ];
  }, { label: meal ? `Edit ${meal.name}` : 'New meal' });
}

/** Deletes a meal. Menu slots that used it keep its name as plain text, so nothing breaks. */
export function deleteMeal(store, meal) {
  const menuBefore = store.items('menu');
  const detached = detachMeal(menuBefore, meal.id, meal.name);
  if (detached.length) store.putMany('menu', detached.map((item) => ({ item, label: { verb: 'kept as text', name: meal.name.toLowerCase() } })));
  store.remove('meals', meal.id, { verb: 'deleted', name: meal.name.toLowerCase() });
  toast(`Deleted ${meal.name}`, {
    undo: () => {
      store.put('meals', meal, { verb: 'restored', name: meal.name.toLowerCase() });
      const restore = detached.map((d) => menuBefore.find((x) => x.id === d.id));
      if (restore.length) store.putMany('menu', restore.map((item) => ({ item, label: { verb: 'undid', name: item.id } })));
    },
  });
}

// ── Little helpers ──────────────────────────────────────────────────────────

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function shortDate(iso) {
  return `${MONTHS[Number(iso.slice(5, 7)) - 1]} ${Number(iso.slice(8))}`;
}
