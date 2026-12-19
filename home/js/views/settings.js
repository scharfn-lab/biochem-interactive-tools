// views/settings.js — connection setup (token, repo, device name) and household settings.
// The token field is a password field; its value is saved to localStorage only and is never
// shown again, logged, or put in a URL.

import { h, icon, toast, confirmSheet, sheet, segmented, stepper } from '../ui.js';
import { guessCategory, categoryHistory, tidyName, sameItem } from '../grocery.js';
import {
  GitHubClient, getCredentials, saveCredentials, forgetToken, redact, DEFAULT_REPO,
} from '../github.js';
import { clearCache, setDemoMode } from '../store.js';
import {
  THEME_IDS, activeThemeId, themeLabel, rangeText, previewThemes, nextPreview, stopPreview,
} from '../themes.js';
import { todayISO, friendlyDate } from '../schema.js';
import { upcoming, daysText } from '../countdowns.js';

export const title = 'Settings';
export const files = ['settings', 'countdowns'];

const SETUP_GUIDE = 'https://github.com/scharfn-lab/biochem-interactive-tools/blob/master/home/SETUP.md';

export function render(root, { store, navigate }) {
  root.classList.add('stack');
  root.append(connectionCard(store, navigate));
  if (store.mode !== 'none') root.append(themeCard(store), displayCard(store), countdownsCard(store), staplesCard(store), aboutCard(store));
}

function connectionCard(store, navigate) {
  const creds = getCredentials();
  const card = h('section', { class: 'card', 'aria-labelledby': 'conn-h' });

  if (store.mode === 'github') {
    card.append(
      h('h2', { id: 'conn-h' }, 'Connection'),
      h('p', {}, 'Syncing with ', h('code', {}, creds.repo), ' as ', h('strong', {}, creds.device), '.'),
      h('p', { class: 'muted' }, store.status.message),
      h('div', { class: 'btn-row' },
        h('button', { class: 'btn', type: 'button', onclick: () => { store.sync(); toast('Syncing…', { ms: 1500 }); } }, 'Sync now'),
        h('button', {
          class: 'btn btn-quiet',
          type: 'button',
          onclick: async () => {
            const ok = await confirmSheet({
              title: 'Disconnect this laptop?',
              body: 'This removes the token and the saved copy of your data from this device. The data on GitHub is not touched. Changes not yet synced will be lost.',
              confirm: 'Disconnect',
              danger: true,
            });
            if (!ok) return;
            forgetToken();
            clearCache('github');
            await store.init();
            navigate('settings');
            toast('Disconnected. The token was removed from this device.');
          },
        }, 'Disconnect…')),
    );
    return card;
  }

  // ── Not connected (or in demo mode): the one-time setup form ──
  const token = h('input', {
    class: 'input', id: 'tok', type: 'password', autocomplete: 'off', spellcheck: 'false',
    autocapitalize: 'off', placeholder: 'github_pat_…', 'aria-describedby': 'tok-help',
  });
  const show = h('button', {
    class: 'btn btn-quiet', type: 'button', 'aria-pressed': 'false',
    onclick: () => {
      const on = token.type === 'password';
      token.type = on ? 'text' : 'password';
      show.setAttribute('aria-pressed', String(on));
      show.textContent = on ? 'Hide' : 'Show';
    },
  }, 'Show');
  const repo = h('input', { class: 'input', id: 'repo', value: creds.repo || DEFAULT_REPO, autocomplete: 'off', spellcheck: 'false', autocapitalize: 'off' });
  const device = h('input', { class: 'input', id: 'dev', value: creds.device, autocomplete: 'off' });
  const message = h('div', { 'aria-live': 'polite' });
  const connect = h('button', { class: 'btn', type: 'submit' }, 'Connect');

  const form = h('form', {
    onsubmit: async (e) => {
      e.preventDefault();
      message.replaceChildren();
      const t = token.value.trim();
      if (!/^(github_pat_|ghp_)\w{20,}$/.test(t)) {
        message.append(h('p', { class: 'notice error' }, 'That doesn’t look like a GitHub token. It should start with github_pat_.'));
        return;
      }
      connect.disabled = true;
      connect.textContent = 'Checking…';
      try {
        const info = await new GitHubClient({ token: t, repo: repo.value.trim() }).checkAccess();
        if (!info.private) {
          message.append(h('p', { class: 'notice error' }, 'That repo is public. Household data must go in a private repo.'));
          return;
        }
        if (store.mode === 'demo') { clearCache('demo'); setDemoMode(false); }
        saveCredentials({ token: t, repo: repo.value, device: device.value });
        token.value = '';
        await store.init();
        toast('Connected. Your data is syncing.');
        navigate('home');
      } catch (err) {
        message.append(h('p', { class: 'notice error' }, redact(err.message)));
      } finally {
        connect.disabled = false;
        connect.textContent = 'Connect';
      }
    },
  },
  h('label', { class: 'field', for: 'tok' },
    h('span', {}, 'GitHub token'),
    h('div', { class: 'input-row' }, token, show),
    h('small', { id: 'tok-help' }, 'A fine-grained token with access to only the data repo, permission Contents: Read and write. It is stored on this laptop only.')),
  h('label', { class: 'field', for: 'repo' }, h('span', {}, 'Data repo'), repo, h('small', {}, 'owner/name of the private repo')),
  h('label', { class: 'field', for: 'dev' }, h('span', {}, 'This device’s name'), device, h('small', {}, 'Shown in commit messages, e.g. “groceries: checked milk (laptop)”')),
  message,
  h('div', { class: 'btn-row' }, connect,
    h('a', { class: 'btn btn-quiet', href: SETUP_GUIDE, target: '_blank', rel: 'noopener' }, icon('external'), 'Setup guide')));

  card.append(h('h2', { id: 'conn-h' }, store.mode === 'demo' ? 'Connect your data' : 'Welcome! Connect your data'));
  if (store.mode === 'demo') {
    card.append(h('p', { class: 'notice' }, 'You’re looking at sample data. Changes stay on this device.'));
  } else {
    card.append(h('p', {}, 'This dashboard keeps your household data in a private GitHub repo, so you can also edit it from your phones. Paste the token from the setup guide to connect this laptop.'));
  }
  card.append(form);

  if (store.mode === 'none') {
    card.append(h('hr', { style: 'border:0;border-top:1px solid var(--border);margin:20px 0' }),
      h('p', { class: 'muted' }, 'Just looking? Try it with made-up sample data first.'),
      h('button', {
        class: 'btn btn-quiet', type: 'button',
        onclick: async () => { setDemoMode(true); await store.init(); navigate('home'); },
      }, 'Try with sample data'));
  } else if (store.mode === 'demo') {
    card.append(h('div', { class: 'btn-row', style: 'margin-top:12px' },
      h('button', {
        class: 'btn btn-quiet', type: 'button',
        onclick: async () => { clearCache('demo'); setDemoMode(false); await store.init(); navigate('settings'); },
      }, 'Leave sample data'),
      h('button', {
        class: 'btn btn-quiet', type: 'button',
        onclick: async () => { clearCache('demo'); await store.init(); toast('Sample data reset.'); },
      }, 'Reset sample data')));
  }
  return card;
}

