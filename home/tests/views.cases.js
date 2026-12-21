// The Phase 2 screens, driven like a person would: render into a hidden box, tap buttons,
// and check what landed in the store. Browser only. Uses the isolated test store from
// sync.cases.js, so the real token and data on this device are never touched.

import { withStore } from './sync.cases.js';
import { todayISO, addDays, nextDue } from '../js/schema.js';
import * as todosView from '../js/views/todos.js';
import * as choresView from '../js/views/chores.js';
import * as groceriesView from '../js/views/groceries.js';
import * as notesView from '../js/views/notes.js';
import * as homeView from '../js/views/home.js';
import * as settingsView from '../js/views/settings.js';
import { stopPreview } from '../js/themes.js';
import * as menuView from '../js/views/menu.js';
import { weekDates } from '../js/menu.js';
import * as calendarView from '../js/views/calendar.js';

const CATS = ['Produce', 'Bakery', 'Meat & Seafood', 'Dairy & Eggs', 'Frozen', 'Pantry', 'Household', 'Other'];
const SETTINGS = {
  version: 1,
  people: [{ id: 'sam', name: 'Sam', color: '#B8336A' }, { id: 'alex', name: 'Alex', color: '#1F6FB2' }],
  bothColor: '#6A4C9C',
  categories: CATS,
  staples: [{ item: 'Milk', category: 'Dairy & Eggs' }],
  display: { homeTodoCount: 5 },
};
const T = '2026-12-01T10:00:00Z';

function mount(view, store) {
  const root = document.createElement('div');
  document.getElementById('view-sandbox').append(root);
  let cleanup;
  const ctx = {
    store,
    navigate: () => {},
    rerender: () => { cleanup?.(); root.replaceChildren(); cleanup = view.render(root, ctx); },
  };
  cleanup = view.render(root, ctx);
  return { root, rerender: ctx.rerender, unmount: () => { cleanup?.(); root.remove(); } };
}

const find = (root, selector, text) => [...root.querySelectorAll(selector)].find((el) => el.textContent.includes(text));
const undoLastToast = () => [...document.querySelectorAll('#toasts .toast')].at(-1).querySelector('button').click();
const clearToasts = () => {
  document.getElementById('toasts').replaceChildren();
  for (const d of document.querySelectorAll('dialog.sheet')) d.close(); // keep one test's leftovers out of the next
};

function typeAndAdd(root, text) {
  const input = root.querySelector('.suggest input');
  input.value = text;
  input.dispatchEvent(new Event('input'));
  find(root, '.suggest button', 'Add').click();
}

