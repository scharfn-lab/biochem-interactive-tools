// grocery.js — pure helpers for the shopping list: matching names, guessing the aisle,
// and deciding what "add X" does when X is already on the list. Shared by the Groceries
// screen, the staple chips and (in phase 3) the menu's "add ingredients".

/** Lowercase, single spaces, simple plural stripped: "Tomatoes " → "tomato". */
export function normalize(name) {
  return String(name).toLowerCase().trim().replace(/\s+/g, ' ')
    .replace(/(?<=\w\w)(oes|ies|es|s)$/, (m) => ({ oes: 'o', ies: 'y', es: 'e', s: '' }[m]))
    .replace(/(?<=\w\w)e$/, '');
}

export function sameItem(a, b) {
  return normalize(a) === normalize(b);
}

/** "2 lb", "3", "" (when qty is null). */
export function formatQty(qty, unit = '') {
  if (qty === null || qty === undefined) return unit || '';
  const n = Number.isInteger(qty) ? String(qty) : String(Math.round(qty * 100) / 100);
  return unit ? `${n} ${unit}` : n;
}

/** Capitalizes the first letter only: "oat milk" → "Oat milk". */
export function tidyName(name) {
  const s = String(name).trim().replace(/\s+/g, ' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// Keyword → aisle, for items never seen before. Multi-word phrases are checked first,
// then single words from the end of the name ("oat milk" is milk, not oats).
const PHRASES = {
  'paper towel': 'Household', 'toilet paper': 'Household', 'trash bag': 'Household', 'dish soap': 'Household',
  'ice cream': 'Frozen', 'sour cream': 'Dairy & Eggs', 'half and half': 'Dairy & Eggs', 'peanut butter': 'Pantry',
  'black pepper': 'Spices & Baking', 'baking soda': 'Spices & Baking', 'baking powder': 'Spices & Baking',
  'bell pepper': 'Produce', 'cream cheese': 'Dairy & Eggs', 'olive oil': 'Pantry', 'light bulb': 'Household',
};
const WORDS = {
  Produce: 'apple banana lettuce tomato onion garlic potato carrot spinach broccoli pepper avocado lemon lime berry strawberry blueberry raspberry grape orange cucumber celery mushroom cilantro parsley basil herb fruit salad kale zucchini squash corn pear peach melon watermelon cabbage ginger jalapeno scallion',
  'Dairy & Eggs': 'milk egg cheese butter yogurt cream creamer parmesan mozzarella cheddar',
  'Meat & Seafood': 'chicken beef pork turkey bacon sausage steak fish salmon shrimp tilapia ham meatball',
  Deli: 'deli salami prosciutto hummus',
  Bakery: 'bread bagel bun roll tortilla croissant muffin baguette pita',
  Frozen: 'frozen pizza waffle',
  Pantry: 'rice pasta spaghetti noodle cereal oat oatmeal coffee tea honey oil vinegar syrup granola quinoa',
  'Canned & Jarred': 'can canned soup bean sauce salsa marinara broth stock tuna pickle',
  'Spices & Baking': 'flour sugar salt spice cinnamon vanilla yeast mix',
  Snacks: 'chip cracker cookie pretzel popcorn nut almond bar',
  Beverages: 'soda juice water seltzer wine beer kombucha lemonade',
  Household: 'detergent sponge cleaner battery foil wrap napkin bleach',
  'Personal Care': 'shampoo conditioner soap toothpaste deodorant razor lotion floss toothbrush sunscreen',
  Pets: 'dog cat litter pet kibble',
};
const WORD_TO_CATEGORY = new Map();
for (const [cat, words] of Object.entries(WORDS)) for (const w of words.split(' ')) WORD_TO_CATEGORY.set(normalize(w), cat);

/**
 * Best aisle for a name: what it was filed under before (history), else a keyword guess,
 * else "Other". Only returns categories that exist in `categories` (when given).
 * @param {Map<string,string>} history normalized name → category
 */
export function guessCategory(name, history = new Map(), categories = null) {
  const ok = (c) => c && (!categories || categories.includes(c));
  const key = normalize(name);
  if (ok(history.get(key))) return history.get(key);
  const lower = String(name).toLowerCase();
  for (const [phrase, cat] of Object.entries(PHRASES)) if (lower.includes(phrase) && ok(cat)) return cat;
  const words = lower.split(/[^a-z]+/).filter(Boolean).reverse();
  for (const w of words) {
    const cat = WORD_TO_CATEGORY.get(normalize(w));
    if (ok(cat)) return cat;
  }
  return ok('Other') ? 'Other' : (categories?.at(-1) || 'Other');
}

/** name → category from everything the household has filed before. */
export function categoryHistory({ groceries = [], meals = [], staples = [] }) {
  const map = new Map();
  for (const m of meals) for (const ing of m.ingredients || []) map.set(normalize(ing.name), ing.category);
  for (const s of staples) map.set(normalize(s.item), s.category);
  for (const g of groceries) map.set(normalize(g.item), g.category); // the list itself wins
  return map;
}

/**
 * What adding `entry` ({ item, qty, unit, category }) to the list should do:
 *   { action: 'add', item }       new row
 *   { action: 'bump', item }      same item already unchecked: quantities added
 *   { action: 'uncheck', item }   same item was checked off: back on the list
 *   { action: 'exists', item }    already on the list and nothing to add
 * Returned items have no timestamps; the store adds them.
 */
export function planAdd(items, entry) {
  const existing = items.find((g) => sameItem(g.item, entry.item));
  const qty = entry.qty ?? null;
  const unit = entry.unit ?? '';
  if (!existing) {
    return {
      action: 'add',
      item: { item: tidyName(entry.item), qty, unit, category: entry.category, checked: false, checkedAt: null, manual: entry.manual ?? true, fromMeals: entry.fromMeals || [] },
    };
  }
  if (existing.checked) {
    return { action: 'uncheck', item: { ...existing, checked: false, checkedAt: null, qty, unit: qty === null ? existing.unit : unit, fromMeals: entry.fromMeals || [], manual: entry.manual ?? true } };
  }
  if (qty !== null && existing.qty !== null && (existing.unit || '') === unit) {
    return { action: 'bump', item: { ...existing, qty: Math.round((existing.qty + qty) * 100) / 100, manual: existing.manual || (entry.manual ?? true) } };
  }
  if (qty !== null && existing.qty === null) {
    return { action: 'bump', item: { ...existing, qty, unit } };
  }
  return { action: 'exists', item: existing };
}

/** Items in aisle order (settings.categories), unknown aisles last, A–Z inside each. */
export function groupByCategory(items, categories = []) {
  const order = (c) => { const i = categories.indexOf(c); return i < 0 ? 999 : i; };
  const groups = new Map();
  for (const it of items) {
    if (!groups.has(it.category)) groups.set(it.category, []);
    groups.get(it.category).push(it);
  }
  return [...groups.entries()]
    .sort((a, b) => order(a[0]) - order(b[0]) || a[0].localeCompare(b[0]))
    .map(([category, list]) => ({ category, items: list.sort((a, b) => a.item.localeCompare(b.item)) }));
}

export const UNITS = ['lb', 'oz', 'gal', 'box', 'bag', 'jar', 'can', 'pack', 'dozen', 'bunch', 'head', 'bottle', 'cups', 'clove', 'pkg'];
const UNIT_ALIASES = {
  lb: 'lb', lbs: 'lb', pound: 'lb', pounds: 'lb', oz: 'oz', ounce: 'oz', ounces: 'oz',
  gal: 'gal', gallon: 'gal', gallons: 'gal', box: 'box', boxes: 'box', bag: 'bag', bags: 'bag',
  jar: 'jar', jars: 'jar', can: 'can', cans: 'can', pack: 'pack', packs: 'pack', dozen: 'dozen',
  bunch: 'bunch', bunches: 'bunch', bottle: 'bottle', bottles: 'bottle', cup: 'cups', cups: 'cups',
  head: 'head', heads: 'head', clove: 'clove', cloves: 'clove', pkg: 'pkg', package: 'pkg', packages: 'pkg',
};

/**
 * Reads a typed entry: "2 lb chicken" → { qty: 2, unit: 'lb', item: 'chicken' },
 * "eggs x2" → { qty: 2, unit: '', item: 'eggs' }, "bananas" → { qty: null, unit: '', item: 'bananas' }.
 */
export function parseEntry(text) {
  let s = String(text).trim().replace(/\s+/g, ' ');
  let qty = null;
  let unit = '';
  const times = s.match(/^(.*?)\s*(?:x|×)\s*(\d+(?:\.\d+)?)$/i);
  if (times && times[1]) return { qty: Number(times[2]), unit: '', item: times[1] };
  const lead = s.match(/^(\d+(?:\.\d+)?|\d+\/\d+)\s+(.+)$/);
  if (lead) {
    const [num, den] = lead[1].split('/').map(Number);
    qty = den ? Math.round((num / den) * 100) / 100 : num;
    s = lead[2];
    const [first, ...rest] = s.split(' ');
    const u = UNIT_ALIASES[first.toLowerCase().replace(/\.$/, '')];
    if (u && rest.length) {
      unit = u;
      s = rest.join(' ').replace(/^of /i, '');
    }
  }
  return { qty, unit, item: s };
}