function aboutCard(store) {
  const counts = ['todos', 'chores', 'groceries', 'meals', 'menu', 'notes', 'countdowns']
    .map((f) => `${store.items(f).length} ${f}`);
  const cal = store.doc('calendar');
  return h('section', { class: 'card' },
    h('h2', {}, 'Data on this device'),
    h('p', { class: 'muted' }, counts.join(' · ')),
    h('p', { class: 'muted' }, cal.generatedAt
      ? `Calendar last refreshed ${new Date(cal.generatedAt).toLocaleString()}.`
      : 'Calendar not refreshed yet (the calendar Action fills it in).'),
    h('p', { class: 'muted' }, `Changes waiting to sync: ${store.pendingCount()}`));
}

// ── Grocery quick-add buttons ───────────────────────────────────────────────

function staplesCard(store) {
  const settings = store.settings();
  const staples = settings.staples || [];
  const categories = settings.categories || ['Other'];
  const save = (next, label) => store.setSetting('staples', next, label);

  const name = h('input', { class: 'input', placeholder: 'e.g. Oat milk', enterkeyhint: 'done', 'aria-label': 'New quick-add item', 'data-focus-key': 'staple-name' });
  const emoji = h('input', { class: 'input', placeholder: '🥛', 'aria-label': 'Emoji (optional)', style: 'max-width:90px;text-align:center', maxlength: 8 });
  const add = () => {
    const item = tidyName(name.value);
    if (!item) return;
    if (staples.some((s) => sameItem(s.item, item))) { toast(`${item} is already a quick-add button`); return; }
    const history = categoryHistory({ groceries: store.items('groceries'), meals: store.items('meals'), staples });
    const entry = { item, category: guessCategory(item, history, categories) };
    if (emoji.value.trim()) entry.emoji = emoji.value.trim();
    save([...staples, entry], { verb: 'added staple', name: item.toLowerCase() });
    name.value = '';
    emoji.value = '';
  };
  name.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } });

  const rows = h('ul', { class: 'rows' }, staples.map((s, i) => h('li', { class: 'row', style: 'min-height:64px' },
    h('button', {
      class: 'row-main', type: 'button', 'aria-label': `Change aisle for ${s.item}`,
      onclick: () => sheet((close) => [
        h('h2', {}, `${s.item}: aisle`),
        segmented({
          label: 'Aisle', value: s.category, options: categories.map((c) => ({ value: c, label: c })),
          onChange: (v) => { close(); save(staples.map((x, j) => (j === i ? { ...x, category: v } : x)), { verb: 'changed staple', name: s.item.toLowerCase() }); },
        }),
        h('div', { class: 'sheet-actions' }, h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => close() }, 'Close')),
      ], { label: 'Aisle' }),
    },
    h('span', { class: 'row-title' }, s.emoji ? `${s.emoji} ` : '', s.item),
    h('span', { class: 'row-meta' }, s.category)),
    h('button', {
      class: 'btn btn-quiet btn-icon', type: 'button', 'aria-label': `Remove ${s.item}`,
      onclick: () => {
        save(staples.filter((_, j) => j !== i), { verb: 'removed staple', name: s.item.toLowerCase() });
        toast(`Removed ${s.item}`, { undo: () => store.setSetting('staples', staples, { verb: 'restored staple', name: s.item.toLowerCase() }) });
      },
    }, icon('trash')))));

  return h('section', { class: 'card stack' },
    h('h2', {}, 'Grocery quick-add buttons'),
    h('p', { class: 'muted', style: 'margin:0' }, 'One tap on the Groceries screen adds these. Tap one here to change its aisle.'),
    staples.length ? rows : h('p', { class: 'empty' }, 'None yet.'),
    h('div', { class: 'input-row' }, name, emoji, h('button', { class: 'btn', type: 'button', onclick: add }, icon('plus'), 'Add')));
}

