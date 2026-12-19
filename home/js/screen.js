// screen.js — night mode (dim the screen between two times) and the wake lock (keep the
// laptop's screen from sleeping). Both follow settings.display and react to changes.

import { minutesNow } from './schema.js';

const LIFT_MS = 5 * 60 * 1000; // a tap during night mode brightens the screen this long

/** "22:00" → 1320. */
export function toMinutes(hhmm) {
  const [h, m] = String(hhmm || '0:0').split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

/** Is `minutes` inside the night window? Handles windows that cross midnight (22:00–06:00). */
export function inNight(nightMode, minutes) {
  if (!nightMode?.enabled) return false;
  const start = toMinutes(nightMode.start);
  const end = toMinutes(nightMode.end);
  if (start === end) return false;
  return start < end ? minutes >= start && minutes < end : minutes >= start || minutes < end;
}

let liftedUntil = 0;
let lock = null;

export function startScreen(store) {
  const apply = () => {
    const display = store.settings().display || {};
    const night = inNight(display.nightMode, minutesNow()) && Date.now() > liftedUntil;
    document.body.classList.toggle('night', night);
    document.documentElement.style.setProperty('--night-dim', String(display.nightMode?.dim ?? 0.55));
    syncWakeLock(display.wakeLock !== false);
  };
  // A tap while dimmed brightens the screen for a few minutes (the tap still works as normal).
  document.addEventListener('pointerdown', () => {
    if (!document.body.classList.contains('night')) return;
    liftedUntil = Date.now() + LIFT_MS;
    apply();
  }, { capture: true });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { lock = null; apply(); } });
  store.subscribe?.((files) => { if (!files || files.includes('settings')) apply(); });
  setInterval(apply, 30 * 1000);
  apply();
}

async function syncWakeLock(want) {
  if (!('wakeLock' in navigator)) return;
  try {
    if (want && !lock && document.visibilityState === 'visible') {
      lock = 'pending';
      lock = await navigator.wakeLock.request('screen');
      lock.addEventListener('release', () => { lock = null; });
    } else if (!want && lock && lock !== 'pending') {
      await lock.release();
      lock = null;
    }
  } catch {
    lock = null; // e.g. battery saver refused it; try again on the next check
  }
}
