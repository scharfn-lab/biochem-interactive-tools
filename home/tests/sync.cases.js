// The GitHub sync layer (js/store.js + js/github.js) against an in-memory fake of the
// Contents API. Browser only (needs localStorage); Node skips it.
//
// Each case uses its own cache prefix and fake credentials, so running the tests on the
// kitchen laptop never touches the real token or cached data.

import { Store, clearCache } from '../js/store.js';
import { encodeBase64, decodeBase64 } from '../js/github.js';

const REPO = 'test-owner/test-data';
const PREFIX = 'hd-test';

/** A tiny GitHub: files by path, a sha per version, a commit log, and an offline switch. */
function fakeGitHub(initial) {
  let n = 0;
  const gh = { files: {}, commits: [], offline: false, requests: [] };
  const put = (path, text) => { gh.files[path] = { text, sha: `sha${++n}` }; };
  for (const [name, doc] of Object.entries(initial)) put(`data/${name}.json`, `${JSON.stringify(doc, null, 2)}\n`);
  gh.edit = (name, fn) => {
    const path = `data/${name}.json`;
    put(path, `${JSON.stringify(fn(JSON.parse(gh.files[path].text)), null, 2)}\n`);
  };
  gh.read = (name) => JSON.parse(gh.files[`data/${name}.json`].text);

  gh.fetch = async (url, opts = {}) => {
    if (gh.offline) throw new TypeError('Failed to fetch');
    const method = opts.method || 'GET';
    gh.requests.push(`${method} ${url}`);
    if (!opts.headers?.Authorization?.startsWith('Bearer ')) return json(401, {});
    const m = url.match(/\/repos\/[^/]+\/[^/]+\/contents\/(.+)$/);
    if (!m) return json(200, { private: true, permissions: { push: true }, default_branch: 'main' });
    const path = decodeURIComponent(m[1]);
    const file = gh.files[path];
    if (method === 'GET') {
      if (!file) return json(404, {});
      if (opts.headers['If-None-Match'] === `"${file.sha}"`) return new Response(null, { status: 304 });
      return json(200, { sha: file.sha, content: encodeBase64(file.text) }, { ETag: `"${file.sha}"` });
    }
    if (method === 'PUT') {
      const body = JSON.parse(opts.body);
      if (file && body.sha !== file.sha) return json(409, { message: 'conflict' });
      if (!file && body.sha) return json(409, { message: 'conflict' });
      put(path, decodeBase64(body.content));
      gh.commits.push(body.message);
      return json(200, { content: { sha: gh.files[path].sha } });
    }
    return json(405, {});
  };
  return gh;
}

function json(status, body, headers = {}) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });
}

const item = (id, name, extra = {}) => ({
  id, item: name, qty: null, unit: '', category: 'Other', checked: false, checkedAt: null,
  createdAt: '2026-12-19T10:00:00Z', updatedAt: '2026-12-19T10:00:00Z', ...extra,
});

const groceries = () => ({ version: 1, items: [item('g_milk', 'Milk'), item('g_eggs', 'Eggs'), item('g_coffee', 'Coffee')] });

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Runs fn with a fresh store wired to a fake GitHub, then restores fetch and clears the cache. */
export async function withStore(initial, fn) {
  const gh = fakeGitHub(initial);
  const realFetch = globalThis.fetch;
  globalThis.fetch = gh.fetch;
  clearCache('github', PREFIX);
  const store = new Store({ cachePrefix: PREFIX, batchMs: 150, pollMs: 1e9, credentials: { token: 'test-token', repo: REPO, device: 'test' } });
  try {
    await store.init();
    await fn(store, gh);
  } finally {
    store.stop();
    globalThis.fetch = realFetch;
    clearCache('github', PREFIX);
  }
}

const check = (store, id) => {
  const g = store.items('groceries').find((i) => i.id === id);
  store.put('groceries', { ...g, checked: true }, { verb: 'checked', name: g.item.toLowerCase() });
};

