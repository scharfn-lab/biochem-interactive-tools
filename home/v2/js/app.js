// app.js (draft v2) — the same data, sync and screens as ../js, in a superscreen-style
// layout: a left rail of six tabs, and one 1920×1080 stage zoomed to fit the screen.
//
// Tabs: Home, Calendar, To Do, Projects and Subscriptions are this draft's own views (./views); Food, Notes and
// Settings reuse the main dashboard's views unchanged.

import { store } from '../../js/store.js';
import { h, toast, keepFocusedFieldVisible } from '../../js/ui.js';
import { startThemes } from '../../js/themes.js';
import { startScreen } from '../../js/screen.js';

const VIEWS = {
  home: () => import('./views/home.js'),
  calendar: () => import('./views/calendar.js'),
  todo: () => import('./views/todo.js'),
  food: () => import('../../js/views/menu.js'),
  projects: () => import('./views/projects.js'),
  subscriptions: () => import('./views/subscriptions.js'),
  notes: () => import('../../js/views/notes.js'),
  photos: () => import('./views/photos.js'),
  settings: () => import('../../js/views/settings.js'),
};
// Names the shared views (and old links) use for tabs that moved or merged.
const ALIASES = { todos: 'todo', chores: 'todo', menu: 'food', groceries: 'food', subs: 'subscriptions' };
const TITLES = { food: 'Food' };
const DEFAULT_VIEW = 'home';
const STAGE = { w: 1920, h: 1080 };

const viewRoot = document.getElementById('view');
let current = { name: null, module: null, cleanup: null, dirty: false };

// ── Scale the 1920×1080 stage to the window ─────────────────────────────────

function fit() {
  const s = Math.min(innerWidth / STAGE.w, innerHeight / STAGE.h);
  document.documentElement.style.setProperty('--ui-scale', String(Math.round(s * 1000) / 1000));
}
addEventListener('resize', fit);
fit();

// ── Router ──────────────────────────────────────────────────────────────────

function routeName() {
  const raw = location.hash.replace(/^#\/?/, '').split('/')[0];
  const name = ALIASES[raw] || raw;
  return VIEWS[name] ? name : DEFAULT_VIEW;
}

async function showView(name) {
  if (store.mode === 'none' && name !== 'settings') {
    location.replace('#/settings');
    return;
  }
  const module = await VIEWS[name]();
  current.cleanup?.();
  current = { name, module, cleanup: null, dirty: false };
  for (const a of document.querySelectorAll('.rail a')) {
    if (a.dataset.view === name) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  renderCurrent();
  viewRoot.scrollTop = 0;
}

function renderCurrent() {
  const { module, name } = current;
  if (!module) return;
  current.cleanup?.();
  // The shared Menu view's class is view-menu; its styles key off that.
  const root = h('div', { class: `view view-${name === 'food' ? 'menu' : name}` });
  document.title = `${TITLES[name] || module.title || name} · Home`;
  viewRoot.replaceChildren(root);
  current.cleanup = module.render(root, { store, navigate, rerender: renderCurrent }) || null;
  current.dirty = false;
}

export function navigate(name) {
  location.hash = `#/${ALIASES[name] || name}`;
}

// Same re-render rules as the main dashboard (see ../js/app.js).
store.subscribe((changed) => {
  const files = current.module?.files || [];
  if (!changed.some((f) => files.includes(f) || f === 'settings')) return;
  const active = document.activeElement;
  if (viewRoot.contains(active) && active.matches('input, textarea, select') && !active.dataset.focusKey) {
    current.dirty = true;
    return;
  }
  const keep = viewRoot.contains(active) && active.dataset.focusKey
    ? { key: active.dataset.focusKey, value: active.value, at: active.selectionStart }
    : null;
  const scroll = viewRoot.scrollTop;
  renderCurrent();
  viewRoot.scrollTop = scroll;
  if (keep) {
    const el = viewRoot.querySelector(`[data-focus-key="${CSS.escape(keep.key)}"]`);
    if (el) {
      el.value = keep.value;
      el.focus({ preventScroll: true });
      el.setSelectionRange?.(keep.at, keep.at);
      el.dispatchEvent(new Event('input'));
    }
  }
});
viewRoot.addEventListener('focusout', () => {
  setTimeout(() => {
    if (current.dirty && !viewRoot.contains(document.activeElement)) renderCurrent();
  }, 0);
});
addEventListener('hashchange', () => showView(routeName()));

// ── Sync status (bottom of the rail) ────────────────────────────────────────

const pill = document.getElementById('sync-pill');
const pillText = document.getElementById('sync-text');
store.onStatus(({ state, message, lastSync }) => {
  pill.dataset.state = state;
  pillText.textContent = state === 'saved' && lastSync
    ? lastSync.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    : ({ saving: 'Saving', offline: 'Offline', auth: 'Token!', error: 'Problem' }[state] || '…');
  pill.title = message;
  pill.setAttribute('aria-label', message || 'Sync');
});
pill.addEventListener('click', () => {
  if (store.mode === 'github' && pill.dataset.state !== 'auth') {
    store.sync();
    toast(pill.title || 'Checking for changes…', { ms: 2500 });
  } else {
    navigate('settings');
  }
});

// ── Full screen ⇄ Window (same rules as ../js/app.js) ───────────────────────

const fsButton = document.getElementById('fullscreen-toggle');
const browserFullscreen = () => !document.fullscreenElement && matchMedia('(display-mode: fullscreen)').matches;
function updateFullscreenButton() {
  const on = Boolean(document.fullscreenElement) || browserFullscreen();
  fsButton.setAttribute('aria-pressed', String(on));
  fsButton.querySelector('use').setAttribute('href', on ? '#i-shrink' : '#i-expand');
  fsButton.querySelector('span').textContent = on ? 'Window' : 'Full screen';
}
fsButton.addEventListener('click', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else if (browserFullscreen()) toast('The browser was started full screen: press F11 to switch to a window.', { ms: 6000 });
    else await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
  } catch {
    toast('Full screen is not available here.');
  }
  updateFullscreenButton();
});
document.addEventListener('fullscreenchange', updateFullscreenButton);

// ── Start ───────────────────────────────────────────────────────────────────

async function start() {
  keepFocusedFieldVisible();
  store.attachWindowEvents();
  updateFullscreenButton();
  const ready = store.init();
  if (store.mode !== 'github') await ready;
  startThemes(store);
  startScreen(store);
  showView(routeName());
}

start();
