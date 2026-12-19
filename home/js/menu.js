// menu.js — pure helpers for the weekly menu and its link to the grocery list.
// No DOM and no store: views call these to work out what to write, then write it.
//
// A grocery item remembers which menu slots asked for it in `fromMeals`
// ([{ meal, slot: "YYYY-MM-DD/dinner", qty }]). `qty` there is the amount that slot actually
// added (null if it added none), so taking the meal off the menu can subtract exactly that.

import { addDays, mondayOf } from './schema.js';
import { sameItem, tidyName } from './grocery.js';

export const SLOTS = ['breakfast', 'lunch', 'dinner'];
export const SLOT_LABELS = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner' };
export const QUICK_TEXT = ['Leftovers', 'Dinner out', 'Takeout', 'Pizza night', 'Fend for yourself'];

/** The 7 dates (Mon–Sun) of the week containing `iso`, shifted by `offset` weeks. */
export function weekDates(iso, offset = 0) {
  const monday = addDays(mondayOf(iso), offset * 7);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

export function slotKey(date, slot) {
  return `${date}/${slot}`;
}

/** What a slot shows: { name, meal } for a library meal, { name } for text, null if empty. */
export function slotInfo(day, slot, meals) {
  const s = day?.[slot];
  if (!s) return null;
  if (s.meal) {
    const meal = meals.find((m) => m.id === s.meal);
    return { name: meal?.name || 'Missing meal', meal: meal || null };
  }
  return s.text ? { name: s.text } : null;
}

/** The menu item for `date` with `slot` set to `value` (null clears it). Null if the day ends up empty. */
export function setSlot(day, date, slot, value) {
  const next = { id: date, breakfast: null, lunch: null, dinner: null, ...(day || {}), [slot]: value };
  return SLOTS.some((s) => next[s]) ? next : null;
}

/** Library meals, most planned first (then A–Z), so favorites sit at the front of the picker. */
export function mealsByUse(meals, menu) {
  const uses = new Map();
  for (const d of menu) for (const s of SLOTS) if (d[s]?.meal) uses.set(d[s].meal, (uses.get(d[s].meal) || 0) + 1);
  return [...meals].sort((a, b) => (uses.get(b.id) || 0) - (uses.get(a.id) || 0) || a.name.localeCompare(b.name));
}

const round = (n) => Math.round(n * 100) / 100;

/**
 * Adds a meal's ingredients to the grocery list for one menu slot.
 * Returns { puts: [items to write], added: n } — items keep their ids so the store merges them.
 * Running it twice for the same slot changes nothing.
 */
export function addMealToGroceries(groceries, meal, slot) {
  const list = groceries.map((g) => ({ ...g, fromMeals: [...(g.fromMeals || [])] }));
  const touched = new Set();
  let added = 0;
  for (const ing of meal.ingredients || []) {
    const qty = ing.qty ?? null;
    const unit = ing.unit || '';
    const existing = list.find((g) => sameItem(g.item, ing.name));
    if (!existing) {
      const item = {
        item: tidyName(ing.name), qty, unit, category: ing.category, checked: false, checkedAt: null,
        manual: false, fromMeals: [{ meal: meal.id, slot, qty }],
      };
      list.push(item);
      touched.add(item);
      added++;
      continue;
    }
    if (existing.fromMeals.some((f) => f.slot === slot && f.meal === meal.id)) continue;
    if (existing.checked) {
      // Already bought for something else: it goes back on the list for this meal.
      Object.assign(existing, { checked: false, checkedAt: null, qty, unit, manual: false, fromMeals: [{ meal: meal.id, slot, qty }] });
    } else if (qty !== null && existing.qty !== null && (existing.unit || '') === unit) {
      existing.qty = round(existing.qty + qty);
      existing.fromMeals.push({ meal: meal.id, slot, qty });
    } else {
      // "Any amount" already on the list, or different units: leave the amount alone.
      existing.fromMeals.push({ meal: meal.id, slot, qty: null });
    }
    touched.add(existing);
    added++;
  }
  return { puts: [...touched], added };
}

/**
 * Undoes addMealToGroceries for one slot.
 * Deletes items that are unchecked, not added by a person, and wanted by no other slot.
 * Otherwise drops this slot's entry and, for unchecked items, subtracts what it added.
 * Returns { puts, dels: [ids] }.
 */
export function removeMealFromGroceries(groceries, slot) {
  const puts = [];
  const dels = [];
  for (const g of groceries) {
    const mine = (g.fromMeals || []).filter((f) => f.slot === slot);
    if (!mine.length) continue;
    const rest = g.fromMeals.filter((f) => f.slot !== slot);
    if (!g.checked && !g.manual && !rest.length) {
      dels.push(g.id);
      continue;
    }
    const next = { ...g, fromMeals: rest };
    if (!g.checked && g.qty !== null) {
      const less = mine.reduce((sum, f) => sum + (f.qty || 0), 0);
      if (less) next.qty = round(g.qty - less) > 0 ? round(g.qty - less) : null;
    }
    puts.push(next);
  }
  return { puts, dels };
}

/** Menu items that point at `mealId`, rewritten as plain text (used before deleting a meal). */
export function detachMeal(menu, mealId, name) {
  return menu
    .filter((d) => SLOTS.some((s) => d[s]?.meal === mealId))
    .map((d) => {
      const next = { ...d };
      for (const s of SLOTS) if (d[s]?.meal === mealId) next[s] = { text: name };
      return next;
    });
}

/** Library-meal slots in `dates` whose ingredients aren't on the grocery list yet. */
export function unshoppedSlots(menu, meals, groceries, dates) {
  const out = [];
  for (const date of dates) {
    const day = menu.find((d) => d.id === date);
    for (const s of SLOTS) {
      const meal = day?.[s]?.meal && meals.find((m) => m.id === day[s].meal);
      if (!meal || !meal.ingredients?.length) continue;
      const key = slotKey(date, s);
      if (!groceries.some((g) => (g.fromMeals || []).some((f) => f.slot === key))) out.push({ date, slot: s, key, meal });
    }
  }
  return out;
}

/**
 * Everything that changes on the grocery list when a slot goes from `oldValue` to `newValue`
 * (each null, { meal } or { text }). With addGroceries false, the new meal adds nothing.
 * Returns { puts, dels, added, removed } where added/removed count items for the toast.
 */
export function slotChangeGroceries(groceries, meals, key, oldValue, newValue, { addGroceries = true } = {}) {
  let list = groceries;
  const puts = new Map(); // id (or the object itself for new items) → item
  let removed = 0;
  const dels = new Set();
  if (oldValue?.meal && oldValue.meal !== newValue?.meal) {
    const r = removeMealFromGroceries(list, key);
    for (const id of r.dels) dels.add(id);
    for (const p of r.puts) puts.set(p.id, p);
    removed = r.dels.length + r.puts.length;
    list = list.filter((g) => !dels.has(g.id)).map((g) => puts.get(g.id) || g);
  }
  let added = 0;
  const meal = newValue?.meal && meals.find((m) => m.id === newValue.meal);
  if (meal && addGroceries) {
    const r = addMealToGroceries(list, meal, key);
    for (const p of r.puts) {
      // An item the old meal just removed and the new meal wants again keeps its id.
      const was = !p.id && groceries.find((x) => dels.has(x.id) && sameItem(x.item, p.item));
      if (was) { p.id = was.id; p.createdAt = was.createdAt; dels.delete(was.id); }
      puts.set(p.id || p, p);
    }
    added = r.added;
  }
  return { puts: [...puts.values()], dels: [...dels], added, removed };
}

// ── One ingredient at a time (the toggle chips under each dinner) ───────────

/** 'on' if this slot put the ingredient on the list, 'bought' if that item is checked off, else 'off'. */
export function ingredientState(groceries, slot, name) {
  const g = groceries.find((x) => sameItem(x.item, name) && (x.fromMeals || []).some((f) => f.slot === slot));
  if (!g) return 'off';
  return g.checked ? 'bought' : 'on';
}

/** Adds just one of a meal's ingredients for a slot. Returns { puts }. */
export function addIngredient(groceries, meal, slot, ing) {
  return addMealToGroceries(groceries, { ...meal, ingredients: [ing] }, slot);
}

/** Takes back just one ingredient this slot added (same rules as removeMealFromGroceries). */
export function removeIngredient(groceries, slot, name) {
  return removeMealFromGroceries(groceries.filter((g) => sameItem(g.item, name)), slot);
}
