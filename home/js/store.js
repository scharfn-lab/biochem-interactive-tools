// store.js — the single source of truth for household data on this device.
//
//  ┌──────────── views ────────────┐
//  │ store.items('groceries')      │  reads are synchronous, from memory
//  │ store.put('groceries', item)  │  writes update memory + localStorage at once
//  └──────────────┬────────────────┘
//                 │ pending ops (persisted, survive reloads and offline periods)
//                 ▼  3 s after the last tap: one commit per changed file
//          GitHub Contents API  ◄── polled every 60 s and whenever the tab regains focus
//
// For each data file we keep:
//   remote   the last copy read from (or written to) GitHub
//   sha      its blob sha, sent with the next write so GitHub can detect conflicts
//   etag     for cheap "has it changed?" polls (304 Not Modified)
//   pending  this device's changes not yet committed (see merge.js for op shapes)
// What views see is applyOps(remote, pending), so a phone edit that arrives by poll shows up
// immediately and local taps stay on top of it.
//
// Modes:
//   'github'  normal: a token is saved on this device
//   'demo'    sample data from ./demo/, changes stay on this device and never sync
//   'none'    no token yet: the app shows the setup screen

import {
  GitHubClient, getCredentials, hasToken, ConflictError, OfflineError, AuthError, redact, serialize,
} from './github.js';
import { applyOps, commitMessage } from './merge.js';
import { FILES, nowISO, newId, addDays, todayISO } from './schema.js';

const POLL_MS = 60_000; // how often to look for phone edits
const BATCH_MS = 3_000; // quiet time before committing a burst of taps
const MAX_CONFLICT_RETRIES = 3;
const MODE_KEY = 'hd:mode';

export function emptyDoc(file) {
  if (file === 'settings') return { version: 1 };
  if (file === 'calendar') return { version: 1, generatedAt: null, sources: [], events: [] };
  if (file === 'photos') return { version: 1, generatedAt: null, ok: true, error: null, items: [] };
  return { version: 1, items: [] };
}

export class Store {
  mode = 'none';
  files = {};
  #client = null;
  #device = 'laptop';
  #listeners = new Set();
  #statusListeners = new Set();
  #views = new Map(); // memoized applyOps results
  #batchTimer = null;
  #pollTimer = null;
  #flushing = false;
  #reflush = false;
  status = { state: 'idle', message: '', lastSync: null };
  #prefix;
  #batchMs;
  #pollMs;
  #fixedCreds;

  /**
   * Options exist for tests: a separate cache prefix and fake credentials keep a test run from
   * touching this device's real token or data, and a short batchMs keeps tests fast.
   */
  constructor({ cachePrefix = 'hd', batchMs = BATCH_MS, pollMs = POLL_MS, credentials = null } = {}) {
    this.#prefix = cachePrefix;
    this.#batchMs = batchMs;
    this.#pollMs = pollMs;
    this.#fixedCreds = credentials;
  }

