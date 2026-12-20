// subscriptions.js — pure helpers for subscriptions.json (theme-park passes and streaming).
//
// An item: { id, name, kind: 'pass' | 'streaming', who, decision: 'renew' | 'cancel',
//            renews: 'YYYY-MM-DD' | null, price: number | null, period: 'month' | 'year',
//            priceEstimate: bool }
//   who      passes: a person id or 'both'; streaming: a person id or 'other'
// A missing renewal date shows as MISSING_DATE until someone picks one.

import { daysBetween } from '../../js/schema.js';

export const MISSING_DATE = '!Enter Renewal Date!';
export const REMIND_DAYS = 14;

export function perMonth(item) {
  if (item.price == null) return 0;
  return item.period === 'year' ? item.price / 12 : item.price;
}

/** { renew, cancel } monthly totals in dollars (only items with a price). */
export function totals(items) {
  const out = { renew: 0, cancel: 0 };
  for (const i of items) out[i.decision === 'cancel' ? 'cancel' : 'renew'] += perMonth(i);
  return out;
}

export function money(n) {
  return `$${n.toFixed(2)}`;
}

/** "$17.99/mo" or "$749/yr" (whole dollars stay whole). */
export function priceText(item) {
  if (item.price == null) return 'No price';
  const p = Number.isInteger(item.price) ? `$${item.price}` : money(item.price);
  return `${p}/${item.period === 'year' ? 'yr' : 'mo'}`;
}

/**
 * Reminders for the Home screen: items with a date in the next REMIND_DAYS days (or past
 * due), soonest first: [{ item, days, text }].
 */
export function reminders(items, today) {
  return items
    .filter((i) => i.renews)
    .map((i) => ({ item: i, days: daysBetween(today, i.renews) }))
    .filter((x) => x.days <= REMIND_DAYS)
    .sort((a, b) => a.days - b.days)
    .map((x) => ({ ...x, text: reminderText(x.item, x.days) }));
}

function reminderText(item, days) {
  const ago = -days;
  const when = days < 0 ? `renewal was ${ago} day${ago === 1 ? '' : 's'} ago` : `renews ${days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`}`;
  return item.decision === 'cancel' ? `Cancel ${item.name}: ${when}` : `${item.name} ${when}`;
}