export default [
  ['To-Do: quick add uses the chosen person', async (a) => {
    await withStore({ settings: SETTINGS, todos: { version: 1, items: [] } }, async (store) => {
      const v = mount(todosView, store);
      find(v.root, '[role="radio"]', 'Alex').click(); // the "For" row comes first
      typeAndAdd(v.root, 'Call the vet');
      const t = store.items('todos')[0];
      a.equal(t.title, 'Call the vet');
      a.equal(t.assignee, 'alex');
      a.equal(t.done, false);
      a.match(t.id, /^t_/);
      v.unmount();
      clearToasts();
    });
  }],
  ['To-Do: completing moves it to Done today, and Undo brings it back', async (a) => {
    const today = todayISO();
    await withStore({ settings: SETTINGS, todos: { version: 1, items: [{ id: 't_aaaa1111', title: 'Mail cards', notes: '', assignee: 'sam', due: today, priority: 'high', done: false, doneAt: null, createdAt: T, updatedAt: T }] } }, async (store) => {
      const v = mount(todosView, store);
      v.root.querySelector('.check').click();
      a.equal(store.items('todos')[0].done, true);
      v.rerender();
      a.ok(find(v.root, '.section-title', 'Done today (1)'), 'shown under Done today');
      undoLastToast();
      a.equal(store.items('todos')[0].done, false);
      v.unmount();
      clearToasts();
    });
  }],
  ['To-Do: swiping a row right completes it, and does not open the edit window', async (a) => {
    await withStore({ settings: SETTINGS, todos: { version: 1, items: [{ id: 't_swipe123', title: 'Swipe me', notes: '', assignee: 'sam', due: null, priority: 'normal', done: false, doneAt: null, createdAt: T, updatedAt: T }] } }, async (store) => {
      const v = mount(todosView, store);
      const main = v.root.querySelector('.todo-row .row-main');
      const ev = (type, x) => main.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: x, clientY: 100 }));
      ev('pointerdown', 10); ev('pointermove', 40); ev('pointermove', 400); ev('pointerup', 400);
      main.click(); // the browser fires a click at the end of the gesture
      a.equal(store.items('todos')[0].done, true, 'completed by the swipe');
      a.ok(!document.querySelector('dialog.sheet[open]'), 'no edit window opened');
      v.unmount();
      clearToasts();
    });
  }],
  ['To-Do: done items from before today are hidden', async (a) => {
    await withStore({ settings: SETTINGS, todos: { version: 1, items: [{ id: 't_old11111', title: 'Old task', notes: '', assignee: 'sam', due: null, priority: 'normal', done: true, doneAt: '2020-01-01T12:00:00Z', createdAt: T, updatedAt: T }] } }, async (store) => {
      const v = mount(todosView, store);
      const lists = [...v.root.querySelectorAll('.rows')].map((ul) => ul.textContent).join(' ');
      a.ok(!lists.includes('Old task'), 'not in any list');
      a.ok(find(v.root, '.chip-suggest', 'Old task'), 'still offered as a suggestion to re-add');
      v.unmount();
    });
  }],
  ['Groceries: typed amounts, guessed aisle, and duplicates merge', async (a) => {
    await withStore({ settings: SETTINGS, groceries: { version: 1, items: [] } }, async (store) => {
      const v = mount(groceriesView, store);
      a.ok(!v.root.querySelector('.suggest input'), 'no text box on the list itself');
      find(v.root, 'button', 'Add').click();
      const dlg = document.querySelector('dialog.sheet[open]');
      typeAndAdd(dlg, '2 lb chicken');
      typeAndAdd(dlg, '1 lb chicken'); // same window, no re-render in between
      const items = store.items('groceries');
      a.equal(items.length, 1, 'no duplicate row');
      a.equal(items[0].item, 'Chicken');
      a.equal(items[0].qty, 3);
      a.equal(items[0].unit, 'lb');
      a.equal(items[0].category, 'Meat & Seafood');
      a.equal(v.root.querySelectorAll('.chip').length, Math.min(7, SETTINGS.staples.length), 'at most 7 quick items');
      v.unmount();
      clearToasts();
    });
  }],
  ['Groceries: a staple with options opens a window; each picked kind is its own item', async (a) => {
    const settings = { ...SETTINGS, staples: [{ item: 'Milk', category: 'Dairy & Eggs', options: ['Whole milk', '2% milk', 'Lactose-free milk'] }] };
    await withStore({ settings, groceries: { version: 1, items: [] } }, async (store) => {
      const v = mount(groceriesView, store);
      find(v.root, '.chip', 'Milk').click();
      let dlg = document.querySelector('dialog.sheet[open]');
      a.ok(dlg, 'options window opens');
      a.equal(store.items('groceries').length, 0, 'nothing added until Add');
      find(dlg, '.chip', 'Whole milk').click();
      find(dlg, '.chip', 'Lactose-free milk').click();
      find(dlg, 'button', 'Add 2 items').click();
      a.deepEqual(store.items('groceries').map((g) => g.item).sort(), ['Lactose-free milk', 'Whole milk']);
      a.ok(store.items('groceries').every((g) => g.category === 'Dairy & Eggs'), "staple's aisle");
      v.rerender();
      a.equal(find(v.root, '.chip', 'Milk').getAttribute('aria-pressed'), 'true', 'chip shows some kind is on the list');
      find(v.root, '.chip', 'Milk').click();
      dlg = document.querySelector('dialog.sheet[open]');
      a.ok(find(dlg, '.chip', 'Whole milk').disabled, 'a kind already on the list can\'t be picked again');
      find(dlg, 'button', 'Cancel').click();
      undoLastToast();
      a.equal(store.items('groceries').length, 0, 'one Undo takes back every kind added');
      v.unmount();
      clearToasts();
    });
  }],
  ['Groceries: staple chip, check off, clear checked, undo', async (a) => {
    await withStore({ settings: SETTINGS, groceries: { version: 1, items: [] } }, async (store) => {
      const v = mount(groceriesView, store);
      find(v.root, '.chip', 'Milk').click();
      v.rerender();
      a.equal(find(v.root, '.chip', 'Milk').getAttribute('aria-pressed'), 'true', 'chip shows it is on the list');
      a.equal(store.items('groceries')[0].category, 'Dairy & Eggs');
      find(v.root, '[role="checkbox"]', 'Milk').click();
      a.equal(store.items('groceries')[0].checked, true);
      v.rerender();
      a.ok(find(v.root, '.section-title', 'In the cart (1)'));
      find(v.root, 'button', 'Clear checked').click();
      a.equal(store.items('groceries').length, 0);
      undoLastToast();
      a.equal(store.items('groceries').length, 1, 'undo restores cleared items');
      v.unmount();
      clearToasts();
    });
  }],
  ['Chores: Done records today and who; tapping again reopens', async (a) => {
    const today = todayISO();
    const chore = { id: 'c_dish1234', title: 'Dishwasher', notes: '', assignee: 'sam', recurrence: { type: 'daily' }, startDate: addDays(today, -10), lastCompleted: addDays(today, -1), completedFor: addDays(today, -1), lastCompletedBy: null, createdAt: T, updatedAt: T };
    await withStore({ settings: SETTINGS, chores: { version: 1, items: [chore] } }, async (store) => {
      const v = mount(choresView, store);
      find(v.root, '.chore-done-btn', 'Done').click();
      let c = store.items('chores')[0];
      a.equal(c.lastCompleted, today);
      a.equal(c.lastCompletedBy, 'sam');
      a.equal(nextDue(c), addDays(today, 1));
      v.rerender();
      a.ok(find(v.root, '.section-title', 'Done today'));
      v.root.querySelector('.chore-done-btn[aria-pressed="true"]').click();
      c = store.items('chores')[0];
      a.equal(nextDue(c), today, 'due again today');
      v.unmount();
      clearToasts();
    });
  }],
  ['Chores: the New chore sheet saves a weekly chore', async (a) => {
    await withStore({ settings: SETTINGS, chores: { version: 1, items: [] } }, async (store) => {
      const v = mount(choresView, store);
      find(v.root, 'button', 'New chore').click();
      const dlg = document.querySelector('dialog.sheet[open]');
      a.ok(dlg?.open, 'sheet opened');
      const title = dlg.querySelector('input');
      title.value = 'Take out trash';
      title.dispatchEvent(new Event('input'));
      find(dlg, '[role="radio"]', 'Alex').click();
      const tue = find(dlg, '.weekday-picker button', 'Tue');
      if (tue.getAttribute('aria-pressed') !== 'true') tue.click();
      find(dlg, 'button', 'Add chore').click();
      a.ok(!dlg.open, 'sheet closed'); // removed from the page on its close event, just after
      const c = store.items('chores')[0];
      a.equal(c.title, 'Take out trash');
      a.equal(c.assignee, 'alex');
      a.equal(c.recurrence.type, 'weekly');
      a.ok(c.recurrence.days.includes('tue'));
      a.equal(c.startDate, todayISO());
      v.unmount();
      clearToasts();
    });
  }],
  ['Notes: pin toggles, expired notes are hidden', async (a) => {
    const today = todayISO();
    await withStore({
      settings: SETTINGS,
      notes: { version: 1, items: [
        { id: 'n_live1234', title: 'Plumber', body: 'Monday 9am', color: 'blue', pinned: false, expires: null, createdAt: T, updatedAt: T },
        { id: 'n_gone1234', title: 'Old party', body: '', color: 'pink', pinned: true, expires: addDays(today, -1), createdAt: T, updatedAt: T },
      ] },
    }, async (store) => {
      const v = mount(notesView, store);
      a.ok(!v.root.querySelector('.notes-grid').textContent.includes('Old party'), 'expired note hidden');
      a.ok(find(v.root, '.notice', 'No passwords'), 'password warning shown');
      v.root.querySelector('.pin-btn').click();
      a.equal(store.items('notes').find((n) => n.id === 'n_live1234').pinned, true);
      v.unmount();
    });
  }],
  ['Home: shows today’s chores and dinner, and completes a chore with one tap', async (a) => {
    const today = todayISO();
    await withStore({
      settings: SETTINGS,
      chores: { version: 1, items: [{ id: 'c_trash123', title: 'Trash', notes: '', assignee: 'alex', recurrence: { type: 'daily' }, startDate: today, lastCompleted: null, completedFor: null, lastCompletedBy: null, createdAt: T, updatedAt: T }] },
      meals: { version: 1, items: [{ id: 'ml_tacos123', name: 'Tacos', ingredients: [], createdAt: T, updatedAt: T }] },
      menu: { version: 1, items: [{ id: today, breakfast: null, lunch: null, dinner: { meal: 'ml_tacos123' }, createdAt: T, updatedAt: T }] },
    }, async (store) => {
      const v = mount(homeView, store);
      a.ok(v.root.textContent.includes('Tacos'), 'tonight’s dinner');
      find(v.root, '.home-item', 'Trash').click();
      a.equal(store.items('chores')[0].lastCompleted, today);
      v.unmount();
      clearToasts();
    });
  }],
  ['Settings: theme override saves; Preview all themes steps through and stops', async (a) => {
    await withStore({ settings: { ...SETTINGS, theme: { override: 'auto' }, display: { reduceMotion: false } } }, async (store) => {
      const v = mount(settingsView, store);
      find(v.root, '[role="radio"]', 'Halloween').click();
      a.equal(store.settings().theme.override, 'halloween');
      v.rerender();
      a.ok(v.root.textContent.includes('Showing Halloween'), 'card names the chosen theme');
      find(v.root, 'button', 'Preview all themes').click();
      const bar = document.querySelector('.preview-bar');
      a.ok(bar?.textContent.includes('(1 of 9)'), 'preview starts at the first theme');
      a.equal(document.documentElement.dataset.theme, 'christmas');
      find(bar, 'button', 'Next').click();
      a.ok(bar.textContent.includes('(2 of 9)'));
      a.equal(document.documentElement.dataset.theme, 'newYear');
      find(bar, 'button', 'Stop').click();
      a.ok(!document.querySelector('.preview-bar'), 'bar removed');
      a.equal(document.documentElement.dataset.theme, 'halloween', 'back to the chosen theme');
      v.unmount();
      stopPreview();
    });
  }],
  ['Menu: picking a saved meal fills groceries; clearing takes them back; Undo restores', async (a) => {
    const TACOS = { id: 'ml_tacos001', name: 'Tacos', ingredients: [
      { name: 'Ground beef', qty: 1, unit: 'lb', category: 'Meat & Seafood' },
      { name: 'Lettuce', qty: 1, unit: '', category: 'Produce' }], tags: [], recipeUrl: '', notes: '', createdAt: T, updatedAt: T };
    const beef = { id: 'g_beef0001', item: 'Ground beef', qty: 1, unit: 'lb', category: 'Meat & Seafood', checked: false, checkedAt: null, manual: true, fromMeals: [], createdAt: T, updatedAt: T };
    localStorage.removeItem('hd:menu:addIngredients');
    await withStore({ settings: SETTINGS, meals: { version: 1, items: [TACOS] }, menu: { version: 1, items: [] }, groceries: { version: 1, items: [beef] } }, async (store) => {
      clearToasts();
      const v = mount(menuView, store);
      const date = weekDates(todayISO())[6]; // Sunday of this week
      const rows = v.root.querySelectorAll('.dinner-row');
      a.equal(rows.length, 7, 'seven dinners down the page');
      a.ok(v.root.querySelector('.shop-panel .grocery-row'), 'shopping list beside them');
      rows[6].querySelector('.dinner-meal').click();
      const dlg = document.querySelector('dialog.sheet[open]');
      a.ok(dlg, 'picker opens');
      const all = dlg.querySelector('.switch input');
      all.checked = true;
      all.dispatchEvent(new Event('change'));
      find(dlg, '.chip', 'Tacos').click();
      a.deepEqual(store.items('menu')[0].dinner, { meal: 'ml_tacos001' });
      a.equal(store.items('menu')[0].id, date);
      const groc = store.items('groceries');
      a.equal(groc.length, 2, 'lettuce added, beef bumped');
      a.equal(groc.find((x) => x.item === 'Ground beef').qty, 2);
      a.ok(document.querySelector('#toasts').textContent.includes('2 items added to groceries'));

      v.rerender();
      a.equal(v.root.querySelectorAll('.dinner-row')[6].querySelectorAll('.ing-toggle.is-on').length, 2, 'both chips show as on the list');
      v.root.querySelectorAll('.dinner-row')[6].querySelector('.dinner-meal').click();
      find(document.querySelector('dialog.sheet[open]'), 'button', 'Clear').click();
      a.equal(store.items('menu').length, 0, 'empty day removed');
      a.deepEqual(store.items('groceries').map((x) => [x.item, x.qty]), [['Ground beef', 1]], 'back to how it was');

      undoLastToast();
      a.equal(store.items('menu').length, 1, 'Undo puts the meal back');
      a.equal(store.items('groceries').length, 2, '…and its groceries');
      v.unmount();
      clearToasts();
    });
  }],
  ['Menu: dinners only, ingredient chips toggle items one at a time', async (a) => {
    const TACOS = { id: 'ml_tacos001', name: 'Tacos', ingredients: [{ name: 'Lettuce', qty: 1, unit: '', category: 'Produce' }, { name: 'Salsa', qty: null, unit: '', category: 'Other' }], tags: [], recipeUrl: '', notes: '', createdAt: T, updatedAt: T };
    localStorage.removeItem('hd:menu:addIngredients');
    await withStore({ settings: SETTINGS, meals: { version: 1, items: [TACOS] }, menu: { version: 1, items: [] }, groceries: { version: 1, items: [] } }, async (store) => {
      const v = mount(menuView, store);
      a.ok(!v.root.textContent.includes('Breakfast') && !v.root.textContent.includes('Lunch'), 'no breakfast or lunch rows');
      v.root.querySelectorAll('.dinner-row')[6].querySelector('.dinner-meal').click(); // Sunday: never in the past this week
      find(document.querySelector('dialog.sheet[open]'), '.chip', 'Tacos').click();
      a.equal(store.items('groceries').length, 0, 'nothing added until a chip is tapped');
      v.rerender();
      const chip = () => find(v.root, '.ing-toggle', 'Lettuce');
      a.equal(chip().getAttribute('aria-pressed'), 'false');
      chip().click();
      a.deepEqual(store.items('groceries').map((g) => g.item), ['Lettuce']);
      v.rerender();
      a.equal(chip().getAttribute('aria-pressed'), 'true');
      a.ok(find(v.root, '.shop-panel .grocery-row', 'Lettuce'), 'shows in the shopping list panel');
      chip().click();
      a.equal(store.items('groceries').length, 0, 'second tap takes it back off');
      v.rerender();
      find(v.root, 'button', 'Add all for 1 dinner').click();
      a.equal(store.items('groceries').length, 2, 'Add all fills the rest');
      v.unmount();
      clearToasts();
    });
  }],
  ['Meal library: new meal with typed ingredients; delete keeps the menu readable', async (a) => {
    await withStore({ settings: SETTINGS, meals: { version: 1, items: [] }, menu: { version: 1, items: [] }, groceries: { version: 1, items: [] } }, async (store) => {
      const done = menuView.editMeal(store);
      const dlg = document.querySelector('dialog.sheet[open]');
      const name = dlg.querySelector('input[placeholder^="e.g."]');
      name.value = 'Chili';
      name.dispatchEvent(new Event('input'));
      typeAndAdd(dlg, '2 lb ground beef');
      typeAndAdd(dlg, '2 cans kidney beans');
      a.equal(dlg.querySelectorAll('.ingredient-row').length, 2);
      find(dlg, 'button', 'Save').click();
      const meal = await done;
      a.equal(meal.name, 'Chili');
      a.deepEqual(meal.ingredients.map((i) => [i.name, i.qty, i.unit, i.category]), [['Ground beef', 2, 'lb', 'Meat & Seafood'], ['Kidney beans', 2, 'can', 'Other']]);

      menuView.placeInSlot(store, '2026-12-24', 'dinner', { meal: meal.id }, { addGroceries: false });
      menuView.deleteMeal(store, store.items('meals')[0]);
      a.equal(store.items('meals').length, 0);
      a.deepEqual(store.items('menu')[0].dinner, { text: 'Chili' }, 'menu keeps the name as text');
      undoLastToast();
      a.equal(store.items('meals').length, 1);
      a.deepEqual(store.items('menu')[0].dinner, { meal: meal.id });
      clearToasts();
    });
  }],
  ['Meal editor: a name is required', async (a) => {
    await withStore({ settings: SETTINGS, meals: { version: 1, items: [] } }, async (store) => {
      menuView.editMeal(store);
      const dlg = document.querySelector('dialog.sheet[open]');
      find(dlg, 'button', 'Save').click();
      a.ok(dlg.open, 'stays open');
      a.ok(dlg.querySelector('[role="alert"]').textContent.includes('name'));
      a.equal(store.items('meals').length, 0);
      clearToasts();
    });
  }],
  ['Calendar: agenda, month view, day details, and status notices', async (a) => {
    const today = todayISO();
    const cal = {
      version: 1, generatedAt: T,
      sources: [{ id: 'google', label: 'Google Calendar', ok: true }, { id: 'outlook', label: 'Outlook', ok: false, error: 'download failed (HTTP 404)' }],
      events: [
        { id: 'e1', source: 'google', title: 'Dentist', start: `${today}T09:00:00-05:00`, end: `${today}T10:00:00-05:00`, allDay: false },
        { id: 'e2', source: 'google', title: 'Trip', start: addDays(today, 2), end: addDays(today, 4), allDay: true },
      ],
    };
    await withStore({ settings: SETTINGS, calendar: cal }, async (store) => {
      const v = mount(calendarView, store);
      a.ok(find(v.root, '.section-title', 'Today'), 'agenda starts with Today');
      a.ok(find(v.root, '.event-row', 'Dentist').textContent.includes('9 AM – 10 AM'));
      a.equal([...v.root.querySelectorAll('.event-row')].filter((r) => r.textContent.includes('Trip')).length, 2, 'two-day trip on both days');
      a.ok(v.root.querySelector('.notice').textContent.includes('Outlook couldn’t be refreshed'), 'a failed feed is mentioned');
      find(v.root, '[role="radio"]', 'Month').click();
      const cell = v.root.querySelector('.month-cell.is-today');
      a.ok(cell?.textContent.includes('Dentist'), 'today’s cell lists the event');
      cell.click();
      const dlg = document.querySelector('dialog.sheet[open]');
      a.ok(dlg?.textContent.includes('Dentist'), 'tapping a day shows its events');
      find(dlg, 'button', 'Close').click();
      find(v.root, '[role="radio"]', 'Agenda').click();
      v.unmount();
      clearToasts();
    });
    await withStore({ settings: SETTINGS }, async (store) => {
      const v = mount(calendarView, store);
      a.ok(v.root.querySelector('.notice').textContent.includes('isn’t connected yet'));
      v.unmount();
    });
  }],
  ['Settings: add a yearly countdown; night mode switch shows its times', async (a) => {
    await withStore({ settings: { ...SETTINGS, display: { homeTodoCount: 5 } }, countdowns: { version: 1, items: [] } }, async (store) => {
      const v = mount(settingsView, store);
      find(v.root, 'button', 'Add countdown').click();
      const dlg = document.querySelector('dialog.sheet[open]');
      find(dlg, 'button', 'Add').click();
      a.ok(dlg.open && dlg.querySelector('[role="alert"]').textContent.includes('name'), 'name required');
      const [name, date] = dlg.querySelectorAll('input.input');
      name.value = 'Anniversary'; name.dispatchEvent(new Event('input'));
      date.value = '2019-06-14'; date.dispatchEvent(new Event('input'));
      find(dlg, '[role="radio"]', '💍').click();
      const yearly = [...dlg.querySelectorAll('.switch')].find((s) => s.textContent.includes('Every year')).querySelector('input');
      yearly.checked = true; yearly.dispatchEvent(new Event('change'));
      find(dlg, 'button', 'Add').click();
      const cd = store.items('countdowns')[0];
      a.deepEqual([cd.name, cd.yearly, cd.month, cd.day, cd.kind, cd.emoji], ['Anniversary', true, 6, 14, 'anniversary', '💍']);
      v.rerender();
      a.ok(find(v.root, '.row', 'Anniversary').textContent.includes('every year'));

      const night = [...v.root.querySelectorAll('.switch')].find((s) => s.textContent.includes('Night mode')).querySelector('input');
      night.checked = true; night.dispatchEvent(new Event('change'));
      a.equal(store.settings().display.nightMode.enabled, true);
      a.equal(store.settings().display.nightMode.start, '22:00', 'default start');
      v.rerender();
      a.ok(v.root.querySelector('select[aria-label="Night mode starts"]'), 'time pickers appear');
      v.unmount();
      clearToasts();
    });
  }],
];
