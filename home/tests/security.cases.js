// Guards for the public repo: no tokens, no token in URLs or logs, no household names.
// Each case receives `files`: [{ path, text }] for every text file under home/.

const TOKEN = /\b(github_pat_[A-Za-z0-9_]{20,}|gh[pousr]_[A-Za-z0-9]{30,})/;
// Built from pieces so this file doesn't match itself.
const NAMES = new RegExp(`\\b(${['al' + 'lie', 'na' + 'te'].join('|')})\\b`, 'i');

export default [
  ['no GitHub token appears in any file', (a, files) => {
    a.ok(files.length > 10, 'expected to scan the site files');
    for (const f of files) a.ok(!TOKEN.test(f.text), `token-shaped text in ${f.path}`);
  }],
  ['the token is never put in a URL or logged', (a, files) => {
    for (const f of files.filter((x) => x.path.endsWith('.js') && !x.path.includes('tests/'))) {
      a.ok(!/[?&](access_)?token=/i.test(f.text), `token in a query string in ${f.path}`);
      for (const line of f.text.split('\n')) {
        if (/console\.\w+\(/.test(line)) a.ok(!/token/i.test(line), `console call mentions the token in ${f.path}: ${line.trim()}`);
      }
    }
  }],
  ['only github.js reads the token from storage', (a, files) => {
    for (const f of files.filter((x) => x.path.endsWith('.js') && !x.path.includes('tests/'))) {
      if (f.path.endsWith('github.js')) continue;
      a.ok(!/hd:token/.test(f.text), `${f.path} touches the token key directly`);
    }
  }],
  ['household names stay in the private repo', (a, files) => {
    for (const f of files) a.ok(!NAMES.test(f.text), `a household name appears in ${f.path}`);
  }],
];
