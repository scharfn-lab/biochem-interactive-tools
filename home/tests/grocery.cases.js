// Shopping-list helpers (js/grocery.js) and the Phase 2 date/recurrence wording (js/schema.js).
import { normalize, sameItem, parseEntry, guessCategory, categoryHistory, planAdd, groupByCategory, formatQty } from '../js/grocery.js';
import { describeRecurrence, friendlyDate, reopenChore, completeChore, nextDue, ordinal } from '../js/schema.js';

const CATS = ['Produce', 'Bakery', 'Meat & Seafood', 'Deli', 'Dairy & Eggs', 'Frozen', 'Pantry', 'Canned & Jarred', 'Spices & Baking', 'Snacks', 'Beverages', 'Household', 'Personal Care', 'Pets', 'Other'];
const g = (item, extra = {}) => ({ id: `g_${normalize(item).replace(/\W/g, '')}`, item, qty: null, unit: '', category: 'Other', checked: false, checkedAt: null, fromMeals: [], ...extra });

export default [
  ['plurals and case match the same item', (a) => {
    a.ok(sameItem('Tomatoes', 'tomato'));
    a.ok(sameItem('eggs', 'Egg'));
    a.ok(sameItem('Berries', 'berry'));
    a.ok(sameItem('  Oat   milk ', 'oat milk'));
    a.ok(sameItem('Apples', 'apple'));
    a.ok(!sameItem('milk', 'oat milk'));
  }],
  ['typed amounts are read', (a) => {
    a.deepEqual(parseEntry('2 lb chicken'), { qty: 2, unit: 'lb', item: 'chicken' });
    a.deepEqual(parseEntry('3 bananas'), { qty: 3, unit: '', item: 'bananas' });
    a.deepEqual(parseEntry('1 head broccoli'), { qty: 1, unit: 'head', item: 'broccoli' });
    a.deepEqual(parseEntry('3 cloves garlic'), { qty: 3, unit: 'clove', item: 'garlic' });
    a.deepEqual(parseEntry('eggs x2'), { qty: 2, unit: '', item: 'eggs' });
    a.deepEqual(parseEntry('1/2 gallon of milk'), { qty: 0.5, unit: 'gal', item: 'milk' });
    a.deepEqual(parseEntry('Chex mix'), { qty: null, unit: '', item: 'Chex mix' });
    a.deepEqual(parseEntry('7 up'), { qty: 7, unit: '', item: 'up' }); // known limitation: reads as 7 × "up"
  }],
  ['aisle guesses: history first, then keywords, then Other', (a) => {
    const history = categoryHistory({ groceries: [g('Oat milk', { category: 'Beverages' })] });
    a.equal(guessCategory('oat milk', history, CATS), 'Beverages');
    a.equal(guessCategory('almond milk', new Map(), CATS), 'Dairy & Eggs');
    a.equal(guessCategory('Paper towels', new Map(), CATS), 'Household');
    a.equal(guessCategory('red bell peppers', new Map(), CATS), 'Produce');
    a.equal(guessCategory('ground turkey', new Map(), CATS), 'Meat & Seafood');
    a.equal(guessCategory('frobnicator', new Map(), CATS), 'Other');
    a.equal(guessCategory('milk', new Map(), ['Produce', 'Misc']), 'Misc', 'falls back to the last category if there is no Other');
  }],
  ['adding a new item', (a) => {
    const p = planAdd([], { item: 'oat milk', qty: null, unit: '', category: 'Dairy & Eggs' });
    a.equal(p.action, 'add');
    a.equal(p.item.item, 'Oat milk');
    a.equal(p.item.manual, true);
  }],
  ['adding an item already on the list adds quantities with the same unit', (a) => {
    const list = [g('Chicken breasts', { qty: 1, unit: 'lb' })];
    const p = planAdd(list, { item: 'chicken breast', qty: 2, unit: 'lb' });
    a.equal(p.action, 'bump');
    a.equal(p.item.qty, 3);
    a.equal(p.item.id, list[0].id);
  }],
  ['different units or no amount: nothing to add', (a) => {
    a.equal(planAdd([g('Milk', { qty: 1, unit: 'gal' })], { item: 'milk', qty: 2, unit: 'cups' }).action, 'exists');
    a.equal(planAdd([g('Bananas')], { item: 'banana', qty: null }).action, 'exists');
    a.equal(planAdd([g('Bananas')], { item: 'banana', qty: 6, unit: '' }).item.qty, 6);
  }],
  ['a checked-off item comes back unchecked', (a) => {
    const p = planAdd([g('Eggs', { checked: true, checkedAt: '2026-12-19T10:00:00Z', qty: 12 })], { item: 'eggs', qty: null });
    a.equal(p.action, 'uncheck');
    a.equal(p.item.checked, false);
    a.equal(p.item.qty, null);
  }],
  ['groups follow the aisle order, A–Z inside', (a) => {
    const groups = groupByCategory([g('Yogurt', { category: 'Dairy & Eggs' }), g('Apples', { category: 'Produce' }), g('Butter', { category: 'Dairy & Eggs' }), g('Mystery', { category: 'Garage' })], CATS);
    a.deepEqual(groups.map((x) => x.category), ['Produce', 'Dairy & Eggs', 'Garage']);
    a.deepEqual(groups[1].items.map((x) => x.item), ['Butter', 'Yogurt']);
  }],
  ['quantities print cleanly', (a) => {
    a.equal(formatQty(2, 'lb'), '2 lb');
    a.equal(formatQty(1.5, ''), '1.5');
    a.equal(formatQty(null, ''), '');
  }],
  ['recurrence in words', (a) => {
    a.equal(describeRecurrence({ type: 'weekly', days: ['tue'] }), 'Every Tue');
    a.equal(describeRecurrence({ type: 'weekly', days: ['fri', 'mon'] }), 'Every Mon & Fri');
    a.equal(describeRecurrence({ type: 'weekly', days: ['sun', 'mon', 'wed'] }), 'Every Mon, Wed & Sun');
    a.equal(describeRecurrence({ type: 'interval', every: 3 }), 'Every 3 days');
    a.equal(describeRecurrence({ type: 'monthly', day: 1 }), 'Monthly on the 1st');
    a.equal(describeRecurrence({ type: 'monthly', day: 31 }), 'Monthly on the 31st (or last day)');
    a.equal(describeRecurrence({ type: 'daily' }), 'Every day');
    a.equal(ordinal(22), '22nd');
    a.equal(ordinal(13), '13th');
  }],
  ['friendly dates', (a) => {
    const today = '2026-12-19'; // Saturday
    a.equal(friendlyDate('2026-12-19', today), 'Today');
    a.equal(friendlyDate('2026-12-20', today), 'Tomorrow');
    a.equal(friendlyDate('2026-12-18', today), 'Yesterday');
    a.equal(friendlyDate('2026-12-22', today), 'Tuesday');
    a.equal(friendlyDate('2026-12-30', today), 'Dec 30');
    a.equal(friendlyDate('2027-01-05', today), 'Jan 5, 2027');
  }],
  ['reopening a chore makes it due again on the date it covered', (a) => {
    const base = { recurrence: { type: 'weekly', days: ['tue'] }, startDate: '2026-12-01', lastCompleted: '2026-12-15', completedFor: '2026-12-15' };
    const done = completeChore(base, '2026-12-22');
    a.equal(nextDue(done), '2026-12-29');
    a.equal(nextDue(reopenChore(done, '2026-12-22')), '2026-12-22');
    const plants = { recurrence: { type: 'interval', every: 3 }, startDate: '2026-12-01', lastCompleted: '2026-12-17', completedFor: '2026-12-17' };
    const watered = completeChore(plants, '2026-12-20');
    a.equal(nextDue(reopenChore(watered, '2026-12-20')), '2026-12-20');
    const daily = completeChore({ recurrence: { type: 'daily' }, startDate: '2026-12-01', lastCompleted: '2026-12-18', completedFor: '2026-12-18' }, '2026-12-19');
    a.equal(nextDue(reopenChore(daily, '2026-12-19')), '2026-12-19');
  }],
];