// ── Display ─────────────────────────────────────────────────────────────────

function displayCard(store) {
  const display = store.settings().display || {};
  const set = (patch, name) => store.setSetting('display', { ...store.settings().display, ...patch }, { verb: 'changed', name });
  return h('section', { class: 'card' },
    h('h2', {}, 'Display'),
    h('label', { class: 'switch' }, h('span', { style: 'font-weight:600' }, '24-hour clock'),
      h('input', { type: 'checkbox', checked: Boolean(display.clock24h), onchange: (e) => set({ clock24h: e.target.checked }, '24-hour clock') })),
    h('div', { class: 'switch' }, h('span', { style: 'font-weight:600' }, 'To-dos shown on Home'),
      stepper({ value: display.homeTodoCount || 5, min: 1, max: 10, label: 'to-dos on Home', onChange: (v) => set({ homeTodoCount: v }, 'home to-do count') })),
    h('label', { class: 'switch' },
      h('span', {}, h('strong', {}, 'Keep the screen on'), h('br'), h('small', { class: 'muted' }, 'Stops the laptop’s screen from going to sleep while the dashboard is open.')),
      h('input', { type: 'checkbox', checked: display.wakeLock !== false, onchange: (e) => set({ wakeLock: e.target.checked }, 'keep screen on') })),
    nightModeControls(display, set));
}

// Night mode: dim the screen between two times. A tap brightens it for 5 minutes.
function nightModeControls(display, set) {
  const night = { enabled: false, start: '22:00', end: '06:00', dim: 0.55, ...(display.nightMode || {}) };
  const save = (patch, name) => set({ nightMode: { ...night, ...patch } }, name);
  const times = [];
  for (let m = 0; m < 24 * 60; m += 30) {
    const hh = String(Math.floor(m / 60)).padStart(2, '0');
    const mm = String(m % 60).padStart(2, '0');
    times.push(`${hh}:${mm}`);
  }
  const label = (t) => {
    const [hr, mn] = t.split(':').map(Number);
    if (display.clock24h) return t;
    return `${hr % 12 || 12}:${String(mn).padStart(2, '0')} ${hr < 12 ? 'AM' : 'PM'}`;
  };
  const picker = (value, name, key) => h('select', {
    class: 'input', 'aria-label': name, style: 'width:auto;min-width:9em',
    onchange: (e) => save({ [key]: e.target.value }, `night mode ${key}`),
  }, (times.includes(value) ? times : [...times, value].sort()).map((t) => h('option', { value: t, selected: t === value }, label(t))));
  return h('div', { class: 'stack', style: 'gap:8px' },
    h('label', { class: 'switch' },
      h('span', {}, h('strong', {}, 'Night mode'), h('br'), h('small', { class: 'muted' }, 'Dims the screen overnight. Tap anywhere to brighten it for 5 minutes.')),
      h('input', { type: 'checkbox', checked: Boolean(night.enabled), onchange: (e) => save({ enabled: e.target.checked }, 'night mode') })),
    night.enabled ? h('div', { class: 'btn-row', style: 'align-items:center' },
      h('span', {}, 'From'), picker(night.start, 'Night mode starts', 'start'),
      h('span', {}, 'to'), picker(night.end, 'Night mode ends', 'end')) : null,
    night.enabled ? h('div', { class: 'switch' }, h('span', { style: 'font-weight:600' }, 'How dark'),
      stepper({
        value: Math.round(night.dim * 100), min: 20, max: 85, step: 5, label: 'dimming',
        format: (v) => `${v}%`, onChange: (v) => save({ dim: v / 100 }, 'night mode dimming'),
      })) : null);
}

