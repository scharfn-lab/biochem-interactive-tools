// views/settings.js — connection setup (token, repo, device name) and household settings.
// The token field is a password field; its value is saved to localStorage only and is never
// shown again, logged, or put in a URL.

import { h, icon, toast, confirmSheet } from '../ui.js';
import {
  GitHubClient, getCredentials, saveCredentials, forgetToken, redact, DEFAULT_REPO,
} from '../github.js';
import { clearCache, setDemoMode } from '../store.js';

export const title = 'Settings';
export const files = ['settings'];

const SETUP_GUIDE = 'https://github.com/scharfn-lab/biochem-interactive-tools/blob/master/home/SETUP.md';

export function render(root, { store, navigate }) {
  root.classList.add('stack');
  root.append(connectionCard(store, navigate));
  if (store.mode !== 'none') root.append(aboutCard(store));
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
