// views/home.js (draft v2) — the superscreen-style Today screen. It never scrolls.
//
//   ┌ clock + date + countdowns ┬ weather + next hours ┬ joke ⇄ daily summary ┐
//   ├ this week's dinners (Mon–Sun)                    ┬ shopping  ┬ to do    ┤
//   ├ evening activities (same 7 days, tap to change)  │ list      │ (+chores)┤
//   ├ today's schedule: one lane per person + Together ┼ a random album photo ┘

import { h, icon, sheet, fitList } from '../../../js/ui.js';
import { fillEmblem } from '../../../js/themes.js';
import { todayISO, longDate, shortWeekday, choreStatus, TZ, addDays, minutesNow, describeRecurrence, weekday, upcomingWeek } from '../../../js/schema.js';
import { timeLabel, clock as clockText } from '../../../js/calendar.js';
import { upcoming, daysText, calendarMarkers } from '../../../js/countdowns.js';
import * as weather from '../../../js/weather.js';
import { person } from '../../../js/people.js';
import { markDone } from '../../../js/views/chores.js';
import { complete, quickAdd } from '../../../js/views/todos.js';
import { toggle as toggleGrocery, clearChecked, openAddSheet } from '../../../js/views/groceries.js';
import { laneList, byLane, moveEvent, eventTiming, ownerOf } from '../lanes.js';
import { personBrief, weatherTip } from '../brief.js';
import { reminders } from '../subscriptions.js';
import { people as peopleOf } from '../../../js/people.js';
import { jokeFor } from '../jokes.js';
import { eveningFor, setEvening, detailLine, DAY_NAMES } from '../evenings.js';
import { sized } from './photos.js';

export const title = 'Home';
export const files = ['todos', 'chores', 'subscriptions', 'groceries', 'meals', 'menu', 'countdowns', 'calendar', 'settings', 'photos'];
const PHOTO_MS = 10 * 1000; // the Home photo changes this often, to a random one

const ROTATE_MS = 40 * 1000;     // joke ⇄ summary
const PAUSE_MS = 2 * 60 * 1000;  // after a tap, hold still this long
const ui = { spot: 'joke', open: false, pausedUntil: 0, who: 0 }; // survives re-renders

export function render(root, { store, navigate }) {
  const settings = store.settings();
  const today = todayISO();
  const cleanups = [];
  const use24 = Boolean(settings.display?.clock24h);
  const events = [...(store.doc('calendar').events || []), ...calendarMarkers(store.items('countdowns'), today, today)];

  root.classList.add('v2-home');
  root.append(
    clockBlock(store, settings, today, cleanups),
    weatherBlock(settings, cleanups),
    spotCard(store, settings, today, events, cleanups),
    h('div', { class: 'v2-left' },
      dinnersStrip(store, today, navigate),
      eveningsStrip(store, settings, today)),
    h('div', { class: 'v2-lists' },
      shoppingCard(store, cleanups),
      todoCard(store, settings, today, cleanups, navigate)),
    lanesBlock(store, settings, today, events, use24, cleanups, navigate),
    photoTile(store, cleanups));
  return () => cleanups.forEach((fn) => fn());
}

// ── Top row ─────────────────────────────────────────────────────────────────

