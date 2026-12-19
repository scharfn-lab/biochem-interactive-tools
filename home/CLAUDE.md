# CLAUDE.md — home/ (household dashboard)

This folder is a touch-first household dashboard. It runs full screen on a kitchen touchscreen laptop. It is separate from the biochemistry tools in the rest of this repo, and the root CLAUDE.md's biochem rules (UT palette, answer colors, quiz score tracking) **don't apply here**. The root git workflow does apply: stage files by name, write commits in the imperative, push after each unit of work.

## Hard rules

- **No household data in this repo, ever.** This repo is public. Names, birthdays, lists and calendars live in the private data repo (`home-dashboard-data`) and reach the page only through the GitHub API at runtime. Code must not hard-code people: read them from `settings.people` (id, name, color, birthday, theme). `tests/security.cases.js` fails if a household name appears anywhere under `home/`.
- **The token never leaves github.js.** Only `js/github.js` reads `localStorage['hd:token']`. It goes only in the `Authorization` header. Never put it in a URL, the DOM, a commit or a `console.*` call, and pass error text through `redact()`. The security tests check all of this.
- **Build DOM with `h()` from `js/ui.js`**, not `innerHTML`. Data comes from phones and must stay text.
- **Touch:** tappable things are at least 48px, normally `--tap` (56px). Nothing may depend on hover. Destructive actions need a confirm sheet or an Undo toast. Prefer chips and steppers to typing.

## Layout

```
index.html            app shell: top bar (sync pill, full-screen toggle), #view, bottom nav, icon sprite
css/base.css          custom properties (palette, sizes) + shared controls
css/themes.css        seasonal palettes + #decor layer (pointer-events: none, behind content)
js/app.js             router (#/name → js/views/name.js), re-render on data change, full screen, service worker
js/github.js          Contents API client, token storage, redact()
js/store.js           cache + offline queue + 3 s batching + polling + conflict retry (class Store, singleton `store`)
js/merge.js           pure: applyOps(remote, pending) merge-by-id, commitMessage()
js/schema.js          pure: ids, NY-time dates, day math, chore recurrence (nextDue/completeChore)
js/ui.js              h(), icon(), toast(+Undo), sheet(), confirmSheet(), stepper()
js/views/*.js         one module per screen: export title, files, render(root, { store, navigate, rerender })
demo/*.json           made-up sample data ("@+2" = today + 2 days), used by "Try with sample data"
tests/                *.cases.js shared by tests/index.html (browser) and run.test.js (node --test)
sw.js                 offline: network-first cache of this folder's files; never touches api.github.com
```

## Data flow

Views read synchronously: `store.items('groceries')`, `store.settings()`. They write with `store.put(file, item, { verb, name })`, `store.remove(file, id, label)`, `store.setSetting(key, value)`. The label feeds the commit message (`groceries: checked milk, eggs (laptop)`). Writes show at once. They commit about 3 s after the last tap, as one commit per file. `app.js` re-renders the current view when any of its `files` change, but waits while an input inside the view has focus.

Data schemas are documented in the data repo's CLAUDE.md and `schemas/`. When a schema changes, update the data repo's schema, `validate.py` and CLAUDE.md, plus `demo/*.json` here.

## Tests

Open `home/tests/index.html` from a local server (`python -m http.server` in the repo root, then `http://localhost:8000/home/tests/`). It runs every suite, including the sync suite against a fake GitHub. `node --test home/` runs everything except the sync suite. When you add a site file, add it to `SITE_FILES` in `tests/suites.js` and `SHELL` in `sw.js` (and bump `CACHE` there).
