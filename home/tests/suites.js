// Every test suite, shared by the browser runner (tests/index.html) and Node (run.test.js).
// A case is [name, fn(assert, files)]; `files` is only used by the security suite.
import schema from './schema.cases.js';
import merge from './merge.cases.js';
import security from './security.cases.js';
import sync from './sync.cases.js';

export const SUITES = [
  ['schema', schema],
  ['merge', merge],
  ['security', security],
  ['sync', sync, { needs: 'localStorage' }],
];

// Files the browser runner fetches for the security scan (Node walks the folder instead).
// Add new files here as the site grows.
export const SITE_FILES = [
  'index.html', 'sw.js', 'manifest.webmanifest', 'CLAUDE.md', 'SETUP.md', 'icon.svg',
  'css/base.css', 'css/themes.css',
  'js/app.js', 'js/store.js', 'js/github.js', 'js/merge.js', 'js/schema.js', 'js/ui.js',
  'js/views/home.js', 'js/views/settings.js',
  ...['todos', 'chores', 'groceries', 'meals', 'menu', 'notes', 'countdowns', 'calendar', 'settings'].map((f) => `demo/${f}.json`),
  'tests/suites.js', 'tests/schema.cases.js', 'tests/merge.cases.js', 'tests/sync.cases.js',
];