function clockBlock(store, settings, today, cleanups) {
  const time = h('div', { class: 't-time' });
  const date = h('div', { class: 't-date' });
  const tick = () => {
    const use24 = settings.display?.clock24h;
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit', hourCycle: use24 ? 'h23' : 'h12' }).formatToParts(new Date());
    const hm = parts.filter((p) => p.type !== 'dayPeriod').map((p) => p.value).join('').trim();
    const period = parts.find((p) => p.type === 'dayPeriod')?.value;
    time.replaceChildren(hm, period ? h('sup', {}, period) : null);
    const iso = todayISO();
    const long = longDate(iso); // "Sunday, December 20"
    const [wd, rest] = long.split(', ');
    date.replaceChildren(h('b', {}, wd), h('span', { class: 'serif' }, rest));
  };
  tick();
  const timer = setInterval(tick, 1000);
  cleanups.push(() => clearInterval(timer));

  // Under the date: the next trip/event (or holiday) and the next birthday/anniversary.
  const next = upcoming(store.items('countdowns'), today);
  const eventish = next.find((x) => x.cd.kind === 'event') || next.find((x) => x.cd.kind === 'holiday');
  const personal = next.find((x) => x.cd.kind === 'birthday' || x.cd.kind === 'anniversary');
  const pills = [eventish, personal].filter(Boolean).sort((a, b) => a.days - b.days).map(({ cd, days }) =>
    h('span', { class: `t-count${days === 0 ? ' is-today' : ''}` }, h('span', { 'aria-hidden': 'true' }, cd.emoji || '📅'), ' ', cd.name, ' ',
      days === 0 ? 'today!' : days === 1 ? 'tomorrow' : `in ${daysText(days)}`));

  const emblem = h('div', { class: 'theme-emblem t-emblem', 'data-theme-emblem': '', 'aria-hidden': 'true' });
  fillEmblem(emblem);
  return h('section', { class: 'v2-top t-clock', 'aria-label': 'Time and date' },
    h('div', { class: 't-row' }, time, emblem),
    date,
    pills.length ? h('div', { class: 't-counts' }, pills) : null);
}

function weatherBlock(settings, cleanups) {
  const place = settings.weather;
  const box = h('section', { class: 'v2-top t-wx', 'aria-label': 'Weather' });
  const draw = (entry) => {
    if (!entry?.data) {
      box.replaceChildren(h('p', { class: 'v2-empty' }, place?.latitude ? 'Loading the forecast…' : 'Set a town for the weather in settings.json.'));
      return;
    }
    const w = entry.data;
    const now = weather.describe(w.code, w.isDay);
    const t = w.days[0];
    const hourNow = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, hour: '2-digit', hourCycle: 'h23' }).format(new Date());
    const nowKey = `${todayISO()}T${hourNow}:00`;
    const hours = (w.hours || []).filter((x) => x.time >= nowKey).slice(0, 8);
    const old = weather.isStale(entry)
      ? h('span', { class: 'wx-old' }, `as of ${new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit', weekday: 'short' }).format(entry.fetchedAt)}`)
      : null;
    box.replaceChildren(
      h('div', { class: 'wx-now' },
        h('span', { class: 'wx-icon', 'aria-hidden': 'true' }, now.emoji),
        h('span', { class: 'wx-temp' }, `${w.temp}°`),
        h('span', { class: 'wx-meta' },
          h('b', {}, now.label),
          h('span', {}, t ? `H ${t.high}° · L ${t.low}° · feels ${w.feels}°` : `feels ${w.feels}°`),
          old)),
      h('div', { class: 'wx-tip serif' }, (t && weatherTip(t)) || `${now.label}, ${w.wind} mph wind.`),
      hours.length
        ? h('ol', { class: 'wx-hours', 'aria-label': 'Next hours' }, hours.map((x, i) => {
          const d = weather.describe(x.code, x.isDay);
          const label = i === 0 ? 'Now' : clockText(x.time.slice(11, 16)).replace(':00', '').replace(' AM', 'a').replace(' PM', 'p');
          return h('li', { 'aria-label': `${label}: ${d.label}, ${x.temp}°${x.rain ? `, ${x.rain}% rain` : ''}` },
            h('span', { class: 'lbl' }, label),
            h('span', { class: 'ic', 'aria-hidden': 'true' }, d.emoji),
            h('span', { class: 'tp' }, `${x.temp}°`),
            h('span', { class: 'pop' }, x.rain >= 20 ? `${x.rain}%` : ''));
        }))
        : null);
  };
  const entry = weather.cached();
  draw(entry);
  // A forecast cached by the old layout has no hourly part: fetch a fresh one at once.
  const update = (force) => weather.refresh(place, { force }).then(draw);
  update(Boolean(entry && !entry.data?.hours));
  const timer = setInterval(() => update(false), weather.REFRESH_MS);
  cleanups.push(() => clearInterval(timer));
  return box;
}

