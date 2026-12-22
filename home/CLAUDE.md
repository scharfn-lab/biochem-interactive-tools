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
js/schema.js          pure: ids, NY-time dates, day math, chore recurrence (nextDue/completeChore/reopenChore), friendlyDate
js/themes.js          seasonal themes: THEME_RANGES (edit dates here), PALETTES, decorations, emblems, preview
js/people.js          people + "both" from settings (names, colors); never hard-code a person
js/grocery.js         pure: item matching (plurals), parseEntry("2 lb chicken"), aisle guessing, planAdd (merge duplicates)
js/calendar.js        pure: events per day (multi-day, midnight endings), time labels, agenda, month grid
js/countdowns.js      pure: next date of each countdown (fixed day, nth weekday, Easter, one-time), calendar markers
js/weather.js         Open-Meteo forecast (only the town's lat/long is sent), cached in localStorage hd:weather, refreshed every 30 min
js/screen.js          night mode (dim between two times, tap to brighten 5 min) and the screen wake lock
js/menu.js            pure: week dates, menu slots, and the menu → grocery link (addMealToGroceries / removeMealFromGroceries)
js/ui.js              h(), icon(), toast(+Undo), sheet(), confirmSheet(), stepper(), segmented(), suggestInput(), swipeToComplete(), fitList()
js/views/*.js         one module per screen: export title, files, render(root, { store, navigate, rerender })
demo/*.json           made-up sample data ("@+2" = today + 2 days), used by "Try with sample data"
tests/                *.cases.js shared by tests/index.html (browser) and run.test.js (node --test)
sw.js                 offline: network-first cache of this folder's files; never touches api.github.com
```

## Data flow

Views read synchronously: `store.items('groceries')`, `store.settings()`. They write with `store.put(file, item, { verb, name })`, `store.remove(file, id, label)`, `store.setSetting(key, value)`. The label feeds the commit message (`groceries: checked milk, eggs (laptop)`). Writes show at once. They commit about 3 s after the last tap, as one commit per file. `app.js` re-renders the current view when any of its `files` change. A focused quick-add box keeps its focus and text. Any other focused field delays the re-render until it loses focus.

Data schemas are documented in the data repo's CLAUDE.md and `schemas/`. When a schema changes, update the data repo's schema, `validate.py` and CLAUDE.md, plus `demo/*.json` here.

## Tests

Open `home/tests/index.html` from a local server (`python -m http.server` in the repo root, then `http://localhost:8000/home/tests/`). It runs every suite, including the sync suite against a fake GitHub. `node --test home/` runs everything except the sync and view suites (they need a browser). When you add a site file, add it to `SITE_FILES` in `tests/suites.js` and `SHELL` in `sw.js` (and bump `CACHE` there).

## Screen conventions

- **Home never scrolls.** Every list on it sits in a fixed-height card, and `fitList()` hides what doesn't fit, then shows "+N more".
- **People** always appear as a colored dot or bar plus the name. Each row sets the `--who` CSS variable to the person's color.
- **Quick-add boxes** use `suggestInput()`. They carry `data-focus-key`, so focus and typed text survive a re-render.
- **Destructive actions** (delete, clear checked) happen at once and show a toast with Undo, which puts the same items back with the same ids.
- The view tests (`tests/views.cases.js`) render screens into a hidden box and tap their buttons against an isolated test store. Add a case when you add a screen.

## Seasonal themes

- **Changing dates:** edit `THEME_RANGES` at the top of `js/themes.js`. Endpoints are `"MM-DD"` or `"memorialDay±N"`, and a range may wrap past New Year. `tests/themes.cases.js` checks every day from 2025 to 2040 for gaps and overlaps.
- **Palettes:** palettes live in `PALETTES` as plain colors, and the contrast test checks every pair at WCAG AA. Cards stay light in every theme.
- **Text on the page background:** text placed directly on the background must use `--on-bg` / `--on-bg-muted` and have `background: var(--bg)`, so decorations never pass behind it (see `.section-title` and `.toolbar > .muted`).
- **Decorations:** `decorFor()` builds them, they draw in `#decor` (behind everything, `pointer-events: none`), and they hold still under reduced motion.
- **Birthday themes:** `birthdayA` and `birthdayB` are generic. Whose birthday each one is comes from `settings.people[].theme`. Never put names in this repo.

## Menu and groceries

- A grocery item's `fromMeals` lists the menu slots that asked for it. Each entry's `qty` is what that slot actually added (null if it changed no amount), so clearing the slot subtracts exactly that.
- Clearing or swapping a slot deletes only items that are unchecked, not added by a person (`manual: false`), and wanted by no other slot. Everything else just loses that slot's entry. All of this lives in `js/menu.js`, with tests in `tests/menu.cases.js`.
- Deleting a library meal turns the menu slots that used it into plain text (`detachMeal`), because `validate.py` rejects menu slots that point at a missing meal.
- "Add ingredients to groceries" is a per-device switch (`localStorage['hd:menu:addIngredients']`), not a setting, because it's a habit of whoever is using that screen.
- **Menu page layout:** dinners only, Monday to Sunday down the left, and the shopping list on the right. Breakfast and lunch stay in the data but aren't shown. Each saved meal's ingredients are toggle chips (`toggleIngredient`), and each one adds or removes one item for that dinner. The right panel is `views/groceries.js`'s own `render()` in a panel. **Menu and Groceries are one tab:** there is no Groceries nav button, and `#/groceries` is an alias for `#/menu` (`ALIASES` in app.js). The whole app is drawn at 75% (`--ui-scale` on body, with the height divided back out), and the Menu page at 50% of the original (`.menu-panel > *`). The user asked for both and finds the smaller buttons fine to tap. The shopping panel shows an Add button (typing happens in a window) and the first 7 staples (`QUICK_COUNT`). A staple with `options` (Milk → Whole milk, 2% milk, …) opens a window instead (`openOptionsSheet`): any number of kinds can be picked, each is added as its own item in the staple's aisle, and one Undo takes them all back. Both panels scroll on their own, and `keepScroll()` keeps their positions across re-renders.

## Calendar

- `calendar.json` is written only by the data repo's Action (`scripts/fetch_calendar.py`, every 15 minutes) and the dashboard never writes it. Times arrive already in New York time with an offset, so `js/calendar.js` reads dates and clock times straight from the text and never converts time zones.
- A failed feed keeps its last events and sets `sources[].ok: false`. The Calendar screen shows a notice when that happens.

## v2 draft (`v2/`)

A second layout at `…/home/v2/`, modeled on the user's "superscreen" template: a left rail of nine tabs (Home, Calendar, To Do, Food, Projects, Subscriptions, Notes, Photos, Settings), paper-and-ink colors (Archivo + Instrument Serif from Google Fonts), and one 1920×1080 stage that `v2/js/app.js` zooms to fit via `--ui-scale`. It reads and writes the same data through the same `js/` modules, so changes show on both pages. The main dashboard stays the default until the user decides.

- **Own views:** `v2/js/views/home.js` (top row: clock, weather with the next 8 hours, joke ⇄ daily summary; middle row: the next 7 dinners and evening activities on the left, Shopping and To Do side by side on the right (`.v2-lists`); bottom row: today's schedule in one lane per person plus Together, and a photo tile that fades to a random other album photo every 10 s (`randomOther()`, tap for another; the round button in its top-right corner opens the Photos tab), photo only, no slideshow controls, never cropped: `object-fit: contain` on a dark panel), `calendar.js` (a 7-day week with forecasts by default; Agenda and Month are `js/views/calendar.js` driven through its exported `calendarUi`, under the same `.v2-cal-bar` toolbar so the Month · Week · Agenda switch never moves), and `todo.js` (to-dos and chores in three columns that scroll on their own: Today (due or overdue, then Anytime and Done today), This week (1–7 days out), This month & beyond (8+ days); chores marked ↻; dates read "due tomorrow", "due Tuesday", "Due Jan 1" via `dueDay()`, never "next").
- **Monday-first weeks:** Home's dinner and evening strips and the Calendar week always run Monday → Sunday via `upcomingWeek()` in `js/schema.js`: each column is that weekday's next date (today counts), so no column is ever in the past (on a Wednesday, Monday and Tuesday are next week's, and the boxes show their dates). Today is marked in a fixed red, `--today` in v2.css, not the seasonal `--accent`.
- **Shared views:** Food is `js/views/menu.js`, Notes and Settings are the main ones. `ALIASES` maps their old names (todos, chores, menu, groceries).
- **Colors:** `body.v2` resets the page colors to paper, while the seasonal theme still sets `--accent*`, the strip (`.v2-strip` reuses `.topbar::after`), the emblem and decorations.
- **Schedule lanes** (`v2/js/lanes.js`, pure): owner = `settings.laneOverrides[event.id]`, else `settings.calendarOwners[source]`, else Together. Tapping an event moves it and `moveEvent()` prunes overrides for events no longer on the calendar.
- **Evening activities** (`settings.evenings`, logic in `v2/js/evenings.js`, pure): a strip of 7 boxes under the dinners on Home. `weekly` is each weekday's usual plan (missing = TBD) and `dates` holds one night's change (`null` = TBD that night). Tapping a box opens `editEvening()`: activity (with one-tap chips of the usual activities), details (placeholder = the plan's `prompt`, e.g. "Select movie"), and a "Use this every <weekday> from now on" checkbox, which sets `weekly` and drops later one-night changes on that weekday. One-night changes older than a week are pruned on save. The household's actual plan lives in the data repo, never here.
- **Today in brief** (`v2/js/brief.js`) is one person at a time (tap to switch), in three sections: Calendar (their events plus Together ones), Dinner, Weather. It takes turns with the joke and is built on the page from data already loaded. Nothing is sent anywhere. **Jokes** are in `v2/js/jokes.js`, one per day.
- **Projects** (`projects.json`, logic in `v2/js/projects.js`): status, owner, finish-by week or month (buttons only, `finishOptions()`), and at most 5 steps (`MAX_STEPS`). The user doesn't want typing here: steps and new projects come from a phone via Claude.
- **Subscriptions** (`subscriptions.json`, logic in `v2/js/subscriptions.js`): passes (whose: person or both) and streaming (whose: person or other), renew/cancel, renewal date (`!Enter Renewal Date!` while missing), and price (`priceEstimate: true` until someone confirms it). Anything renewing within 14 days shows on Home's To Do card. Layout: Passes in the left column, Streaming in the right; each row has the name and price on top with small whose buttons under it, and the date box with Renew/Cancel under it on the right, so all of them fit without scrolling.
- **Photos** (`v2/js/views/photos.js`, tab between Notes and Settings): a slideshow of `photos.json`, which only the data repo's Refresh photos Action writes (from the shared album in its `PHOTO_ALBUM_URL` secret, every 6 hours; see SETUP.md §4b). The page never writes it. Google image URLs are sized with `sized()` (`=w1920-h1080`, thumbnails `=w240-h180-c`) and loaded with `referrerpolicy="no-referrer"`. It advances every 5 s; ‹ › and the thumbnail strip jump. Demo photos are drawn SVGs in `demo/photos/`. The rail's tabs are 90px tall so nine fit.
- Monthly chores can repeat every N months (`recurrence.every`), used for the AC filter.
- Tests: `tests/v2.cases.js`. The v2 files are listed in `SITE_FILES` for the security scan. They're not in `sw.js`'s offline shell yet.
