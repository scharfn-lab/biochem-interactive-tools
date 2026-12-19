// github.js — a tiny client for the GitHub Contents API, used to read and write the
// household's JSON files in the private data repo.
//
// ┌──────────────────────────── TOKEN SAFETY ────────────────────────────┐
// │ The fine-grained token lives only in this laptop's localStorage.     │
// │  • It is sent only in the Authorization header, to api.github.com.   │
// │  • It is never put in a URL, a query string, a commit or the DOM.    │
// │  • Nothing in this file logs it; errors pass through redact() first. │
// │  • tests/security.cases.js scans the code for token-shaped strings.  │
// └──────────────────────────────────────────────────────────────────────┘
//
// Why the API and not raw Pages URLs? The data repo is private, and the API serves the
// current commit immediately, while CDN-cached raw URLs can lag by minutes.
//
// Every file read returns the blob `sha`. A write must send the sha it was based on; if
// someone (a phone) has changed the file since, GitHub answers 409 Conflict and store.js
// re-reads the file, replays its pending changes on top and tries again.

const API = 'https://api.github.com';
const TOKEN_KEY = 'hd:token';
const REPO_KEY = 'hd:repo';
const DEVICE_KEY = 'hd:device';

export const DEFAULT_REPO = 'scharfn-lab/home-dashboard-data';

// ── Credentials (localStorage only) ─────────────────────────────────────────

export function getCredentials() {
  return {
    token: localStorage.getItem(TOKEN_KEY) || '',
    repo: localStorage.getItem(REPO_KEY) || DEFAULT_REPO,
    device: localStorage.getItem(DEVICE_KEY) || 'laptop',
  };
}

export function saveCredentials({ token, repo, device }) {
  if (token !== undefined) localStorage.setItem(TOKEN_KEY, token.trim());
  if (repo !== undefined) localStorage.setItem(REPO_KEY, repo.trim());
  if (device !== undefined) localStorage.setItem(DEVICE_KEY, device.trim() || 'laptop');
}

export function forgetToken() {
  localStorage.removeItem(TOKEN_KEY);
}

export function hasToken() {
  return Boolean(localStorage.getItem(TOKEN_KEY));
}

/** Masks anything that looks like a GitHub token, for any text that might be shown or logged. */
export function redact(text) {
  return String(text).replace(/\b(github_pat_|gh[pousr]_)[A-Za-z0-9_]{6,}/g, '$1••••');
}

// ── Errors ──────────────────────────────────────────────────────────────────

/** Thrown when a write was based on an old sha (someone else changed the file). */
export class ConflictError extends Error {
  constructor(path) {
    super(`${path} changed on GitHub since it was read`);
    this.name = 'ConflictError';
  }
}

/** Thrown for 401/403: the token is missing, expired or lacks Contents permission. */
export class AuthError extends Error {
  constructor(status) {
    super(status === 401
      ? 'GitHub rejected the token (it may have expired).'
      : 'The token cannot access this repo. It needs Contents: Read and write.');
    this.name = 'AuthError';
    this.status = status;
  }
}

/** Thrown when the network is down. store.js keeps the change queued. */
export class OfflineError extends Error {
  constructor() {
    super('No internet connection');
    this.name = 'OfflineError';
  }
}

// ── Base64 that handles UTF-8 (emoji, accents) ──────────────────────────────

export function encodeBase64(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

export function decodeBase64(b64) {
  const binary = atob(b64.replace(/\s/g, ''));
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

/** The exact text written to GitHub: 2-space JSON with a final newline, matching hand edits. */
export function serialize(doc) {
  return `${JSON.stringify(doc, null, 2)}\n`;
}

// ── The client ──────────────────────────────────────────────────────────────

export class GitHubClient {
  /** @param {{token: string, repo: string}} creds repo is "owner/name" */
  constructor({ token, repo }) {
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new Error('Repo must look like owner/name');
    // Kept in a closure-like private field so it never shows up if the object is logged.
    this.#token = token;
    this.repo = repo;
  }

  #token;

  async #request(method, url, { body, etag } = {}) {
    const headers = {
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      Authorization: `Bearer ${this.#token}`,
    };
    if (body) headers['Content-Type'] = 'application/json';
    // A conditional GET: GitHub answers 304 Not Modified (free, no rate-limit cost) when
    // the file hasn't changed since the ETag we hold.
    if (etag) headers['If-None-Match'] = etag;

    let res;
    try {
      res = await fetch(url, {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined,
        cache: 'no-store', // we do our own conditional requests; skip the browser cache
      });
    } catch {
      throw new OfflineError();
    }
    if (res.status === 401 || res.status === 403) {
      // 403 with a zero rate-limit budget is a rate limit, not a permission problem.
      if (res.status === 403 && res.headers.get('x-ratelimit-remaining') === '0') {
        throw new Error('GitHub rate limit reached; will retry shortly.');
      }
      throw new AuthError(res.status);
    }
    return res;
  }

  #contentsUrl(path) {
    // Path segments are file names we choose (e.g. data/todos.json), never user text.
    return `${API}/repos/${this.repo}/contents/${path.split('/').map(encodeURIComponent).join('/')}`;
  }

  /**
   * Reads a JSON file.
   * @returns {Promise<{status: 200, doc: any, sha: string, etag: string|null}
   *                  | {status: 304} | {status: 404}>}
   */
  async getJSON(path, etag) {
    const res = await this.#request('GET', this.#contentsUrl(path), { etag });
    if (res.status === 304) return { status: 304 };
    if (res.status === 404) return { status: 404 };
    if (!res.ok) throw new Error(`GitHub GET ${path} failed (${res.status})`);
    const meta = await res.json();
    let text;
    if (meta.content) {
      text = decodeBase64(meta.content);
    } else {
      // Files over 1 MB come back without inline content; fetch the blob instead.
      const blob = await this.#request('GET', `${API}/repos/${this.repo}/git/blobs/${meta.sha}`);
      text = decodeBase64((await blob.json()).content);
    }
    let doc;
    try {
      doc = JSON.parse(text);
    } catch {
      throw new Error(`${path} on GitHub is not valid JSON. Fix it in the repo (the validate Action will show where).`);
    }
    return { status: 200, doc, sha: meta.sha, etag: res.headers.get('ETag') };
  }

  /**
   * Writes a JSON file as one commit.
   * @param {string|null} sha the sha the change was based on (null to create the file)
   * @returns {Promise<{sha: string}>} the new blob sha
   * @throws {ConflictError} when the file changed on GitHub since `sha`
   */
  async putJSON(path, doc, sha, message) {
    const body = { message, content: encodeBase64(serialize(doc)) };
    if (sha) body.sha = sha;
    const res = await this.#request('PUT', this.#contentsUrl(path), { body });
    // 409: sha is stale. 422: sha missing for an existing file (or invalid). Both mean
    // "re-read and retry".
    if (res.status === 409 || res.status === 422) throw new ConflictError(path);
    if (!res.ok) throw new Error(`GitHub PUT ${path} failed (${res.status})`);
    const out = await res.json();
    return { sha: out.content.sha };
  }

  /** Confirms the token can read and write the repo. Used by the setup screen. */
  async checkAccess() {
    const res = await this.#request('GET', `${API}/repos/${this.repo}`);
    if (res.status === 404) {
      throw new Error('Repo not found. Check the name, and that the token was granted this repo.');
    }
    if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
    const info = await res.json();
    if (info.permissions && !info.permissions.push) {
      throw new Error('The token can read but not write. Give it Contents: Read and write.');
    }
    return { private: info.private, defaultBranch: info.default_branch };
  }
}