// Joke of the day and the daily summary share the top-right corner and take turns.
function spotCard(store, settings, today, events, cleanups) {
  const host = h('div', { class: 'v2-spot' });
  const tap = (fn) => () => { ui.pausedUntil = Date.now() + PAUSE_MS; fn(); draw(); };
  const draw = () => {
    const [q, a] = jokeFor(today);
    const dots = h('span', { class: 'spot-dots', 'aria-hidden': 'true' },
      h('i', { class: ui.spot === 'joke' ? 'on' : '' }), h('i', { class: ui.spot === 'brief' ? 'on' : '' }));
    const swap = h('button', {
      class: 'spot-swap', type: 'button', 'aria-label': ui.spot === 'joke' ? 'Show the daily summary' : 'Show the joke of the day',
      onclick: (e) => { e.stopPropagation(); tap(() => { ui.spot = ui.spot === 'joke' ? 'brief' : 'joke'; })(); },
    }, dots);
    if (ui.spot === 'joke') {
      host.replaceChildren(h('button', {
        class: `spot spot-joke${ui.open ? ' open' : ''}`, type: 'button', 'aria-expanded': String(ui.open),
        onclick: tap(() => { ui.open = !ui.open; }),
      },
      h('span', { class: 'label' }, 'Chemistry joke of the day'),
      h('span', { class: 'joke-q serif' }, q),
      h('span', { class: 'joke-a' }, ui.open ? a : 'Tap for the answer'),
      h('span', { class: 'joke-emoji', 'aria-hidden': 'true' }, '🧪')), swap);
    } else {
      const ps = peopleOf(settings);
      const p = ps[ui.who % Math.max(1, ps.length)];
      const b = summary(store, settings, today, events, p);
      const other = ps.length > 1 ? ps[(ui.who + 1) % ps.length] : null;
      host.replaceChildren(h('button', {
        class: 'spot spot-brief', type: 'button', style: p ? `--who:${p.color}` : '',
        'aria-label': other ? `${b.title}. Tap for ${other.name}’s day.` : b.title,
        onclick: other ? tap(() => { ui.who = (ui.who + 1) % ps.length; }) : undefined,
      },
      h('span', { class: 'label' }, 'Today in brief', other ? h('span', { class: 'brief-next' }, ` · tap for ${other.name}`) : null),
      h('span', { class: 'brief-title serif' }, b.title),
      h('span', { class: 'brief-lines' }, b.sections.map((s) => h('span', {}, h('b', {}, `${s.label}: `), s.text)))), swap);
    }
  };
  draw();
  const timer = setInterval(() => {
    if (Date.now() < ui.pausedUntil) return;
    ui.spot = ui.spot === 'joke' ? 'brief' : 'joke';
    draw();
  }, ROTATE_MS);
  cleanups.push(() => clearInterval(timer));
  return host;
}

function summary(store, settings, today, events, p) {
  const lanes = byLane(events, settings, today);
  const mine = p ? lanes[p.id] || [] : [];
  const together = (lanes.both || []).map((e) => (e.source === 'countdown' ? e : { ...e, shared: true }));
  const forecast = weather.cached()?.data;
  return personBrief({
    name: p?.name || 'Your',
    events: [...mine, ...together],
    dinner: dinnerOn(store, today),
    weather: forecast?.days?.[0] ? { ...forecast.days[0], code: forecast.days[0].code } : null,
    use24: Boolean(settings.display?.clock24h),
  });
}

// ── This week's dinners ─────────────────────────────────────────────────────

function dinnerOn(store, date) {
  const slot = store.items('menu').find((d) => d.id === date)?.dinner;
  if (!slot) return null;
  if (slot.meal) return store.items('meals').find((m) => m.id === slot.meal)?.name || slot.text || null;
  return slot.text || null;
}