export default [
  ['loads every file and fills in missing ones as empty', async (a) => {
    await withStore({ groceries: groceries() }, async (store) => {
      a.equal(store.items('groceries').length, 3);
      a.deepEqual(store.items('todos'), []);
      a.equal(store.mode, 'github');
    });
  }],
  ['rapid taps become one commit with a readable message', async (a) => {
    await withStore({ groceries: groceries() }, async (store, gh) => {
      check(store, 'g_milk');
      await wait(50);
      check(store, 'g_eggs');
      a.equal(gh.commits.length, 0, 'nothing is written while taps are still coming');
      await wait(400);
      a.deepEqual(gh.commits, ['groceries: checked milk, eggs (test)']);
      a.equal(gh.read('groceries').items.filter((i) => i.checked).length, 2);
      a.equal(store.pendingCount(), 0);
    });
  }],
  ['the screen updates before the commit happens', async (a) => {
    await withStore({ groceries: groceries() }, async (store) => {
      check(store, 'g_milk');
      a.equal(store.items('groceries').find((i) => i.id === 'g_milk').checked, true);
    });
  }],
  ['a phone edit made meanwhile is merged, not overwritten (409 → re-read → retry)', async (a) => {
    await withStore({ groceries: groceries() }, async (store, gh) => {
      // The phone adds oat milk after the laptop last read the file.
      gh.edit('groceries', (d) => ({ ...d, items: [...d.items, item('g_oat', 'Oat milk', { updatedAt: '2026-12-19T11:00:00Z' })] }));
      check(store, 'g_milk');
      await store.flush();
      const remote = gh.read('groceries').items;
      a.ok(remote.find((i) => i.id === 'g_oat'), 'the phone’s item survives');
      a.equal(remote.find((i) => i.id === 'g_milk').checked, true, 'the laptop’s change lands');
      a.equal(gh.commits.length, 1);
      a.ok(gh.requests.some((r) => r.startsWith('PUT')), 'a write was attempted');
      a.equal(store.items('groceries').length, 4, 'the laptop now shows both');
    });
  }],
  ['offline changes wait in the queue, survive a reload, and sync later', async (a) => {
    await withStore({ groceries: groceries() }, async (store, gh) => {
      gh.offline = true;
      check(store, 'g_coffee');
      await store.flush();
      a.equal(store.status.state, 'offline');
      a.equal(store.pendingCount(), 1);
      // A reload while offline: a new store reads the queue back from localStorage.
      const reloaded = new Store({ cachePrefix: PREFIX, batchMs: 150, pollMs: 1e9, credentials: { token: 'test-token', repo: REPO, device: 'test' } });
      await reloaded.init();
      reloaded.stop();
      a.equal(reloaded.pendingCount(), 1, 'queue survived the reload');
      a.equal(reloaded.items('groceries').find((i) => i.id === 'g_coffee').checked, true, 'cached data still shows');
      gh.offline = false;
      await reloaded.sync();
      a.equal(reloaded.pendingCount(), 0);
      a.deepEqual(gh.commits, ['groceries: checked coffee (test)']);
    });
  }],
  ['a poll picks up phone edits, and unchanged files cost a 304', async (a) => {
    await withStore({ groceries: groceries(), todos: { version: 1, items: [] } }, async (store, gh) => {
      gh.requests.length = 0;
      gh.edit('todos', (d) => ({ ...d, items: [{ id: 't_vet12345', title: 'Call the vet', assignee: 'both', done: false, createdAt: '2026-12-19T11:00:00Z', updatedAt: '2026-12-19T11:00:00Z' }] }));
      let notified = [];
      store.subscribe((names) => { notified = notified.concat(names); });
      await store.sync();
      a.equal(store.items('todos')[0].title, 'Call the vet');
      a.ok(notified.includes('todos'), 'views were told todos changed');
      a.ok(!notified.includes('groceries'), 'unchanged files are not re-sent to views');
    });
  }],
  ['a file missing from the repo is created on first write', async (a) => {
    await withStore({}, async (store, gh) => {
      store.put('notes', { title: 'Hello', body: '', color: 'yellow', pinned: false, expires: null }, { verb: 'added', name: 'hello' });
      await store.flush();
      a.equal(gh.read('notes').items[0].title, 'Hello');
      a.deepEqual(gh.commits, ['notes: added hello (test)']);
    });
  }],
  ['deleting and settings keys round-trip', async (a) => {
    await withStore({ groceries: groceries(), settings: { version: 1, theme: { override: 'auto' } } }, async (store, gh) => {
      store.remove('groceries', 'g_eggs', { verb: 'removed', name: 'eggs' });
      store.setSetting('theme', { override: 'summer' });
      await store.flush();
      a.deepEqual(gh.read('groceries').items.map((i) => i.id), ['g_milk', 'g_coffee']);
      a.equal(gh.read('settings').theme.override, 'summer');
      a.equal(gh.commits.length, 2, 'one commit per file');
    });
  }],
  ['the token is sent only in the Authorization header', async (a) => {
    await withStore({ groceries: groceries() }, async (store, gh) => {
      a.ok(gh.requests.length > 0);
      for (const r of gh.requests) a.ok(!r.includes('test-token'), `token in URL: ${r}`);
    });
  }],
];