  /** Loads the cache, picks a mode and starts syncing. Safe to call again after setup. */
  async init() {
    clearInterval(this.#pollTimer);
    this.mode = this.#fixedCreds || hasToken() ? 'github' : localStorage.getItem(MODE_KEY) === 'demo' ? 'demo' : 'none';
    this.#views.clear();

    for (const name of FILES) {
      const saved = readCache(this.#prefix, this.mode, name);
      this.files[name] = saved || { remote: null, sha: null, etag: null, pending: [], fetchedAt: null };
    }

    if (this.mode === 'github') {
      const creds = this.#fixedCreds || getCredentials();
      this.#client = new GitHubClient(creds);
      this.#device = creds.device;
      this.#pollTimer = setInterval(() => this.sync(), this.#pollMs);
      this.#emit(FILES);
      await this.sync();
    } else if (this.mode === 'demo') {
      await this.#loadDemo();
      this.#setStatus('demo', 'Sample data: changes stay on this device');
      this.#emit(FILES);
    } else {
      this.#setStatus('setup', 'Not connected');
      this.#emit(FILES);
    }
  }

  /** Watch for phone edits when the dashboard comes back into view or the network returns. */
  attachWindowEvents() {
    const wake = () => { if (document.visibilityState === 'visible') this.sync(); };
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('focus', wake);
    window.addEventListener('online', () => this.sync());
    // Last-chance save if the tab is closing with taps still waiting for the 3 s batch.
    window.addEventListener('pagehide', () => { if (this.pendingCount()) this.flush(); });
  }

  /** Stops polling and any waiting batch (used by tests). */
  stop() {
    clearInterval(this.#pollTimer);
    clearTimeout(this.#batchTimer);
  }

  // ── Reading ───────────────────────────────────────────────────────────────

  /** The current document for a file, with this device's pending changes applied. */
  doc(name) {
    if (!this.#views.has(name)) {
      const f = this.files[name];
      this.#views.set(name, applyOps(f.remote ?? emptyDoc(name), f.pending));
    }
    return this.#views.get(name);
  }

  items(name) {
    return this.doc(name).items || [];
  }

  settings() {
    return this.doc('settings');
  }

  pendingCount() {
    return FILES.reduce((n, name) => n + this.files[name].pending.length, 0);
  }

  // ── Writing ───────────────────────────────────────────────────────────────

  /**
   * Adds or replaces an item. Fills in id/createdAt and stamps updatedAt.
   * @param {{verb: string, name: string}} [label] for the commit message, e.g. {verb:'checked', name:'milk'}
   * @returns the stored item
   */
  put(name, item, label) {
    const now = nowISO();
    const full = { ...item, id: item.id || newId(name), createdAt: item.createdAt || now, updatedAt: now };
    this.#queue(name, [{ op: 'put', item: full, label }]);
    return full;
  }

  /** Several changes to one file that belong together (one re-render, one batch). */
  putMany(name, entries) {
    const now = nowISO();
    const ops = entries.map(({ item, label }) => ({
      op: 'put',
      item: { ...item, id: item.id || newId(name), createdAt: item.createdAt || now, updatedAt: now },
      label,
    }));
    this.#queue(name, ops);
    return ops.map((o) => o.item);
  }

  remove(name, id, label) {
    this.#queue(name, [{ op: 'del', id, at: nowISO(), label }]);
  }

  removeMany(name, entries) {
    const at = nowISO();
    this.#queue(name, entries.map(({ id, label }) => ({ op: 'del', id, at, label })));
  }

  /** Replaces one top-level key of settings.json. */
  setSetting(key, value, label) {
    this.#queue('settings', [{ op: 'set', key, value, at: nowISO(), label: label || { verb: 'changed', name: key } }]);
  }

  #queue(name, ops) {
    const f = this.files[name];
    f.pending.push(...ops);
    writeCache(this.#prefix, this.mode, name, f);
    this.#views.delete(name);
    this.#emit([name]);
    if (this.mode !== 'github') return;
    this.#setStatus(navigator.onLine ? 'pending' : 'offline', this.#pendingText());
    // Debounce: every tap restarts the 3 s clock, so a run of taps becomes one commit.
    clearTimeout(this.#batchTimer);
    this.#batchTimer = setTimeout(() => this.flush(), this.#batchMs);
  }

  // ── Syncing ───────────────────────────────────────────────────────────────

  /** Pull every file (cheaply, with ETags), then push anything pending. */
  async sync() {
    if (this.mode !== 'github') return;
    try {
      const changed = [];
      await Promise.all(FILES.map(async (name) => {
        if (await this.#pull(name)) changed.push(name);
      }));
      if (changed.length) this.#emit(changed);
      if (this.pendingCount()) await this.flush();
      else this.#setStatus('saved', 'Up to date', true);
    } catch (e) {
      this.#fail(e);
    }
  }

  /** Commit all pending changes now: one commit per changed file. */
  async flush() {
    if (this.mode !== 'github') return;
    clearTimeout(this.#batchTimer);
    if (this.#flushing) { this.#reflush = true; return; }
    this.#flushing = true;
    this.#setStatus('saving', 'Saving…');
    try {
      for (const name of FILES) {
        if (this.files[name].pending.length) await this.#push(name);
      }
      this.#setStatus('saved', 'Saved', true);
    } catch (e) {
      this.#fail(e);
    } finally {
      this.#flushing = false;
      if (this.#reflush) { this.#reflush = false; this.flush(); }
    }
  }

  /**
   * Fetches one file if it changed. Returns true when the copy in memory changed.
   * force skips the ETag so we always get the latest sha (used after a conflict).
   */
  async #pull(name, force = false) {
    const f = this.files[name];
    const r = await this.#client.getJSON(`data/${name}.json`, force ? null : f.etag);
    if (r.status === 304) return false;
    if (r.status === 404) {
      // Not in the repo yet: our next write creates it.
      const had = f.sha !== null;
      f.sha = null;
      f.etag = null;
      f.remote = f.remote ?? emptyDoc(name);
      writeCache(this.#prefix, this.mode, name, f);
      return had;
    }
    f.remote = r.doc;
    f.sha = r.sha;
    f.etag = r.etag;
    f.fetchedAt = nowISO();
    writeCache(this.#prefix, this.mode, name, f);
    this.#views.delete(name);
    return true;
  }

  /** Writes one file's pending ops as a single commit, retrying on conflicts. */
  async #push(name) {
    const f = this.files[name];
    for (let attempt = 0; ; attempt++) {
      // Snapshot: taps that arrive while the request is in flight stay queued for next time.
      const ops = f.pending.slice();
      const base = f.remote ?? emptyDoc(name);
      const next = applyOps(base, ops);
      try {
        if (serialize(next) !== serialize(base) || !f.sha) {
          const { sha } = await this.#client.putJSON(
            `data/${name}.json`, next, f.sha, commitMessage(name, ops, this.#device),
          );
          f.remote = next;
          f.sha = sha;
          f.etag = null; // our own write changed the file; next poll refetches once
        }
        f.pending = f.pending.slice(ops.length);
        writeCache(this.#prefix, this.mode, name, f);
        this.#views.delete(name);
        this.#emit([name]);
        return;
      } catch (e) {
        if (e instanceof ConflictError && attempt < MAX_CONFLICT_RETRIES) {
          // A phone changed this file. Re-read it; the loop replays our ops on top of it.
          await this.#pull(name, true);
          this.#emit([name]);
          continue;
        }
        throw e;
      }
    }
  }

  #fail(e) {
    if (e instanceof OfflineError) {
      this.#setStatus('offline', this.pendingCount() ? `Offline: ${this.#pendingText()}` : 'Offline: showing saved data');
    } else if (e instanceof AuthError) {
      this.#setStatus('auth', e.message);
    } else {
      this.#setStatus('error', redact(e.message || 'Sync failed'));
      console.warn('[sync]', redact(e.message)); // never log the error object (it could hold request details)
    }
  }

  #pendingText() {
    const n = this.pendingCount();
    return n === 1 ? '1 change waiting' : `${n} changes waiting`;
  }

  // ── Demo mode ─────────────────────────────────────────────────────────────

  async #loadDemo() {
    for (const name of FILES) {
      const f = this.files[name];
      if (f.remote) continue; // already loaded; keep the visitor's changes
      try {
        // Relative to this module, so pages in subfolders (the v2 draft) find it too.
        const res = await fetch(new URL(`../demo/${name}.json`, import.meta.url));
        f.remote = resolveRelativeDates(await res.json(), todayISO());
      } catch {
        f.remote = emptyDoc(name);
      }
      writeCache(this.#prefix, this.mode, name, f);
    }
  }

  // ── Events ────────────────────────────────────────────────────────────────

  /** cb(changedFileNames) runs after any data change. Returns an unsubscribe function. */
  subscribe(cb) {
    this.#listeners.add(cb);
    return () => this.#listeners.delete(cb);
  }

  onStatus(cb) {
    this.#statusListeners.add(cb);
    cb(this.status);
    return () => this.#statusListeners.delete(cb);
  }

  #emit(names) {
    for (const n of names) this.#views.delete(n);
    for (const cb of this.#listeners) cb(names);
  }

  #setStatus(state, message, synced = false) {
    this.status = { state, message, lastSync: synced ? new Date() : this.status.lastSync };
    for (const cb of this.#statusListeners) cb(this.status);
  }
}

// ── Local cache (localStorage) ────────────────────────────────────────────────

function cacheKey(prefix, mode, name) {
  return `${prefix}:${mode === 'demo' ? 'demo' : 'data'}:${name}`;
}

function readCache(prefix, mode, name) {
  try {
    return JSON.parse(localStorage.getItem(cacheKey(prefix, mode, name)));
  } catch {
    return null;
  }
}

function writeCache(prefix, mode, name, f) {
  if (mode === 'none') return;
  try {
    localStorage.setItem(cacheKey(prefix, mode, name), JSON.stringify(f));
  } catch (e) {
    console.warn('[cache] could not save', name, e.name);
  }
}

/** Clears this device's cached household data (used when switching repos or leaving demo mode). */
export function clearCache(mode, prefix = 'hd') {
  for (const name of FILES) localStorage.removeItem(cacheKey(prefix, mode, name));
}

export function setDemoMode(on) {
  if (on) localStorage.setItem(MODE_KEY, 'demo');
  else localStorage.removeItem(MODE_KEY);
}

/**
 * Demo files write dates as "@+2" (today + 2 days) so the sample always looks current.
 */
export function resolveRelativeDates(value, today) {
  if (typeof value === 'string') {
    // "@+2" is a date; "@+2T18:00:00-05:00" is a time on that date.
    const m = value.match(/^@([+-]\d+)(T.+)?$/);
    return m ? addDays(today, Number(m[1])) + (m[2] || '') : value;
  }
  if (Array.isArray(value)) return value.map((v) => resolveRelativeDates(v, today));
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, resolveRelativeDates(v, today)]));
  }
  return value;
}

export const store = new Store();