function dinnersStrip(store, today, navigate) {
  const days = upcomingWeek(today); // Mon → Sun, each the next one to come (today counts)
  return h('section', { class: 'v2-dinners', 'aria-label': 'Dinners this week' },
    h('div', { class: 'g-head' }, h('span', { class: 'label' }, 'Dinners this week'),
      h('a', { class: 'g-link', href: '#/food' }, 'Menu & shopping ›')),
    h('ol', { class: 'dn-days' }, days.map((date) => {
      const name = dinnerOn(store, date);
      const isToday = date === today;
      return h('li', {}, h('button', {
        class: `dn-day${isToday ? ' is-today' : ''}`, type: 'button',
        'aria-label': `${shortWeekday(date)}: ${name || 'nothing planned'}. Open the menu.`,
        onclick: () => navigate('food'),
      },
      dayLabel(date, isToday),
      h('span', { class: `dn-meal${name ? ' serif' : ' none'}` }, name || 'Plan it')));
    })));
}

/** "Tonight", or the weekday with its date ("Mon 28"), since a box may be next week's. */
function dayLabel(date, isToday) {
  return h('span', { class: 'dn-wd' }, isToday ? 'Tonight' : [shortWeekday(date), h('span', { class: 'dn-date' }, String(Number(date.slice(8))))]);
}

// ── Evening activities ──────────────────────────────────────────────────────
// Same seven days as the dinners. Each box shows that night's plan (settings.evenings);
// tapping one opens a window to change it for that night, or for every week from then on.

function eveningsStrip(store, settings, today) {
  const days = upcomingWeek(today);
  return h('section', { class: 'v2-dinners v2-evenings', 'aria-label': 'Evening activities' },
    h('div', { class: 'g-head' }, h('span', { class: 'label' }, 'Evening activities')),
    h('ol', { class: 'dn-days' }, days.map((date) => {
      const { entry } = eveningFor(settings.evenings, date);
      const line = detailLine(entry);
      const isToday = date === today;
      return h('li', {}, h('button', {
        class: `dn-day ev-day${isToday ? ' is-today' : ''}`, type: 'button',
        'aria-label': `${DAY_NAMES[weekday(date)]} evening: ${entry ? `${entry.title}${line.text && !line.hint ? `, ${line.text}` : ''}` : 'to be decided'}. Tap to change.`,
        onclick: () => editEvening(store, date, today),
      },
      dayLabel(date, isToday),
      h('span', { class: `dn-meal${entry ? ' serif' : ' none'}` }, entry ? entry.title : 'TBD'),
      line.text ? h('span', { class: `ev-detail${line.hint ? ' hint' : ''}` }, line.text) : null));
    })));
}

/** The window for one evening: activity, details, and "every <weekday> from now on". */
export function editEvening(store, date, today = todayISO()) {
  const evenings = store.settings().evenings || {};
  const { entry } = eveningFor(evenings, date);
  const dayName = DAY_NAMES[weekday(date)];
  const title = h('input', { class: 'input', type: 'text', value: entry?.title || '', placeholder: 'e.g. Movie night', 'aria-label': 'Activity', autocomplete: 'off', enterkeyhint: 'next' });
  const detail = h('input', { class: 'input', type: 'text', value: entry?.detail || '', placeholder: entry?.prompt || 'Details (optional)', 'aria-label': 'Details', autocomplete: 'off', enterkeyhint: 'done' });
  const repeat = h('input', { type: 'checkbox', 'aria-label': `Use this every ${dayName} from now on` });
  // One-tap activity names: every weekday's usual plan, plus what's planned this week.
  const known = new Set(Object.values(evenings.weekly || {}).map((e) => e.title));
  for (const e of Object.values(evenings.dates || {})) if (e) known.add(e.title);
  const save = (close, next) => {
    const value = next === undefined
      ? (title.value.trim() ? { title: title.value, detail: detail.value, prompt: entry?.prompt } : null)
      : next;
    close();
    store.setSetting('evenings', setEvening(store.settings().evenings, date, value, { repeat: repeat.checked, today }),
      { verb: repeat.checked ? 'planned every' : 'planned', name: `${dayName.toLowerCase()} evening` });
  };
  return sheet((close) => [
    h('h2', {}, `${date === today ? 'Tonight' : dayName} · ${longDate(date).replace(/^\w+, /, '')}`),
    h('label', { class: 'field' }, h('span', {}, 'Activity'), title),
    known.size ? h('div', { class: 'chips', role: 'group', 'aria-label': 'Usual activities' }, [...known].sort().map((t) => h('button', {
      class: 'chip', type: 'button', onclick: () => {
        title.value = t;
        const usual = Object.values(evenings.weekly || {}).find((e) => e.title === t);
        if (usual?.prompt && !detail.value) detail.placeholder = usual.prompt;
      },
    }, t))) : null,
    h('label', { class: 'field' }, h('span', {}, 'Details'), detail),
    h('label', { class: 'ev-repeat' }, repeat, h('span', {}, `Use this every ${dayName} from now on`)),
    h('div', { class: 'sheet-actions' },
      h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => save(close, null) }, 'Make it TBD'),
      h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => close() }, 'Cancel'),
      h('button', { class: 'btn', type: 'button', onclick: () => save(close) }, 'Save')),
  ], { label: `${dayName} evening` });
}