// ── Seasonal theme ──────────────────────────────────────────────────────────

function themeCard(store) {
  const settings = store.settings();
  const today = todayISO();
  const year = Number(today.slice(0, 4));
  const override = settings.theme?.override || 'auto';
  const current = activeThemeId(settings, today);
  const reduce = Boolean(settings.display?.reduceMotion);

  const startPreview = () => {
    const bar = h('div', { class: 'preview-bar', role: 'status', 'aria-live': 'polite' });
    const label = h('span', {});
    bar.append(label,
      h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => nextPreview() }, 'Next'),
      h('button', { class: 'btn', type: 'button', onclick: () => stopPreview() }, 'Stop'));
    document.body.append(bar);
    previewThemes(store, {
      ms: 6000,
      onStep: (i, id) => { label.textContent = `Previewing ${themeLabel(id, settings)} (${i + 1} of ${THEME_IDS.length})`; },
      onEnd: () => bar.remove(),
    });
  };

  return h('section', { class: 'card stack' },
    h('h2', {}, 'Seasonal theme'),
    h('p', { style: 'margin:0' },
      'Showing ', h('strong', {}, themeLabel(current, settings)),
      override === 'auto' ? ` (${rangeText(current, current === 'newYear' && today.slice(5, 7) === '01' ? year - 1 : year)}), chosen by today’s date.` : ', chosen in the setting below.'),
    h('div', { class: 'field', style: 'margin:0' }, h('span', {}, 'Theme'),
      segmented({
        label: 'Theme',
        value: override,
        options: [{ value: 'auto', label: 'Auto (by date)' }, ...THEME_IDS.map((id) => ({ value: id, label: themeLabel(id, settings) }))],
        onChange: (v) => store.setSetting('theme', { ...settings.theme, override: v }, { verb: 'set theme to', name: v }),
      })),
    h('div', { class: 'btn-row' },
      h('button', { class: 'btn btn-quiet', type: 'button', onclick: startPreview }, '▶ Preview all themes'),
      h('span', { class: 'muted' }, 'Shows each theme for a few seconds on this screen only.')),
    h('label', { class: 'switch' }, h('span', {}, h('strong', {}, 'Reduce animations'), h('br'), h('small', { class: 'muted' }, 'Keeps the decorations still. Also follows Windows’ “Animation effects” setting.')),
      h('input', {
        type: 'checkbox', checked: reduce,
        onchange: (e) => store.setSetting('display', { ...store.settings().display, reduceMotion: e.target.checked }, { verb: 'changed', name: 'reduce animations' }),
      })),
    h('details', {},
      h('summary', { style: 'min-height:48px;display:flex;align-items:center;font-weight:600;cursor:pointer' }, 'When each theme runs'),
      h('ul', { style: 'margin:0;padding-left:1.2em;line-height:1.8' },
        THEME_IDS.map((id) => h('li', {}, h('strong', {}, themeLabel(id, settings)), `: ${rangeText(id, year)}`)))));
}

// ── Countdowns ──────────────────────────────────────────────────────────────
// Floating holidays ("4th Thursday of November", Easter) are easiest to add from a phone with
// Claude; this card covers fixed dates, which is most of what gets added.

const COUNTDOWN_EMOJI = ['🎉', '🎂', '💍', '✈️', '🏖️', '🎄', '🎃', '🦃', '🎓', '👶', '🏠', '⚽'];

