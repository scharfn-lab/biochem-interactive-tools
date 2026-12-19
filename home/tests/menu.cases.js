// Weekly menu and its grocery link (js/menu.js).
import {
  weekDates, setSlot, slotInfo, mealsByUse, addMealToGroceries, removeMealFromGroceries,
  slotChangeGroceries, detachMeal, unshoppedSlots,
} from '../js/menu.js';

const TACOS = {
  id: 'ml_tacos001', name: 'Tacos', ingredients: [
    { name: 'Ground beef', qty: 1, unit: 'lb', category: 'Meat & Seafood' },
    { name: 'Tomatoes', qty: 2, unit: '', category: 'Produce' },
    { name: 'Salsa', qty: null, unit: '', category: 'Canned & Jarred' },
  ],
};
const CHILI = {
  id: 'ml_chili001', name: 'Chili', ingredients: [
    { name: 'Ground beef', qty: 2, unit: 'lb', category: 'Meat & Seafood' },
    { name: 'Kidney beans', qty: 2, unit: 'can', category: 'Canned & Jarred' },
  ],
};
const g = (id, item, extra = {}) => ({ id, item, qty: null, unit: '', category: 'Other', checked: false, checkedAt: null, manual: true, fromMeals: [], ...extra });
const K = '2026-12-24/dinner';
const K2 = '2026-12-26/dinner';