// ── A photo from the album ──────────────────────────────────────────────────
// Just the picture: every PHOTO_MS it fades to a random other photo (tap for another now).

/** Pure: a random index in [0, n) that isn't `current` (when there's a choice). */
export function randomOther(n, current, rand = Math.random) {
  if (n <= 1) return 0;
  const i = Math.floor(rand() * (n - 1));
  return i >= current ? i + 1 : i;
}

function photoTile(store, cleanups) {
  const items = store.doc('photos')?.items || [];
  if (!items.length) {
    return h('section', { class: 'v2-photo is-empty', 'aria-label': 'Photo' },
      h('p', { class: 'v2-empty' }, 'Photos from your shared album appear here.'));
  }
  const layers = [0, 1].map(() => h('img', { class: 'ph-layer', alt: '', referrerpolicy: 'no-referrer', decoding: 'async' }));
  let front = 0;
  let index = -1;
  const show = () => {
    index = randomOther(items.length, index < 0 ? -1 : index);
    const next = layers[1 - front];
    next.onload = () => {
      next.classList.add('on');
      layers[front].classList.remove('on');
      front = 1 - front;
    };
    next.src = sized(items[index].url, 1000, 700);
  };
  // The whole panel is a "show another" button; the corner button opens the Photos tab.
  const tile = h('section', { class: 'v2-photo', 'aria-label': 'Photo from the album' },
    layers,
    h('button', { class: 'ph-tap', type: 'button', 'aria-label': 'Show another photo', onclick: () => { show(); restart(); } }),
    h('a', { class: 'ph-open', href: '#/photos', 'aria-label': 'Open the Photos tab' }, icon('photo')));
  let timer;
  const restart = () => { clearInterval(timer); if (items.length > 1) timer = setInterval(show, PHOTO_MS); };
  show();
  restart();
  cleanups.push(() => clearInterval(timer));
  return tile;
}

// ── Today's schedule, one lane per person ───────────────────────────────────

