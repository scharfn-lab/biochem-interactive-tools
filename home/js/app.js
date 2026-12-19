// app.js — starts the dashboard: data store, router, top bar, full-screen toggle and the
// offline service worker.
//
// Views live in js/views/<name>.js and export:
//   render(root, ctx)   builds the view into `root` (an empty element); may return a cleanup fn
//   files               data files the view shows; it re-renders when any of them changes
//   title               the heading shown in the top bar

import { store } from './store.js';
import { h, toast, keepFocusedFieldVisible } from './ui.js';
import { startThemes } from './themes.js';
import { startScreen } from './screen.js';

const VIEWS = ['home', 'todos', 'chores', 'menu', 'calendar', 'notes', 'settings'];
const ALIASES = { groceries: 'menu' }; // the shopping list now lives on the Menu page
const DEFAULT_VIEW = 'home';

const viewRoot = document.getElementById('view');
const titleEl = document.getElementById('view-title');

let current = { name: null, module: null, cleanup: null, dirty: false };

// ── Router ───────────────────────────────────────────────────────────────────

function routeName() {
  const raw = location.hash.replace(/^#\/?/, '').split('/')[0];
  const name = ALIASES[raw] || raw;
  return VIEWS.includes(name) ? name : DEFAULT_VIEW;
}

async function showView(name) {
  // Until a token (or demo mode) is set up, everything leads to Settings → Connection.
  if (store.mode === 'none' && name !== 'settings') {
    location.replace('#/settings');
    return;
  }
  let module;
  try {
    module = await import(`./views/${name}.js`);
  } catch (e) {
    console.warn('[view]', name, e.message);
    module = comingSoon(name);
  }
  current.cleanup?.();
  current = { name, module, cleanup: null, dirty: false };
  for (const a of document.querySelectorAll('.bottomnav a')) {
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
  const root = h('div', { class: `view view-${name}` });
  titleEl.textContent = module.title || name;
  document.title = `${module.title || name} · Home`;
  viewRoot.replaceChildren(root);
  current.cleanup = module.render(root, { store, navigate, rerender: renderCurrent }) || null;
  current.dirty = false;
}

export function navigate(name) {
  location.hash = `#/${name}`;
}

/** Placeholder for views that come in later build phases. */
function comingSoon(name) {
  const phase = {}[name] || 2;
  return {
    title: name[0].toUpperCase() + name.slice(1),
    files: [],
    render(root) {
      root.append(h('div', { class: 'placeholder' },
        h('div', { class: 'card' }, h('h2', {}, 'Coming soon'), h('p', { class: 'muted' }, `This screen arrives in build phase ${phase}.`))));
    },
  };
}

// Re-render when data the view shows changes. Quick-add boxes carry data-focus-key, so
// they keep focus and any half-typed text across a re-render (you add a to-do and keep
// typing the next). Any other field being edited defers the re-render until focus leaves,
// so a phone edit arriving mid-sentence can't wipe it.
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

window.addEventListener('hashchange', () => showView(routeName()));

// ── Sync status pill ─────────────────────────────────────────────────────────

const pill = document.getElementById('sync-pill');
const pillText = document.getElementById('sync-text');
store.onStatus(({ state, message, lastSync }) => {
  pill.dataset.state = state;
  pillText.textContent = state === 'saved' && lastSync
    ? `Synced ${lastSync.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
    : message || '…';
  pill.title = message;
});
pill.addEventListener('click', () => {
  if (store.mode === 'github' && pill.dataset.state !== 'auth') {
    store.sync();
    toast('Checking for changes…', { ms: 1500 });
  } else {
    navigate('settings');
  }
});

// ── Full screen ⇄ Window ─────────────────────────────────────────────────────
// The Fullscreen API (element full screen) can be entered and left with this button.
// If the browser itself was started full screen (F11 or --start-fullscreen), a page can't
// leave that mode by script, so the button says how instead.

const fsButton = document.getElementById('fullscreen-toggle');

function browserFullscreen() {
  return !document.fullscreenElement && matchMedia('(display-mode: fullscreen)').matches;
}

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
matchMedia('(display-mode: fullscreen)').addEventListener?.('change', updateFullscreenButton);

// ── Start ────────────────────────────────────────────────────────────────────

async function start() {
  keepFocusedFieldVisible();
  store.attachWindowEvents();
  updateFullscreenButton();
  // Show cached data immediately; init() then syncs in the background.
  const ready = store.init();
  if (store.mode !== 'github') await ready;
  startThemes(store); // the cached settings are already loaded, so the right theme shows at once
  startScreen(store); // night mode + wake lock
  showView(routeName());

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch((e) => console.warn('[sw]', e.message));
  }
}

start();