export default [
  ['week runs Monday to Sunday', (a) => {
    a.deepEqual(weekDates('2026-12-19'), ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20']);
    a.equal(weekDates('2026-12-21')[0], '2026-12-21', 'a Monday starts its own week');
    a.equal(weekDates('2026-12-19', 1)[0], '2026-12-21');
    a.deepEqual(weekDates('2026-12-30', 0).slice(-2), ['2027-01-02', '2027-01-03'], 'crosses the new year');
  }],
  ['setting and clearing slots', (a) => {
    const day = setSlot(null, '2026-12-24', 'dinner', { meal: 'ml_tacos001' });
    a.deepEqual(day, { id: '2026-12-24', breakfast: null, lunch: null, dinner: { meal: 'ml_tacos001' } });
    const both = setSlot(day, '2026-12-24', 'lunch', { text: 'Leftovers' });
    a.deepEqual(both.dinner, { meal: 'ml_tacos001' }, 'other slots kept');
    a.equal(setSlot(day, '2026-12-24', 'dinner', null), null, 'an empty day goes away');
    a.equal(slotInfo(both, 'lunch', []).name, 'Leftovers');
    a.equal(slotInfo(both, 'dinner', [TACOS]).meal, TACOS);
    a.equal(slotInfo(both, 'breakfast', []), null);
  }],
  ['favorites come first in the picker', (a) => {
    const menu = [{ id: '2026-12-01', dinner: { meal: 'ml_chili001' } }, { id: '2026-12-02', dinner: { meal: 'ml_chili001' } }, { id: '2026-12-03', lunch: { meal: 'ml_tacos001' } }];
    a.deepEqual(mealsByUse([TACOS, CHILI, { id: 'ml_apple001', name: 'Apple pie', ingredients: [] }], menu).map((m) => m.name), ['Chili', 'Tacos', 'Apple pie']);
  }],
  ['a meal fills an empty list', (a) => {
    const r = addMealToGroceries([], TACOS, K);
    a.equal(r.added, 3);
    a.deepEqual(r.puts.map((x) => x.item), ['Ground beef', 'Tomatoes', 'Salsa']);
    a.ok(r.puts.every((x) => !x.manual && !x.checked && x.fromMeals[0].slot === K));
    a.equal(r.puts[2].qty, null);
  }],
  ['matching items are bumped, not duplicated; "any amount" stays', (a) => {
    const list = [g('g_beef0001', 'Ground beef', { qty: 1, unit: 'lb' }), g('g_tom00001', 'Tomato'), g('g_sal00001', 'Salsa', { qty: 1, unit: 'jar' })];
    const r = addMealToGroceries(list, TACOS, K);
    const by = Object.fromEntries(r.puts.map((x) => [x.id, x]));
    a.equal(r.puts.length, 3, 'nothing new');
    a.equal(by.g_beef0001.qty, 2);
    a.deepEqual(by.g_beef0001.fromMeals, [{ meal: TACOS.id, slot: K, qty: 1 }]);
    a.equal(by.g_tom00001.qty, null, '"any amount" isn’t changed');
    a.equal(by.g_tom00001.fromMeals[0].qty, null, '…and records that it added nothing');
    a.equal(by.g_sal00001.qty, 1);
    a.ok(by.g_beef0001.manual, 'still counts as added by a person');
    a.equal(list[0].qty, 1, 'input not mutated');
  }],
  ['different units are left alone', (a) => {
    const r = addMealToGroceries([g('g_beef0001', 'Ground beef', { qty: 16, unit: 'oz' })], TACOS, K);
    a.equal(r.puts.find((x) => x.id === 'g_beef0001').qty, 16);
  }],
  ['a checked (bought) item comes back for the meal', (a) => {
    const r = addMealToGroceries([g('g_beef0001', 'Ground beef', { qty: 3, unit: 'lb', checked: true, checkedAt: 'x' })], TACOS, K);
    const beef = r.puts.find((x) => x.id === 'g_beef0001');
    a.equal(beef.checked, false);
    a.equal(beef.qty, 1);
    a.equal(beef.manual, false);
  }],
  ['adding the same slot twice changes nothing', (a) => {
    const once = addMealToGroceries([], TACOS, K).puts.map((x, i) => ({ ...x, id: `g_x000000${i}` }));
    const twice = addMealToGroceries(once, TACOS, K);
    a.equal(twice.puts.length, 0);
    a.equal(twice.added, 0);
  }],
  ['taking a meal off removes only what it added', (a) => {
    const list = [
      g('g_only0001', 'Salsa', { manual: false, fromMeals: [{ meal: TACOS.id, slot: K, qty: null }] }),
      g('g_beef0001', 'Ground beef', { qty: 3, unit: 'lb', manual: false, fromMeals: [{ meal: TACOS.id, slot: K, qty: 1 }, { meal: CHILI.id, slot: K2, qty: 2 }] }),
      g('g_mine0001', 'Tomatoes', { qty: 5, manual: true, fromMeals: [{ meal: TACOS.id, slot: K, qty: 2 }] }),
      g('g_cart0001', 'Shells', { checked: true, manual: false, qty: 1, fromMeals: [{ meal: TACOS.id, slot: K, qty: 1 }] }),
      g('g_other001', 'Milk'),
    ];
    const r = removeMealFromGroceries(list, K);
    a.deepEqual(r.dels, ['g_only0001']);
    const by = Object.fromEntries(r.puts.map((x) => [x.id, x]));
    a.equal(by.g_beef0001.qty, 2, 'chili still needs 2 lb');
    a.deepEqual(by.g_beef0001.fromMeals.map((f) => f.slot), [K2]);
    a.equal(by.g_mine0001.qty, 3, 'a person’s own item stays, minus the meal’s share');
    a.equal(by.g_cart0001.checked, true, 'bought items stay bought');
    a.equal(by.g_cart0001.fromMeals.length, 0);
    a.ok(!by.g_other001, 'unrelated items untouched');
  }],
  ['add then remove leaves the list as it was', (a) => {
    const start = [g('g_beef0001', 'Ground beef', { qty: 1, unit: 'lb' })];
    const added = addMealToGroceries(start, CHILI, K);
    const list = added.puts.map((x, i) => ({ ...x, id: x.id || `g_new0000${i}` }));
    const r = removeMealFromGroceries(list, K);
    a.equal(r.dels.length, 1, 'beans removed');
    a.deepEqual(r.puts[0], start[0]);
  }],
  ['swapping meals in a slot does both halves', (a) => {
    const list = addMealToGroceries([], TACOS, K).puts.map((x, i) => ({ ...x, id: `g_t000000${i}` }));
    const r = slotChangeGroceries(list, [TACOS, CHILI], K, { meal: TACOS.id }, { meal: CHILI.id });
    a.equal(r.dels.length, 2, 'tomatoes and salsa go');
    const beef = r.puts.find((x) => x.item === 'Ground beef');
    a.equal(beef.qty, 2, 'beef: tacos’ 1 lb out, chili’s 2 lb in');
    a.deepEqual(beef.fromMeals.map((f) => f.meal), [CHILI.id]);
    a.ok(r.puts.some((x) => x.item === 'Kidney beans'));
    const off = slotChangeGroceries(list, [TACOS], K, { meal: TACOS.id }, { text: 'Dinner out' });
    a.equal(off.dels.length, 3);
    const noAdd = slotChangeGroceries([], [TACOS], K, null, { meal: TACOS.id }, { addGroceries: false });
    a.equal(noAdd.puts.length, 0);
  }],
  ['deleting a meal keeps its name on the menu', (a) => {
    const menu = [{ id: '2026-12-24', breakfast: null, lunch: { meal: TACOS.id }, dinner: { meal: TACOS.id } }, { id: '2026-12-25', dinner: { meal: CHILI.id } }];
    const out = detachMeal(menu, TACOS.id, 'Tacos');
    a.equal(out.length, 1);
    a.deepEqual(out[0].lunch, { text: 'Tacos' });
    a.deepEqual(out[0].dinner, { text: 'Tacos' });
  }],
  ['the week’s unshopped meals', (a) => {
    const menu = [{ id: '2026-12-24', dinner: { meal: TACOS.id }, lunch: { text: 'Leftovers' } }, { id: '2026-12-26', dinner: { meal: CHILI.id } }];
    const groceries = [g('g_beef0001', 'Ground beef', { fromMeals: [{ meal: TACOS.id, slot: K, qty: 1 }] })];
    a.deepEqual(unshoppedSlots(menu, [TACOS, CHILI], groceries, ['2026-12-24', '2026-12-25', '2026-12-26']).map((p) => p.key), [K2]);
  }],
];