function lanesBlock(store, settings, today, events, use24, cleanups, navigate) {
  const lanes = laneList(settings);
  const grouped = byLane(events, settings, today);
  const hhmm = () => {
    const m = minutesNow();
    return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  };
  const now = hhmm();
  const cal = store.doc('calendar');
  const cols = lanes.map((l) => {
    const list = h('div', { class: 'c-list' }, grouped[l.id].map((e) => {
      const timing = eventTiming(e, today, now);
      const marker = e.source === 'countdown';
      return h('button', {
        class: `c-row c-${timing}${e.allDay ? ' c-all' : ''}`, type: 'button',
        'aria-label': `${timeLabel(e, today, use24)}: ${e.title}.${marker ? '' : ' Tap to change whose this is.'}`,
        onclick: marker ? undefined : () => pickLane(store, settings, e, cal.events || []),
      },
      e.allDay ? null : h('span', { class: 'c-time' }, timeLabel(e, today, use24)),
      h('span', { class: 'c-title' }, e.title));
    }));
    const more = h('div', { class: 'c-more' });
    if (grouped[l.id].length) cleanups.push(fitList(list, more, (n) => (n ? `+${n} more` : '')));
    return h('div', { class: 'c-col', style: `--c:${l.color}` },
      h('div', { class: 'c-head' }, h('span', { class: 'avatar', 'aria-hidden': 'true' }, l.id === 'both' ? '♥' : initials(l.name)), h('span', { class: 'c-name' }, l.name)),
      grouped[l.id].length ? list : h('p', { class: 'c-empty' }, l.id === 'both' ? 'Nothing together today.' : 'Free day.'),
      more);
  });
  return h('section', { class: 'v2-lanes', 'aria-label': 'Today’s schedule' },
    h('div', { class: 'g-head' }, h('span', { class: 'label' }, 'Today'),
      h('button', { class: 'g-link', type: 'button', onclick: () => navigate('calendar') }, 'See the week ›')),
    cal.generatedAt || events.length
      ? h('div', { class: 'c-cols', style: `--cols:${lanes.length}` }, cols)
      : h('p', { class: 'v2-empty' }, 'Your calendar appears here once it’s connected.'));
}

/** "Whose is this?" Tapping a lane remembers the choice for that event (settings.laneOverrides). */
export function pickLane(store, settings, e, allEvents) {
  const current = ownerOf(e, settings);
  return sheet((close) => [
    h('h2', {}, e.title),
    h('p', { class: 'muted' }, 'Whose column should this be in? It stays there each time it comes up.'),
    h('div', { class: 'chips lane-pick' }, laneList(settings).map((l) => h('button', {
      class: 'chip', type: 'button', 'aria-pressed': String(l.id === current), style: `--c:${l.color}`,
      onclick: () => {
        close();
        if (l.id !== current) store.setSetting('laneOverrides', moveEvent(store.settings(), e, l.id, allEvents), { verb: 'moved', name: `${e.title} to ${l.name}` });
      },
    }, l.name))),
    h('div', { class: 'sheet-actions' }, h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => close() }, 'Cancel')),
  ], { label: 'Whose event' });
}

// ── Right column: shopping, to do ───────────────────────────────────────────

function shoppingCard(store, cleanups) {
  const items = store.items('groceries');
  const open = items.filter((g) => !g.checked);
  const checked = items.filter((g) => g.checked);
  const list = h('ul', { class: 'v2-items two' }, [...open, ...checked].map((g) => h('li', {}, h('button', {
    class: `v2-item${g.checked ? ' done' : ''}`, type: 'button', 'aria-pressed': String(Boolean(g.checked)),
    onclick: () => toggleGrocery(store, g),
  }, h('span', { class: 'ring', 'aria-hidden': 'true' }, icon('check')), h('span', { class: 'v2-item-t' }, g.item)))));
  const more = h('div', { class: 'c-more' });
  if (items.length) cleanups.push(fitList(list, more, (n) => (n ? `+${n} more on the list` : '')));
  return h('section', { class: 'v2-card', 'aria-label': 'Shopping list' },
    h('div', { class: 'card-head' },
      h('a', { class: 'label', href: '#/food' }, 'Shopping', h('span', { class: 'count' }, String(open.length))),
      h('span', { class: 'card-acts' },
        checked.length ? h('button', { class: 'clear-btn', type: 'button', onclick: () => clearChecked(store, checked) }, `Clear ${checked.length}`, icon('check')) : null,
        h('button', { class: 'add-btn', type: 'button', 'aria-label': 'Add to the shopping list', onclick: () => openAddSheet(store) }, icon('plus')))),
    items.length ? list : h('p', { class: 'v2-empty' }, 'The list is empty.'),
    more);
}

