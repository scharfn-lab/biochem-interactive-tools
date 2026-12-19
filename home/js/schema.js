// schema.js — pure helpers shared by every view: ids, timestamps, dates and chore recurrence.
// Nothing here touches the DOM or the network, so tests/ can run it in a browser or in Node.
//
// Dates: every "date" in the data files is a plain calendar day, "YYYY-MM-DD", in the
// household's time zone (America/New_York). Timestamps (createdAt, updatedAt) are full ISO
// strings in UTC. Date math below works on day numbers, so daylight saving never shifts a day.

export const TZ = 'America/New_York';

export const FILES = ['todos', 'chores', 'groceries', 'meals', 'menu', 'notes', 'countdowns', 'calendar', 'settings'];

const ID_PREFIX = {
  todos: 't', chores: 'c', groceries: 'g', meals: 'ml', notes: 'n', countdowns: 'cd',
};

/** A short random id such as "g_k3f9x2a". Ids never change once written. */
export function newId(file) {
  const prefix = ID_PREFIX[file] || 'x';
  const alphabet = 'abcdefghijkmnpqrstuvwxyz23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(7));
  let s = '';
  for (const b of bytes) s += alphabet[b % alphabet.length];
  return `${prefix}_${s}`;
}

export function nowISO() {
  return new Date().toISOString();
}

/** Today's date as "YYYY-MM-DD" in the household time zone (or the given instant's date). */
export function todayISO(at = new Date(), tz = TZ) {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);
}

/** Minutes past midnight in the household time zone, for night mode and greetings. */
export function minutesNow(at = new Date(), tz = TZ) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(at);
  const get = (t) => Number(parts.find((p) => p.type === t).value);
  return get('hour') * 60 + get('minute');
}

// ── Day arithmetic ───────────────────────────────────────────────────────────
// A "day number" counts days since 1970-01-01 using UTC, which has no DST.

export function dayNum(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86400000);
}

export function fromDayNum(n) {
  return new Date(n * 86400000).toISOString().slice(0, 10);
}

export function addDays(iso, days) {
  return fromDayNum(dayNum(iso) + days);
}

export function daysBetween(fromIso, toIso) {
  return dayNum(toIso) - dayNum(fromIso);
}

/** 0 = Sunday … 6 = Saturday, for a "YYYY-MM-DD" date. */
export function weekday(iso) {
  return (((dayNum(iso) + 4) % 7) + 7) % 7; // 1970-01-01 was a Thursday
}

export const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

export function daysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate(); // month is 1-12
}

export function ymd(year, month, day) {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** Monday of the week containing the date (weeks run Mon–Sun on the menu). */
export function mondayOf(iso) {
  return addDays(iso, -((weekday(iso) + 6) % 7));
}

// ── Chore recurrence ─────────────────────────────────────────────────────────
// A chore's `recurrence` is one of:
//   { "type": "daily" }
//   { "type": "weekly",   "days": ["tue", "fri"] }
//   { "type": "interval", "every": 3 }          every N days after it was last done
//   { "type": "monthly",  "day": 15 }           day 31 means the month's last day
// together with `startDate` (first due date), `lastCompleted` (the day someone tapped done)
// and `completedFor` (the due date that tap covered, so doing Tuesday's chore on Monday
// doesn't make it due again on Tuesday).

/** The next due date ("YYYY-MM-DD") for a chore. It may be in the past: then it's overdue. */
export function nextDue(chore) {
  const r = chore.recurrence || { type: 'daily' };
  const start = chore.startDate || chore.createdAt?.slice(0, 10) || todayISO();
  const done = [chore.lastCompleted, chore.completedFor].filter(Boolean).sort().pop();

  if (r.type === 'interval') {
    const every = Math.max(1, r.every | 0);
    return chore.lastCompleted ? maxDate(addDays(chore.lastCompleted, every), start) : start;
  }

  // The first candidate day is the day after the last covered completion, never before startDate.
  const from = done ? maxDate(addDays(done, 1), start) : start;

  if (r.type === 'weekly') {
    const days = new Set((r.days || []).map((d) => WEEKDAYS.indexOf(d)).filter((d) => d >= 0));
    if (days.size === 0) return from;
    let d = from;
    for (let i = 0; i < 7; i++, d = addDays(d, 1)) if (days.has(weekday(d))) return d;
    return from;
  }

  if (r.type === 'monthly') {
    const want = Math.min(31, Math.max(1, r.day | 0));
    let [y, m] = from.split('-').map(Number);
    for (let i = 0; i < 14; i++) {
      const candidate = ymd(y, m, Math.min(want, daysInMonth(y, m)));
      if (candidate >= from) return candidate;
      m += 1;
      if (m > 12) { m = 1; y += 1; }
    }
    return from;
  }

  return from; // daily
}

/**
 * The fields to write when someone completes a chore today.
 * Returns a new chore object; the caller stamps updatedAt.
 */
export function completeChore(chore, today = todayISO()) {
  const due = nextDue(chore);
  return {
    ...chore,
    lastCompleted: today,
    // Doing it early covers the upcoming due date; doing it late covers the overdue one.
    completedFor: due > today ? due : today,
  };
}

export function choreStatus(chore, today = todayISO()) {
  const due = nextDue(chore);
  if (due < today) return { due, state: 'overdue', days: daysBetween(due, today) };
  if (due === today) return { due, state: 'today', days: 0 };
  return { due, state: 'upcoming', days: daysBetween(today, due) };
}

function maxDate(a, b) {
  return a > b ? a : b;
}

// ── Small text helpers ───────────────────────────────────────────────────────

export function titleCase(s) {
  return String(s).replace(/\b\w/g, (c) => c.toUpperCase());
}

export function plural(n, word, many = `${word}s`) {
  return `${n} ${n === 1 ? word : many}`;
}
