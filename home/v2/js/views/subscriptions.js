// views/subscriptions.js (draft v2) — theme-park passes and streaming services. Whose it is,
// renew or cancel, the renewal date and the price are all set with taps (the date with the
// device's date picker). Missing dates show "!Enter Renewal Date!" in red.

import { h, icon, sheet, segmented, stepper } from '../../../js/ui.js';
import { todayISO, friendlyDate } from '../../../js/schema.js';
import { people } from '../../../js/people.js';
import { MISSING_DATE, REMIND_DAYS, totals, money, priceText } from '../subscriptions.js';
import { daysBetween } from '../../../js/schema.js';

export const title = 'Subscriptions';
export const files = ['subscriptions'];

export function render(root, { store }) {
  const settings = store.settings();
  const today = todayISO();
  const items = store.items('subscriptions');
  const t = totals(items);
  const missing = items.filter((i) => !i.renews).length;

  root.classList.add('v2-subs');
  root.append(h('div', { class: 'sb-summary' },
    h('div', {}, h('span', { class: 'label' }, 'Renewing'), h('b', {}, `${money(t.renew)}`), h('span', {}, ' a month')),
    h('div', {}, h('span', { class: 'label' }, 'Marked cancel'), h('b', {}, `${money(t.cancel)}`), h('span', {}, ' a month saved')),
    missing ? h('div', { class: 'sb-missing' }, `${missing} renewal date${missing === 1 ? '' : 's'} to enter`) : null,
    items.some((i) => i.priceEstimate) ? h('div', { class: 'muted' }, 'Prices marked “estimate” are typical list prices. Tap a price to correct it.') : null));

  // Passes on the left, Streaming on the right, so everything fits on one screen.
  if (items.length) {
    root.append(h('div', { class: 'sb-cols' }, [['pass', 'Passes'], ['streaming', 'Streaming']].map(([kind, label]) => {
      const list = items.filter((i) => i.kind === kind).sort((a, b) => a.name.localeCompare(b.name));
      return h('section', { class: 'sb-col', 'aria-label': label },
        h('h2', { class: 'section-title' }, label, h('span', {}, String(list.length))),
        list.length ? h('ul', { class: 'rows sb-rows' }, list.map((i) => row(store, settings, i, today))) : h('p', { class: 'muted' }, 'None yet.'));
    })));
  }
  if (!items.length) root.append(h('p', { class: 'empty card' }, 'No subscriptions yet. Ask Claude on your phone to add one.'));
}

function whoOptions(settings, kind) {
  const ps = people(settings).map((p) => ({ value: p.id, label: p.name, color: p.color }));
  return kind === 'pass' ? [...ps, { value: 'both', label: 'Both' }] : [...ps, { value: 'other', label: 'Other' }];
}

function row(store, settings, i, today) {
  const save = (patch, verb) => store.put('subscriptions', { ...i, ...patch }, { verb, name: i.name.toLowerCase() });
  const days = i.renews ? daysBetween(today, i.renews) : null;
  const soon = days != null && days <= REMIND_DAYS;
  // The date picker sits invisibly over the date label, so one tap opens the device's picker.
  const picker = h('input', {
      type: 'date', value: i.renews || '', 'aria-label': `Renewal date for ${i.name}`,
      onchange: (e) => save({ renews: e.target.value || null }, 'set renewal for'),
    });
  const date = h('label', {
    class: `sb-date${i.renews ? '' : ' missing'}${soon ? ' soon' : ''}`,
    onclick: (e) => { e.preventDefault(); try { picker.showPicker(); } catch { picker.focus(); } },
  },
  h('span', {}, i.renews ? `Renews ${friendlyDate(i.renews, today)}` : MISSING_DATE),
  picker);
  const small = (el) => { el.classList.add('sb-seg'); return el; };
  // Left: name with the price beside it, whose underneath. Right: the date, renew/cancel underneath.
  return h('li', { class: `row sb-row${i.decision === 'cancel' ? ' is-cancel' : ''}` },
    h('div', { class: 'sb-name' },
      h('div', { class: 'sb-line' },
        h('span', { class: 'row-title' }, i.name),
        h('button', { class: 'sb-price', type: 'button', 'aria-label': `Price of ${i.name}: ${priceText(i)}${i.priceEstimate ? ', estimate' : ''}`, onclick: () => editPrice(store, i) },
          priceText(i), i.priceEstimate ? h('small', {}, ' estimate') : null, icon('edit'))),
      small(segmented({ label: `Whose ${i.name}`, value: i.who, options: whoOptions(settings, i.kind), onChange: (v) => save({ who: v }, 'set owner of') }))),
    h('div', { class: 'sb-side' },
      date,
      small(segmented({
        label: `Renew or cancel ${i.name}`, value: i.decision,
        options: [{ value: 'renew', label: 'Renew' }, { value: 'cancel', label: 'Cancel' }],
        onChange: (v) => save({ decision: v }, v === 'cancel' ? 'marked cancel' : 'marked renew'),
      }))));
}

function editPrice(store, i) {
  const draft = { price: i.price ?? 0, period: i.period || 'month' };
  const dollars = Math.floor(draft.price); const cents = Math.round((draft.price - dollars) * 100);
  const parts = { dollars, cents };
  return sheet((close) => [
    h('h2', {}, `${i.name} price`),
    h('div', { class: 'field' }, h('span', {}, 'Dollars'), stepper({ value: parts.dollars, min: 0, max: 2000, label: 'dollars', format: (v) => `$${v}`, onChange: (v) => { parts.dollars = v; } })),
    h('div', { class: 'field' }, h('span', {}, 'Cents'), stepper({ value: parts.cents, min: 0, max: 99, label: 'cents', format: (v) => `.${String(v).padStart(2, '0')}`, onChange: (v) => { parts.cents = v; } })),
    h('div', { class: 'field' }, h('span', {}, 'Billed'), segmented({
      label: 'Billed', value: draft.period, options: [{ value: 'month', label: 'Monthly' }, { value: 'year', label: 'Yearly' }],
      onChange: (v) => { draft.period = v; },
    })),
    h('div', { class: 'sheet-actions' },
      h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => close() }, 'Cancel'),
      h('button', {
        class: 'btn', type: 'button',
        onclick: () => {
          close();
          const price = Math.round((parts.dollars + parts.cents / 100) * 100) / 100;
          store.put('subscriptions', { ...i, price, period: draft.period, priceEstimate: false }, { verb: 'set price of', name: i.name.toLowerCase() });
        },
      }, 'Save')),
  ], { label: `${i.name} price` });
}