function todoCard(store, settings, today, cleanups, navigate) {
  const pri = { high: 0, normal: 1, low: 2 };
  const todos = store.items('todos').filter((t) => !t.done)
    .sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999') || (pri[a.priority] ?? 1) - (pri[b.priority] ?? 1))
    .map((t) => ({ kind: 'todo', t, sort: t.due || '9999' }));
  const chores = store.items('chores')
    .map((c) => ({ c, s: choreStatus(c, today) }))
    .filter(({ c, s }) => c.lastCompleted !== today && s.state !== 'upcoming')
    .map(({ c, s }) => ({ kind: 'chore', c, s, sort: s.due }));
  const subs = reminders(store.items('subscriptions'), today).map((r) => ({ kind: 'sub', r, sort: r.item.renews }));
  const rows = [...subs, ...chores, ...todos].sort((a, b) => a.sort.localeCompare(b.sort));
  const list = h('ul', { class: 'v2-items' }, rows.map((r) => {
    if (r.kind === 'sub') {
      return h('li', {}, h('button', {
        class: `v2-item${r.r.days < 0 ? ' late' : ''}`, type: 'button', onclick: () => navigate('subscriptions'),
        'aria-label': `${r.r.text}. Open subscriptions.`,
      }, h('span', { class: 'v2-item-ic', 'aria-hidden': 'true' }, r.r.item.decision === 'cancel' ? '✂️' : '🎟️'),
      h('span', { class: 'v2-item-t' }, r.r.text)));
    }
    if (r.kind === 'chore') {
      const who = person(settings, r.c.assignee);
      return h('li', {}, h('button', {
        class: `v2-item${r.s.state === 'overdue' ? ' late' : ''}`, type: 'button', style: `--who:${who.color}`,
        'aria-label': `Done: ${r.c.title} (repeats ${describeRecurrence(r.c.recurrence)})`,
        onclick: () => markDone(store, settings, r.c, today),
      }, h('span', { class: 'ring', 'aria-hidden': 'true' }, icon('check')),
      h('span', { class: 'v2-item-t' }, r.c.title),
      h('span', { class: 'v2-item-sub' }, icon('repeat'), r.s.state === 'overdue' ? 'late' : who.name)));
    }
    const who = person(settings, r.t.assignee);
    const late = r.t.due && r.t.due < today;
    return h('li', {}, h('button', {
      class: `v2-item${late ? ' late' : ''}`, type: 'button', style: `--who:${who.color}`,
      'aria-label': `Complete ${r.t.title}`, onclick: () => complete(store, r.t),
    }, h('span', { class: 'ring', 'aria-hidden': 'true' }, icon('check')),
    h('span', { class: 'v2-item-t' }, r.t.priority === 'high' ? '❗ ' : '', r.t.title),
    h('span', { class: 'v2-item-sub' }, r.t.due === today ? 'today' : late ? 'late' : who.name)));
  }));
  const more = h('div', { class: 'c-more' });
  if (rows.length) cleanups.push(fitList(list, more, (n) => (n ? `+${n} more` : '')));
  const add = () => sheet((close) => [
    h('h2', {}, 'Add a to-do'),
    quickAdd(store, settings, store.items('todos'), today),
    h('div', { class: 'sheet-actions' },
      h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => { close(); navigate('todo'); } }, 'Repeating chores…'),
      h('button', { class: 'btn', type: 'button', onclick: () => close() }, 'Done')),
  ], { label: 'Add a to-do' });
  return h('section', { class: 'v2-card', 'aria-label': 'To do' },
    h('div', { class: 'card-head' },
      h('a', { class: 'label', href: '#/todo' }, 'To do', h('span', { class: 'count' }, String(rows.length))),
      h('button', { class: 'add-btn', type: 'button', 'aria-label': 'Add a to-do', onclick: add }, icon('plus'))),
    rows.length ? list : h('p', { class: 'v2-empty' }, 'Nothing to do. Nice!'),
    more);
}

/** "N" for one-word names, "PA" for "Person A". */
function initials(name) {
  const words = name.trim().split(/\s+/);
  return (words.length > 1 ? words.slice(0, 2).map((w) => w[0]) : [words[0][0]]).join('').toUpperCase();
}
