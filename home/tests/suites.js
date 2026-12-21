// Every test suite, shared by the browser runner (tests/index.html) and Node (run.test.js).
// A case is [name, fn(assert, files)]; `files` is only used by the security suite.
import schema from './schema.cases.js';
import merge from './merge.cases.js';
import security from './security.cases.js';
import sync from './sync.cases.js';
import grocery from './grocery.cases.js';
import views from './views.cases.js';
import themes from './themes.cases.js';
import menu from './menu.cases.js';
import calendar from './calendar.cases.js';
import countdowns from './countdowns.cases.js';
import weather from './weather.cases.js';
import v2 from './v2.cases.js';

export const SUITES = [
  ['schema', schema],
  ['merge', merge],
  ['grocery', grocery],
  ['themes', themes],
  ['menu', menu],
  ['calendar', calendar],
  ['countdowns', countdowns],
  ['weather', weather, { needs: 'localStorage' }],
  ['security', security],
  ['sync', sync, { needs: 'localStorage' }],
  ['views', views, { needs: 'localStorage' }],
  ['v2 draft', v2, { needs: 'localStorage' }],
];

// Files the browser runner fetches for the security scan (Node walks the folder instead).
// Add new files here as the site grows.
export const SITE_FILES = [
  'index.html', 'sw.js', 'manifest.webmanifest', 'CLAUDE.md', 'SETUP.md', 'icon.svg',
  'css/base.css', 'css/themes.css',
  'js/app.js', 'js/store.js', 'js/github.js', 'js/merge.js', 'js/schema.js', 'js/ui.js',
  'js/people.js', 'js/grocery.js', 'js/themes.js', 'js/menu.js', 'js/calendar.js', 'js/countdowns.js', 'js/weather.js', 'js/screen.js', 'windows/install-shortcut.ps1',
  'js/views/home.js', 'js/views/settings.js', 'js/views/todos.js', 'js/views/chores.js', 'js/views/groceries.js', 'js/views/notes.js', 'js/views/menu.js', 'js/views/calendar.js',
  ...['todos', 'chores', 'groceries', 'meals', 'menu', 'notes', 'countdowns', 'calendar', 'settings', 'projects', 'subscriptions', 'photos'].map((f) => `demo/${f}.json`), 'demo/photos/beach.svg', 'demo/photos/hills.svg', 'demo/photos/city.svg',
  'tests/suites.js', 'tests/schema.cases.js', 'tests/merge.cases.js', 'tests/sync.cases.js', 'tests/grocery.cases.js', 'tests/views.cases.js', 'tests/themes.cases.js', 'tests/menu.cases.js', 'tests/calendar.cases.js', 'tests/countdowns.cases.js', 'tests/weather.cases.js', 'tests/v2.cases.js',
  'v2/index.html', 'v2/css/v2.css', 'v2/js/app.js', 'v2/js/lanes.js', 'v2/js/brief.js', 'v2/js/jokes.js', 'v2/js/views/home.js', 'v2/js/views/calendar.js', 'v2/js/views/todo.js', 'v2/js/projects.js', 'v2/js/subscriptions.js', 'v2/js/evenings.js', 'v2/js/views/photos.js', 'v2/js/views/projects.js', 'v2/js/views/subscriptions.js',
];