function countdownsCard(store) {
  const today = todayISO();
  const all = store.items('countdowns');
  const next = upcoming(all, today);
  const past = all.filter((cd) => !next.some((x) => x.cd.id === cd.id));
  const row = (cd, sub) => h('li', { class: 'row', style: 'min-height:56px' },
    h('span', { style: 'font-size:1.4rem', 'aria-hidden': 'true' }, cd.emoji || '📅'),
    h('span', { style: 'flex:1;display:grid' }, h('strong', {}, cd.name), h('small', { class: 'muted' }, sub)),
    h('button', {
      class: 'btn btn-quiet btn-icon', type: 'button', 'aria-label': `Delete ${cd.name}`,
      onclick: () => {
        store.remove('countdowns', cd.id, { verb: 'deleted', name: cd.name.toLowerCase() });
        toast(`Deleted ${cd.name}`, { undo: () => store.put('countdowns', cd, { verb: 'restored', name: cd.name.toLowerCase() }) });
      },
    }, icon('trash')));
  return h('section', { class: 'card stack' },
    h('div', { class: 'toolbar' }, h('h2', { style: 'margin:0' }, 'Countdowns'),
      h('button', { class: 'btn', type: 'button', onclick: () => addCountdown(store) }, icon('plus'), 'Add countdown')),
    next.length ? h('ul', { class: 'rows' }, next.map(({ cd, date, days }) => row(cd, `${friendlyDate(date, today)} · ${daysText(days)}${cd.yearly ? ' · every year' : ''}`))) : h('p', { class: 'muted' }, 'None yet.'),
    past.length ? h('details', {}, h('summary', { style: 'min-height:48px;display:flex;align-items:center;font-weight:600;cursor:pointer' }, `Past (${past.length})`),
      h('ul', { class: 'rows' }, past.map((cd) => row(cd, `Was ${cd.date}`)))) : null);
}

/** New countdown: a name, a date, an emoji, and whether it repeats every year. Exported for tests. */
export function addCountdown(store) {
  const draft = { name: '', date: '', emoji: '🎉', yearly: false, showOnCalendar: true };
  return sheet((close) => {
    const error = h('p', { class: 'notice', role: 'alert', hidden: true });
    return [
      h('h2', {}, 'Add a countdown'),
      h('label', { class: 'field' }, h('span', {}, 'Name'),
        h('input', { class: 'input', placeholder: 'e.g. Beach trip', autocapitalize: 'sentences', enterkeyhint: 'done', oninput: (e) => { draft.name = e.target.value; } })),
      h('label', { class: 'field' }, h('span', {}, 'Date'),
        h('input', { class: 'input', type: 'date', min: draft.yearly ? null : todayISO(), oninput: (e) => { draft.date = e.target.value; } })),
      h('div', { class: 'field' }, h('span', {}, 'Emoji'), segmented({
        label: 'Emoji', value: draft.emoji, options: COUNTDOWN_EMOJI.map((x) => ({ value: x, label: x })),
        onChange: (v) => { draft.emoji = v; },
      })),
      h('label', { class: 'switch' }, h('span', { style: 'font-weight:600' }, 'Every year (birthday, anniversary)'),
        h('input', { type: 'checkbox', onchange: (e) => { draft.yearly = e.target.checked; } })),
      h('label', { class: 'switch' }, h('span', { style: 'font-weight:600' }, 'Show on the calendar'),
        h('input', { type: 'checkbox', checked: true, onchange: (e) => { draft.showOnCalendar = e.target.checked; } })),
      error,
      h('div', { class: 'sheet-actions' },
        h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => close() }, 'Cancel'),
        h('button', {
          class: 'btn', type: 'button',
          onclick: () => {
            const name = draft.name.trim();
            const problem = !name ? 'Give it a name.' : !/^\d{4}-\d{2}-\d{2}$/.test(draft.date) ? 'Pick a date.'
              : !draft.yearly && draft.date < todayISO() ? 'That date has passed. Turn on “Every year” for a yearly date.' : '';
            if (problem) { error.textContent = problem; error.hidden = false; return; }
            const [, m, d] = draft.date.split('-').map(Number);
            const kind = draft.emoji === '🎂' ? 'birthday' : draft.emoji === '💍' ? 'anniversary' : 'event';
            const item = draft.yearly
              ? { name, emoji: draft.emoji, yearly: true, month: m, day: d, kind, showOnCalendar: draft.showOnCalendar }
              : { name, emoji: draft.emoji, yearly: false, date: draft.date, kind, showOnCalendar: draft.showOnCalendar };
            store.put('countdowns', item, { verb: 'added', name: name.toLowerCase() });
            toast(`Added ${name}`);
            close(item);
          },
        }, 'Add')),
    ];
  }, { label: 'Add a countdown' });
}
