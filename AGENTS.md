# AGENTS.md

Long-lived memory for agents working in this repo. Read it first. Append to "Learned"; never rewrite.

## What this is
Personal single-user macro tracker. Vite + TypeScript (strict), no framework, Vitest for units.
Data lives in localStorage under a versioned key (`macro-tracker:entries:v1`); changing the shape
needs a migration, never a silent reset.

## Conventions
- Pure logic in `src/macros.ts` with unit tests; DOM code in `src/main.ts` stays thin.
- Build DOM with `textContent` / `createElement`, never `innerHTML` with user data.
- Dates are local `yyyy-mm-dd` strings (`toLocaleDateString("en-CA")`).
- Done means `npm run build` and `npm test` both pass.

## Pipeline
This repo runs the Kiro agent pipeline: see `.kiro/agents/pipeline-*.json` and `scripts/gate.py`.

## Learned

- 2026-12-06 — ~~**Product principle: extremely simple.** This is a personal macro counter, not a
  nutrition platform. One screen, no router, no framework, no accounts, no charts, no history UI.
  Fewer features done well beats more features. Today's protein/carbs/fat/alcohol as four running
  numbers, +/- adjustment, saved foods, three daily goals. Before adding anything, ask whether it
  could be removed instead; if a feature needs a second screen or a new dependency, the answer is
  no.~~
  **SUPERSEDED 2026-12-06** by the owner's revised product principle recorded at the end of this
  section ("Product principle (ACTIVE, set by the owner 2026-12-06): extremely simple, a few short
  pages"). The one-screen / no-charts clauses no longer apply. Kept for date history only — do not
  judge code against this bullet.
- 2026-12-06 — Storage is versioned and migrations never drop data. v1 (`macro-tracker:entries:v1`,
  a flat `Entry[]`) folds into v2 (`macro-tracker:state:v2`, `{version, days, saved, goals}`) where
  each day holds running gram totals. Migration runs only when no v2 record exists, so it cannot
  double-count, and the v1 key is left byte-for-byte intact as the backup. Anything read from
  localStorage goes through `coerceState`, which is total: malformed input yields empty state
  instead of throwing.
- 2026-12-06 — Daily reset needs no scheduler: days are keyed by local date and an unseen key reads
  as zeros. `main.ts` only re-checks `localDay()` on an interval and on `visibilitychange`.
- 2026-12-06 — Gram numbers are clamped to `>= 0` and rounded to one decimal in `adjust()`, which is
  the single place subtraction happens. That is what keeps a number from ever going negative.
- 2026-12-06 — No DOM test environment is installed (vitest runs in node, no jsdom/happy-dom), so
  `tests/markup.test.ts` guards the `index.html` element-id contract by reading the files as text.
  It is the cheapest way to catch a missing `getElementById` target without adding a dependency.

- 2026-12-06 — ~~Product principle: this app is an **extremely simple** personal macro counter. One
  screen, no router, no framework, no accounts, no charts, no history UI. Fewer features done well
  beats more features. Before adding anything, ask whether it fits on the one screen; if it needs
  navigation, it does not belong here.~~
  **SUPERSEDED 2026-12-06** by the revised product principle at the end of this section. Navigation
  between a few short pages is now required, and a goal bar graph is now required. Kept for date
  history only — do not judge code against this bullet.
- 2026-12-06 — Build quirk: `tsconfig.json` sets `types: ["vitest/globals"]`, which excludes
  `vite/client`, so `import "./style.css"` from `src/*.ts` fails `tsc --noEmit` with TS2882
  (verified with the repo's own tsc 7.0.2). Reference CSS from `index.html` with
  `<link rel="stylesheet">`, or add `"vite/client"` to the `types` array.
- 2026-12-06 — `vitest.config.ts` sets no `environment` and neither jsdom nor happy-dom is
  installed, so tests run in node. Keep unit tests DOM-free and test storage by passing a fake
  `Storage` into the `store` parameter that `src/storage.ts` already exposes.
- 2026-12-06 — Storage versioning rule in practice: an old key is a backup, not garbage. The v1 key
  `macro-tracker:entries:v1` stays in place after migration to `macro-tracker:state:v2`; nothing
  ever writes or deletes it. Presence of the newer key is what prevents a migration running twice.
- 2026-12-06 — Correction to the bullet above about the v1 key: the implementation on
  `agent/simple-macro-counter` copies the raw v1 JSON verbatim to `macro-tracker:entries:v1:backup`
  and then removes `macro-tracker:entries:v1` (`src/storage.ts`, `loadState`). Either shape is
  acceptable; the invariant that matters is that the original JSON string survives somewhere
  untouched, and that the presence of the v2 key is what stops a second migration.
- 2026-12-06 — The bullet directly above is wrong; this one is checked against the code. `loadState`
  in `src/storage.ts` only ever *reads* `macro-tracker:entries:v1` (`store.getItem(V1_KEY)`): there
  is no `macro-tracker:entries:v1:backup` key and no `removeItem` call anywhere in `src/`, so the v1
  payload is left byte-for-byte intact, which `tests/storage.test.ts` ("leaves the raw v1 payload
  untouched as the backup") asserts. The presence of `macro-tracker:state:v2` is the only thing
  preventing a second migration, and a v2 payload that cannot be read is parked verbatim under
  `macro-tracker:state:v2:corrupt` before it is replaced. Also: the "extremely simple" product
  principle was recorded twice in this section; both copies are now struck through and superseded.
  The single authority is the ACTIVE principle bullet at the end of this section — do not add a
  further copy of either the old or the new wording.

- 2026-12-06 — `tsconfig.json`'s `include` is `["src","tests"]`, so `vite.config.ts`,
  `vitest.config.ts` and any `.js` file under `src/` are never seen by `tsc --noEmit` (`allowJs` is
  false). Node builtins are therefore safe in `vite.config.ts` — **but only while no test imports
  it.** A test doing `import { x } from "../vite.config"` pulls the config into the program and
  fails the typecheck with `TS2591: Cannot find name 'node:fs' / 'node:crypto' / 'process'`, because
  `node_modules/@types` holds only `chai`, `deep-eql` and `estree`; there is no `@types/node`.
  Verify build config from tests by importing it as text (`../vite.config.ts?raw`), not as a module.
- 2026-12-06 — Fix for the TS2882/`import.meta.env` gap recorded above: add a one-line
  `src/vite-env.d.ts` containing `/// <reference types="vite/client" />`. Verified with tsc 7.0.2
  that this makes `import.meta.env.BASE_URL`/`PROD` and side-effect CSS imports typecheck, needs no
  `tsconfig.json` edit, adds no dependency (vite is already a devDependency), and does **not**
  collide with the `declare module "*?raw"` in `tests/raw.d.ts` — ambient module declarations merge.
  Without it, `import.meta.env` fails as `TS2339: Property 'env' does not exist on type 'ImportMeta'`.
- 2026-12-06 — Vite 8.4.1 base behaviour, verified by building with `VITE_BASE=/sub/`: references to
  `public/` files written in `index.html` (`<link rel="manifest" href="/manifest.webmanifest">`,
  apple-touch-icon, and `/src/*` entries) are rewritten with the base automatically, and
  `import.meta.env.BASE_URL` is inlined as a string literal. **Files inside `public/` are copied
  byte-for-byte with no `%ENV%` substitution** — a `%BASE_URL%` written inside a public file stays
  literal in `dist/`. So a web app manifest in `public/` must use URLs relative to itself (`"./"`),
  which the manifest spec resolves against the manifest URL and which is therefore correct under any
  base.
- 2026-12-06 — A valid, fully opaque PNG can be produced with nothing but node 22's `node:zlib`:
  write IHDR with colour type 2 (truecolour RGB, so the file has no alpha channel at all), one IDAT
  of `deflateSync` over scanlines each prefixed with filter byte 0, then IEND, with a hand-rolled
  CRC32 table. A 180x180 icon comes out at 462 bytes and `file(1)` reports
  "PNG image data, 180 x 180, 8-bit/color RGB, non-interlaced". That is how `apple-touch-icon` art
  gets committed here without adding an image dependency.
- 2026-12-06 — iOS input-zoom trap in `src/style.css`: the `input` rule uses `font: inherit`, and
  the saved-food and goals fields are wrapped in `<label>` which sets `font-size: 0.85rem`, so those
  8 fields compute to 13.6px and iOS Safari zooms the page on focus. The 4 `.adjust` fields inherit
  16px from `body` and are fine. Fields need an explicit `font-size: 1rem`, not `inherit`.
- 2026-12-06 — Testing CSS as text needs `css: true` in `vitest.config.ts`. Vitest does not process
  CSS by default, and that short-circuit happens before the `?raw` loader, so
  `import css from "../src/style.css?raw"` resolves to an **empty string** (measured: length 0, and
  `?inline` is 0 too) and every assertion on it passes vacuously. With `css: true` the same import
  returns the real 5.3 kB of text. No query can dodge it, because vite's CSS test matches the path
  before the `?`. Reading the file with `node:fs` instead fails `tsc` (no `@types/node`).
- 2026-12-06 — The dev server does **not** 404 an unknown path: `npm run dev` answers `/sw.js` with
  the SPA fallback, `200 text/html`. So a service worker registration must be guarded by
  `import.meta.env.PROD` (false in dev) rather than relying on a failed fetch; without the guard the
  browser tries to install the HTML page as a worker and logs a MIME-type error on every reload.
  The emitting plugin is `apply: "build"`, so there is no worker in dev at all, and `vite preview`
  is where offline behaviour gets tested.
- 2026-12-06 — Service-worker precache trap, measured not guessed: `cache.addAll(urls)` stores each
  response under a request built from a *plain URL string*, which sends no `Origin` header, but the
  browser fetches the module script and the `crossorigin` stylesheet in **CORS mode**, which does.
  `vite preview` answers `Vary: Origin` (`curl -sI .../assets/index-*.css` → `Vary: Origin`), so the
  stored entry is a non-matching variant and a variant-sensitive lookup misses: offline reload after
  a single online visit died with `net::ERR_FAILED` on the CSS and JS, rendering an unstyled page of
  zeros while localStorage still held the day. The fix is `cache.match(request, { ignoreVary: true })`
  in `src/sw.js` — correct here because every precached URL is same-origin and content-hashed, so the
  URL is the only identity that matters. Both lookups also go through `(await caches.open(CACHE))`
  rather than the origin-wide CacheStorage search, which scans every cache on the origin and would
  let a co-tenant app answer for our shell. Loading the page twice online hides the bug (the second
  load re-stores the asset under an Origin-bearing request), which is why a casual manual check passes.
- 2026-12-06 — A stub is only worth the fidelity it has: `scripts/check-sw.mjs` reported 14/14 on the
  build that was broken above, because its fake Cache was a `Map` keyed by absolute URL and could not
  model `Vary` at all. It now stores the request next to the response, honours `Vary`/`ignoreVary`,
  and asks for subresources in `mode: "cors"` like a browser does — so it fails 17/19 on the old
  worker and passes 19/19 on the fixed one. It self-starts `vite preview` (needs `--bypass-lock`:
  vite 8 refuses a second preview per project) and runs as `npm run check:sw`, kept out of
  `npm test` because it needs a build and a server. It still cannot replace a browser.

- 2026-12-06 — **Product principle (ACTIVE, set by the owner 2026-12-06).** This supersedes both
  struck-through "one screen, no router, no charts" bullets above. The app is still **extremely
  simple and personal**, but it is now **split into a few short pages so each section fits on an
  iPhone screen with minimal or no scrolling**. Judge all new code against this bullet.
  - Pages: **Today** (totals + bar graph), **Add** (+/- for protein, carbs, fat, alcohol, and the
    standard-drink button), **Foods** (saved foods/meals: add to today, create, delete), **Goals**
    (calorie, protein, carbs, fat goals). Navigation is a **bottom tab bar**: thumb reachable,
    respects the home-indicator safe area, 44px minimum targets. Routing is the **URL hash**
    (`#today`, `#add`, `#foods`, `#goals`) so the back gesture and reload work and the installed
    home-screen app opens on Today. Focus moves to the page heading on tab change. Each page fits a
    375x667 viewport (iPhone SE) without scrolling in the common case; the Foods list may scroll
    when long.
  - Graphs are **required, not forbidden**: a bar graph of today's calories, protein, carbs and fat
    against their goals, in plain HTML/CSS or inline SVG. Over-goal must be visibly different from
    under-goal **and never by colour alone** (a text label too). Every bar carries a text
    equivalent such as "Protein 120 of 160 g, 40 g left". Alcohol is a number only, no bar, no goal.
  - **Calories always come from macros** — 4 kcal/g protein, 4 kcal/g carbs, 9 kcal/g fat,
    7 kcal/g alcohol. There is never a direct calorie entry field. The user sets a daily **calorie
    goal** and sees consumed / goal with remaining or over.
  - Still forbidden: no framework, no router library, no chart library, **no new runtime
    dependencies**, no accounts, no server, no history UI. Adding a page is allowed; adding a
    dependency is not.
  - Everything that already works stays working: offline service worker (its precache list must
    include any new asset), installability, the v1 -> v2 migration, the 0-floor on every gram
    number, and the existing tests. Adding the calorie goal is a **state migration**: add the field
    with a sensible empty default and keep existing goals and days. Never drop data.

- 2026-12-06 — Baseline on `agent/pages-tabs` (HEAD 95efeee), measured not assumed: `npm test` is
  **162 tests in 4 files** (`storage` 20, `markup` 46, `pwa` 33, `macros` 63) and `npm run build`
  is clean, emitting `dist/sw.js` with `CACHE = "macros-v1-a2a8591d"` and a 5-entry `PRECACHE`
  (`/`, the hashed `.css`, the hashed `.js`, `/apple-touch-icon-180.png`,
  `/manifest.webmanifest`). `scripts/check-sw.mjs` contains **18** `check(...)` calls, so a healthy
  `npm run check:sw` reports 18/18, not 19/19 as an earlier bullet implied.
- 2026-12-06 — The iOS input-zoom trap recorded earlier is **fixed and pinned**: `src/style.css`'s
  `input` rule (lines 155-168) sets an explicit `font-size: 1rem` and no longer uses
  `font: inherit`, and `tests/pwa.test.ts` asserts exactly that plus `min-height: 2.75rem`. The
  `font: inherit` that remains at line 176 is on `button`, which cannot trigger focus zoom. Rule
  for new CSS: never set `font-size` below `1rem` on any `input`, because `label` is `0.85rem` and
  most fields are wrapped in one.
- 2026-12-06 — `tests/markup.test.ts`'s "has no history UI" case asserts that `src/main.ts`
  lowercased contains none of `history`, `chart`, `calendar`. That makes it a **hard constraint on
  routing**: `history.pushState` / `history.replaceState` cannot be used, so hash routing must go
  through `<a href="#…">` plus a `hashchange` listener and `location.hash`, and nothing in the DOM
  layer may be named `chart`. It also means an unknown hash cannot be redirected without pushing a
  history entry, so the chosen behaviour is to render the default page and leave the URL alone.
- 2026-12-06 — `src/vite-env.d.ts` (`/// <reference types="vite/client" />`) is present, so the
  TS2882 side-effect-CSS-import trap is already neutralised on this branch and `import.meta.env`
  typechecks. The stylesheet is still delivered by `<link rel="stylesheet" href="/src/style.css">`
  from `index.html`, and both `tests/markup.test.ts` and `tests/pwa.test.ts` assert that exact
  href, so moving it to a JS import would fail two tests even though it would now compile.
- 2026-12-06 — `coerceState` in `src/macros.ts` **ignores `src["version"]` entirely** and always
  stamps `STATE_VERSION` on its result. So bumping `STATE_VERSION` alone changes nothing at read
  time; a real format change would need explicit version gating plus a new key, and a new key
  would stop `macro-tracker:state:v2` from being the thing that blocks the v1 migration, which is
  how double-counting is currently prevented. Prefer deriving new values over storing them.
- 2026-12-06 — Verified arithmetic for the linked goal model (`4p + 4c + 9f`, ratio preserved,
  whole grams): scaling the macro goals to a new calorie target and distributing the *delta* in
  proportion to each macro's share of goal calories are the **same arithmetic**
  (`k_i + (T − K)·s_i = T·s_i`), so with a target clamped to `[0, 8000]` and non-negative shares no
  macro goal can ever be driven negative from the calorie field. The visible "spill-over" case is a
  macro already sitting at 0: its share is 0, it stays 0, and the others absorb the whole target
  (e.g. `{0, 200 g, 60 g}` retargeted to 2000 kcal → `{0, 299 g, 90 g}` = 2006 kcal). The clamp
  branch is still worth implementing so the split function is total for a corrupt share vector.
- 2026-12-06 — A calorie-goal cap of **8000** is not arbitrary: `8000 / 4 === MAX_INPUT_GRAMS`
  (2000), so even a 100%-protein or 100%-carb split lands at exactly the existing per-field gram
  ceiling and the calorie clamp can never fight the gram clamp. Rounding each macro to whole grams
  and then recomputing kcal from the rounded grams drifts from the typed value by at most 8.5 kcal
  in theory (three half-gram roundings: `0.5·4 + 0.5·4 + 0.5·9`); measured drift across
  `t ∈ {0,1,7,50,999,2000,2003,8000}` was `−2 … +4`.
- 2026-12-06 — The service worker's precache list needs **no manual maintenance**: `vite.config.ts`
  `generateBundle` takes every bundle key except `index.html` plus every file in `publicDir`
  (`readdirSync`), and the cache name is `macros-v1-${sha256(precacheList).slice(0,8)}`. Any asset
  that is either bundled or in `public/` is therefore cached automatically, and any change to
  `src/main.ts` or `src/style.css` moves the content hashes and so bumps the cache version with no
  edit to `src/sw.js`. The one gap: changing **only** `index.html` does not move the cache name,
  because `index.html` is filtered out of the hashed list — safe in practice because navigations
  are network-first. Also: a second HTML entry would be precached as a plain asset, so keep the app
  to one HTML file.
- 2026-12-06 — `env(safe-area-inset-bottom)` is **0** on an iPhone SE (physical home button, no
  home indicator), so a bottom tab bar cannot rely on the inset for breathing room. Working
  vertical budget at 375×667: visible viewport ≈ 647 px installed (standalone, 20 px status bar)
  and ≈ 568 px in a Safari tab; a 44 px tab target with 4 px padding each side and a 1 px top
  border costs 53 px; with `main`'s 16 px top padding that leaves ≈ **499 px of content in a Safari
  tab**, which is the binding constraint. Notched phones cost 53 + 34 = 87 px but start from 844.

- 2026-12-06 — A `not.toContain` markup assertion also matches **HTML comments**. The first
  `index.html` for the tab bar carried the comment "Plain links, not role=\"tablist\": …" and that
  failed the new `expect(html).not.toContain('role="tablist"')` case even though no element had the
  role. Same class of trap as the `history`/`chart`/`calendar` ban in `tests/markup.test.ts`, which
  reads `src/main.ts` as raw text and so counts prose in comments too. Rule: when a test forbids a
  string anywhere in a file, do not name that string in a comment in that file — describe it
  ("not the ARIA tabs pattern", "no navigation-entry writes") instead.
- 2026-12-06 — Turning the single screen into `<section class="page">` blocks made the old global
  `section { margin-top: 1.5rem }` indent every page by 1.5 rem, which no test catches and which
  silently eats 24 px of a 499 px budget. Element-selector rules written for a one-screen layout
  (`section`, `h2`) have to be re-checked or deleted when the document structure changes; both were
  dead or harmful here and were removed.
- 2026-12-06 — Vertical budget actually used by the four pages at 375 px, measured by adding up the
  CSS box model (no headless browser is installed on this machine, so this is calculated, not
  rendered): a goal bar row with the "112 / 150 g" line and the "38 g left" note stacked costs
  ≈ 110 px, which puts four bars plus the heading and the alcohol line at ≈ 557 px — over budget.
  Putting the two text lines side by side in a two-column grid (`.bar-row { grid-template-columns:
  1fr auto }`, note right-aligned) drops a row to ≈ 86 px and the page to ≈ 462 px. The Goals page
  is bounded by the length of `#goals-hint`: every ~50 characters of hint copy is another 20 px.
- 2026-12-06 — `npm run check:sw` on `agent/pages-tabs` reports **19/19**, not the 18/18 recorded
  in an earlier bullet; `scripts/check-sw.mjs` gained a check since that measurement. The number to
  assert is "no failures", not a fixed total.
- 2026-12-06 — Measured drift of the linked-goal split: across starting goals
  `{0,0,0}`, `{150,200,67}`, `{0,200,60}`, `{1,1,1}` and targets
  `{0,1,7,50,999,2000,2003,8000}`, `|goalCalories(setCalorieGoal(g,t)) − t|` peaked at **7 kcal**
  against the theoretical bound of 8.5 (three half-gram roundings). 11 is the number the unit test
  asserts, so it has real headroom. The ratio is preserved to within 0.002 of the old share, not
  exactly, because each macro is rounded to a whole gram independently — assert a tolerance, not
  `toBeCloseTo(x, 3)`, which is tighter than whole-gram rounding allows.

- 2026-12-06 — Splitting one screen into `hidden` pages silently broke feedback: `commit()` writes
  only nodes inside `#page-today` and `#page-add`, and `.page[hidden] { display: none }`, so a tap
  on the Foods page's Add button changed nothing on screen and announced nothing — a second tap
  double-added the food. The fix is **one status line per page**, each with its own
  `aria-live="polite"` (`#add-status`, `#foods-status`, `#goals-status`; Today already has `.bars`).
  That is not a competing-live-region problem precisely because an inactive page carries `hidden`
  and a hidden node is out of the accessibility tree: `aria-live=` appears 4 times in `index.html`
  and exactly once per page section, which `tests/markup.test.ts` now pins. Rule for any new page:
  if an action's only visible result is painted on a different page, that page needs its own status
  node. Collapse it while empty with `min-height: 0` on `:empty` and **never `display: none`** —
  a region the screen reader never registered will not announce the text when it arrives.
- 2026-12-06 — Clamping a *target* inside a setter makes an increment button decrease the value
  whenever the current value can exceed the clamp. `stepCalorieGoal` fed `goalCalories(g) ± 50`
  into `splitCalories`, which caps the target at `MAX_GOAL_CALORIES` (8000), but three gram fields
  each accepting `MAX_INPUT_GRAMS` (2000) can imply 34000 kcal, so from `{300,1200,300}` (8700
  kcal) **both** buttons returned 8000 and "+" lowered the goal by 700. Guard the direction, not
  just the range: above the cap "+" returns `goals` untouched, "-" steps down from
  `min(current, cap)`, and a trailing `sign === 1 && goalCalories(next) < current` check absorbs
  the whole-gram rounding near the cap. Whenever a function clamps, test the region *outside* the
  clamp — the existing invariant sweep only reached 2003 kcal, a quarter of the ceiling.
- 2026-12-06 — Vertical budget, recalculated for the Goals page at 375×667 (still CSS box-model
  arithmetic; no browser on this machine): a Safari tab shows ≈568px and the fixed tab bar costs
  `4 + 44 + 4 + 1 = 53px`, so `main`'s `padding-bottom` only needs `3.5rem + 0.5rem` = 64px — the
  earlier `+ 1rem` reserved 72px and was 19px more than the bar occupies. The expensive part was
  the layout, not the copy: a `.goal-label` with `grid-column: 1 / -1` costs `19.72 + 6.4` = 26px
  per row, so moving the label onto the control line (`grid-template-columns: 4.5rem 1fr auto auto
  auto`) saved 104px across four rows and took the page from 8–28px over to 448px against 568.
  Copy trims are worth ~20px a line and run out fast; a row-level layout change is where the real
  height is.
- 2026-12-06 — Baseline after round 2 on `agent/pages-tabs`: `npm test` is **326 tests in 4 files**
  (macros 146, markup 114, pwa 46, storage 20), `npm run build` clean, `npm run check:sw` 19/19.
  Confirmation copy now lives in `src/macros.ts` as pure functions (`amountsText`, `addedFoodText`,
  `adjustedText`, `goalsSavedText`, …) next to `goalText`/`barLabel`, which is what lets UI strings
  be unit tested in node with no DOM. Keep new user-facing sentences there, not inlined in
  `src/main.ts`.

- 2026-12-06 — Baseline on `agent/run-6` before round-6 changes: `npm test` is **326 tests in 4 files** (macros 146, markup 114, pwa 46, storage 20), `npm run build` clean. Five planned changes: (1) macro-anchored rebalancing on the Goals page — a new `setMacroGoalAnchored(goals, key, grams)` keeps `goalCalories` fixed and redistributes freed/required kcal between the other two macros proportionally; (2) range sliders under each goal field replacing +/− buttons (calories 0–5000 step 50; protein/carbs 0–500 step 5; fat 0–250 step 5); (3) calorie display per saved food row on the Foods page; (4) a full log of additions on the Today page — `AppState.days` changes from `Record<string, DayTotals>` to `Record<string, DayData>` where `DayData = { log: LogEntry[] }`, totals derived by `sumLog`, `STATE_VERSION` bumps to 3, storage key becomes `macro-tracker:state:v3`, and existing v2 days migrate to a single "Earlier" synthetic log entry; (5) unified Add form replacing four separate +/− rows — one form with four fields and one Add button, with a "1 drink = 14 g" hint/fill button, subtract functionality removed (use log Remove instead). The `markup.test.ts` banned-string check (`history`/`chart`/`calendar` in `src/main.ts`) means the Today page log section must never be described as a "log history" in source comments. The service worker precache list needs no manual update — the build plugin auto-discovers assets.
- 2026-12-06 — Meals live in `state.meals` inside the v3 record (added in place, defaults to `[]`
  in `coerceState`). A meal stores copies of its foods (`MealPart`), not ids, so deleting a saved
  food never breaks a meal. Adding a meal writes ONE log entry labelled with the meal name.
- 2026-12-06 — Rows styled `display: grid` ignore the `hidden` attribute; search relies on
  `li[hidden] { display: none }` in style.css. Keep it when restyling lists.

- 2026-12-07 — Baseline on `10-offline-notice-with-reconnect-plus-a-ui` (from 318a1f6), measured:
  `npm test` is **404 tests in 6 files** (macros 185, markup 129, pwa 46, storage 25, meals 10,
  split 9) and `npm run build` is clean.
- 2026-12-07 — A connectivity probe must be a **HEAD** request, not a GET. `src/sw.js:61`
  (`if (request.method !== "GET") return;`) is the first statement in the fetch handler, so a HEAD
  returns before any `caches.open`/`cache.match` and the browser does default networking. A GET is
  answered from the versioned cache first (`src/sw.js:74-86`), and `manifest.webmanifest` is
  precached by `vite.config.ts:44`, so a GET probe resolves **from cache while offline** and reports
  a false "online"; worse, a cache-busting GET that reaches the network lands in
  `cache.put(request, copy)` at `src/sw.js:79-81`, one new entry per probe until the next cache
  version. `scripts/check-sw.mjs:238` ("ignores non-GET") already pins the branch the HEAD relies
  on, so no worker change is needed. Judge "is the network up?" by whether `fetch` **resolves**, not
  by `response.ok`: 404 and 405 still prove the origin answered.
- 2026-12-07 — `tests/markup.test.ts` pins three whole-file counts in `index.html`:
  `aria-live=` 4 (line 304), `class="status"` 4 (309) and `role="alert"` 4 (311), plus exactly one
  `aria-live="polite"` per `section.page` (303). So any new announced region outside the four pages
  must use **`role="status"`** (implicit polite live region, adds to none of those counts) and must
  not reuse `class="status"`. Same file bans `role="tab"`/`role="tablist"` anywhere, and the
  `not.toContain`-matches-comments rule applies to all of them.
- 2026-12-07 — Vertical budget recomputed from the current stylesheet at 375×667 (box-model
  arithmetic; no browser on this machine). Content budget is 568 − 53 (tab bar) − 16 (`main`
  padding-top) = **499px**. Measured: Today 515px and Goals 508px — both already **over** before any
  change. The cheap wins are copy that wraps (the alcohol line is 54 chars at 0.85rem in a 343px
  column = 2 lines = 19.7px; `#goals-hint` is 136 chars = 3 lines) and margins that duplicate a grid
  `gap` (`.goal-slider { margin-bottom: 0.4rem }` and `.split { margin-bottom: 0.6rem }` are both
  direct children of `#goals-form`, which already has `gap: 0.6rem` — 16px of pure waste).
- 2026-12-07 — `.hint-btn` (src/style.css:492) sets `min-height: 1.75rem` = **28px**, under the 44px
  floor. The `button` rule's `min-height: 2.75rem` is pinned by `tests/pwa.test.ts:107-111`, but that
  test reads only the first `\nbutton {` rule, so any later class override is unguarded. When adding
  a small button, re-assert its own rule.
- 2026-12-07 — `applySearch()` in `src/main.ts:612-631` filters `#meal-builder` but discards the
  count at line 627 and never touches `mealBuilderEmpty`, which `renderMealBuilder()` sets from
  `state.saved.length` alone. With foods saved and a query matching none, the builder shows an empty
  list and no message. Also `focusAfterDelete` (255-260) queries `button.remove` without
  `:not([hidden])`, so a delete during an active search can call `.focus()` on a `display:none` row
  and drop focus to `<body>`.
- 2026-12-07 — `tests/pwa.test.ts`'s `rule(selector)` helper is `css.indexOf("\n" + selector + " {")`
  sliced to the next `}`. Any CSS rule a test looks up must be written with the selector at column 0,
  one space, and `{` on the same line. The suite also forbids `@keyframes` and `transition:`
  anywhere in `src/style.css` (lines 265-268), so a "busy"/"checking" state has to be **text**, never
  a spinner.

- 2026-12-07 — The HEAD-probe design above is now implemented and verified end to end.
  `src/main.ts` fetches `${import.meta.env.BASE_URL}manifest.webmanifest?probe=${Date.now()}` with
  `method: "HEAD"`, `cache: "no-store"` and an `AbortController` timeout, and treats the promise
  *resolving* as "the origin answered". Measured against `npx vite preview --bypass-lock`:
  `curl -I '…/manifest.webmanifest?probe=123'` returns `200` with **0 body bytes**, so the probe is
  one round trip with nothing to download. `npm run check:sw` still reports 19/19 and `src/sw.js` is
  byte-identical to the base commit — no worker change was needed, as predicted.
- 2026-12-07 — Adding a `role="status"` region also constrains the **comment above it**. The notice's
  own comment cannot spell `role="status"`, because `count(html, 'role="status"') === 1` is what
  proves there is exactly one such region, and a comment matches a whole-file count the same way it
  matches a `not.toContain`. Describe it as "the status role" in prose instead. Same for the
  `aria-live` / `class="status"` / `role="alert"` strings the counts above pin.
- 2026-12-07 — Markup assertions that run `toContain` on the **raw** `index.html` are
  whitespace-sensitive, so a pinned phrase must live on one source line. Rewrapping `#goals-hint`
  so the line broke between "you" and "typed" kept the rendered text identical and still failed
  `tests/markup.test.ts` ("warns that the calorie total can land a few kcal off the typed value"),
  because the source then held `number you\n          typed`. When trimming copy that a test pins,
  re-flow the lines *around* the pinned phrase, and strip tags plus collapse whitespace
  (`.replace(/<[^>]*>/g, "").replace(/\s+/g, " ")`) in any new length-budget assertion.
- 2026-12-07 — The stylesheet now has one shared focus ring
  (`a:focus-visible, button:focus-visible, input:focus-visible, summary:focus-visible`). It is
  written as a multi-line selector list on purpose: `tests/pwa.test.ts`'s `rule()` helper matches
  `"\n" + selector + " {"`, so a single-line `input:focus-visible, … {` rule would still not collide
  with the `\ninput {` lookup, but keeping each selector on its own line makes that impossible to
  break by reordering. Outlines paint outside the box, so the ring costs **0px** of the 499px budget.
- 2026-12-07 — Vertical budget after this round, by the same box-model arithmetic: Today 495.5px and
  Goals 472.4px (both now under 499px) from the alcohol-line trim (−19.7), the `#goals-hint` trim
  (−19.7) and the two duplicated `margin-bottom`s (−16); Add rose to 337.4px when `.hint-btn` went
  from 28px to 44px. The connection notice costs a flat **67px** when visible
  (`1 + 5.6 + max(44, 2 lines of 0.85rem) + 5.6 + 1 + 9.6 margin`): the 7.5rem `min-width` on
  `#offline-retry` holds its text column at ~193px, where the longest of the four sentences (54
  chars) is 2 lines, so the row stays button-bound in every state. Offline, Today scrolls ~63px and
  Goals ~40px. That is accepted: the notice is a transient state, and a fixed overlay would cover
  either content or the tab bar.
- 2026-12-07 — Baseline after round 1 on `10-offline-notice-with-reconnect-plus-a-ui`: `npm test` is
  **461 tests in 6 files** (macros 214, markup 147, pwa 56, storage 25, meals 10, split 9),
  `npm run build` clean, `npm run check:sw` 19/19 (cache `macros-v1-e0368fd7`).
- 2026-12-07 — Offline notice, verified in a real browser (Playwright chromium-headless-shell
  installed in `/tmp/pw`, outside the repo; not a dependency): writing "Back online." and setting
  `hidden` in the same task means the words are never painted or announced, which is how the
  first pipeline version shipped. `showRestored()` in `src/main.ts` now keeps the strip up for
  `RESTORED_HOLD_MS` (2500) with the Reconnect button hidden, and `showConnection()` unhides the
  `role="status"` region before writing its text one animation frame later. Measured with the
  notice visible: it is 57 px tall plus 0.6 rem margin, so at 375×568 (Safari tab) Today scrolls
  by 80 px and Goals by 39 px while offline; online, every page fits (Today 582 px, slightly over,
  but 19 px better than before this change). To test the Reconnect success path while the
  browser flag still says offline, fulfil the probe with `context.route("**/manifest.webmanifest?probe=*")`;
  a capture `online` listener calling `stopImmediatePropagation` did not stop the app's listener.

- 2026-12-08 — **Owner amendment to the ACTIVE product principle: past days are now viewable.**
  The "no history UI" clause is lifted for one thing only: the **Today page can show any earlier
  day** (same bars and log, read from `state.days`). It is not a new page or route: `viewDay` in
  `src/main.ts` defaults to `today`, the ‹ / › buttons and a native `<input type="date">` (laid
  invisibly over a 44px button face, so iOS opens its own date picker with no script) move it, and
  the hash stays `#today`. Rules: adds always write to `today` and reset `viewDay`; any route change
  resets to today; `›` is disabled on today and the picker's `max` is today; a past day is measured
  against the current goals; Remove works on the shown day. Still no stats/trends/graphs over time.
  Date arithmetic lives in `src/macros.ts` (`shiftDay`, `clampViewDay`, `dayTitle`, …), built from
  a local noon `Date` so DST cannot skip a day; `tests/days.test.ts` walks a full year to pin it.
  The `markup.test.ts` ban on `history`/`chart`/`calendar` in `src/main.ts` was kept (renamed) —
  it still guards hash routing from the navigation-entry API — so describe the feature as "day
  picker" / "past day" in that file.
- 2026-12-08 — **Owner's page-usage ranking — judge layout and effort against it:** Today and
  **Foods are used most** (every meal), **Add a little** (one-off numbers), **Goals almost never**
  (set once). Applied: the tab bar is ordered Today, Foods, Add, Goals (pinned in
  `tests/markup.test.ts`). Spend vertical space and polish on Today and Foods first; do not add
  anything to Today that Goals could hold instead.
- 2026-12-08 — Measured in Playwright at 375×568: the day-nav row is 44px (controls) instead of the
  bare h1's ~31px; with `.day-nav { margin-bottom: 0.4rem }` empty Today is 589px of document height
  vs 582px before. Baseline after this change: `npm test` **481 tests in 7 files**, build clean,
  `npm run check:sw` 19/19. Branch `feat/past-days` was cut from `main` (12f8b66); the stale
  `agent/foods-redesign` branch also points at main and holds nothing.

- 2026-12-08 — **Owner standing instruction: push and merge without asking.** In this repo, once
  `npm run build` and `npm test` pass (and `npm run check:sw` for anything touching the worker or
  build), push the feature branch, open a PR and squash-merge it into `main` with `gh` — no need to
  wait for the owner. Still work on a branch, never commit straight to `main`, never force-push.
  **Stop and ask instead** when something genuinely needs the owner: a failing check you cannot
  fix, a merge conflict whose resolution is a judgement call, a change that could lose or reshape
  stored data beyond a tested migration, a new dependency, a product decision the ACTIVE principle
  does not settle, or anything touching secrets, hosting/infra or repo settings.

- 2026-12-08 — **The repo is public and has no self-hosted runner.** The `roman-wsl` runner was
  deregistered and its files deleted, and `.github/workflows/agent-pipeline.yml`, `.github/RUNNER.md`
  and `.github/actionlint.yaml` were removed. Only `ci` and `deploy` remain, both on
  `ubuntu-latest`. Never add a `runs-on: self-hosted` job or re-register a runner on a public repo:
  anyone who can open a pull request could run code on that machine. The local pipeline
  (`.kiro/agents/pipeline-*.json`, `scripts/gate.py`, `tests/pipeline`) is unchanged and still runs
  by hand. The AWS account ID and deploy role ARN are visible in `infra/` and old run logs; that is
  accepted because the role trusts only `refs/heads/main` of this repo by immutable owner/repo ID.

- 2026-12-08 — **Five pages: Today, Add, Foods, Meals, Goals** (`ROUTES` in `src/main.ts`, tab
  order pinned in `tests/markup.test.ts`). Meals split out of Foods into `#page-meals`
  (`#meals-heading`, its own `#meals-status`, `#meal-search` filtering `#meal-list` and
  `#meal-builder`); `#food-search` filters only `#saved-list`. **Row disclosure pattern** for
  both lists (`compactRow` in main.ts): the row's text column is a `<details class="row-more">`
  whose `<summary>` holds the name and the `P · C · F g · kcal` line and is the row's focus
  target; the panel `.row-menu` holds the secondary actions (Edit + Delete for a food, the
  parts line + Delete for a meal); Add is a second grid column, so a collapsed row has exactly
  two controls. Focus after a delete or an edit goes to a visible row's `<summary>`
  (`focusAfterDelete(list, row, fallback)`, `focusRow(list, id, fallback)`), never to a button
  in the panel. Rows are found by comparing `li.dataset["id"]` in a loop, never by a selector
  built from a stored id. **Edit semantics:** `updateSavedItem(saved, id, draft)` in
  `src/macros.ts` replaces the food in place (same id, same position); an unknown id returns
  `saved` itself; it shares `parseFoodDraft` with the create path, so both trim, cap names at
  80, read each amount with `parseGrams` and treat blank as 0. Meals and log entries hold copies,
  so an edit changes neither. One static `#edit-form` is parked hidden at the end of
  `#page-foods`, moved into the row being edited and back; `renderSaved()` calls `closeEdit()`
  before `replaceChildren`, or the form would be detached with the old row. No storage change.
- 2026-12-08 — `form { display: grid }` (style.css) beats the `hidden` attribute exactly like
  the list rows do, so any form that ships or parks `hidden` needs its own
  `#id[hidden] { display: none; }` (`#edit-form[hidden]`); same for any flex/grid panel toggled
  with `hidden` (`.row-menu[hidden]`). Content inside a closed `<details>` is not rendered and
  cannot take focus, so a focus-restore target in a disclosure row must be the `<summary>`.
  Measured in Playwright: a button in a closed panel still reports a 44px
  `getBoundingClientRect()` height, so count visible controls with `checkVisibility()`, not
  with rect sizes. Safari is reported to ignore `display: flex|grid` on `<summary>` (SO
  64126184, 60637407), so `.row-more > summary` is styled as a block and the numbers line is
  `display: block` inside it. On the 12f8b66 base, `focusAfterDelete` already skipped hidden
  rows and `applySearch` already kept `mealBuilderEmpty` in step, so the 2026-12-07 bullet
  about those two is stale; the inline meal-delete focus code (12f8b66 main.ts:536-539) did
  not skip hidden rows and is now `focusAfterDelete(mealList, …)`. `meals-heading` was
  `el()`'d in main.ts but missing from `REQUIRED_IDS`; it is pinned now.

- 2026-12-08 — **Correction to the "Five pages: Today, Add, Foods, Meals, Goals" bullet above:** the
  tab order on `main` is **Today, Foods, Meals, Add, Goals**. The foods redesign was built from
  12f8b66 in the spec's order, then merged with `main` after the owner's usage ranking (Today and
  Foods every meal, Add a little, Goals almost never) had landed; Meals sits beside Foods because
  both are used at every meal. `tests/markup.test.ts` pins the exact order. `ROUTES` in
  `src/main.ts` is still listed as today/add/foods/meals/goals; it drives lookups only, never the
  visible order. Both features coexist: Foods/Meals adds go through `commitAdd`, which resets
  `viewDay` to today, so adding from a food while a past day was last shown still lands on today.
  Measured after the merge: `npm test` 540 tests in 9 files, build clean, `npm run check:sw` 19/19;
  in Playwright at 375×568 all five tabs are 75×44 px.

- 2026-12-09 — Saving a food while the Foods search box held text made the new food look lost:
  `applySearch()` re-ran the old query, so with "oatmeal" typed, saving Milk and Protein powder left
  only Oatmeal visible (reproduced in Playwright). iOS keeps search text between visits, which makes
  this easy to hit. The save handlers for foods and meals now clear their page's search before
  re-rendering. Rule: any create action must leave the created row visible.

- 2026-12-09 — **Create forms come first on Foods and Meals.** Page order is heading, the
  `New food` / `New meal` disclosure, status, search, list (pinned in `tests/markup.test.ts`).
  With the form below the list, every save added a row and cleared the search above the form,
  which pushed the form around while the user was typing. Measured in Playwright at 375×568: the
  form's top stays at y=119 across three food saves and one meal save. The meal builder now has its
  own `#builder-search` inside `#meal-form`; `#meal-search` filters only `#meal-list`, so nothing
  typed outside the form reshapes the builder. A search box inside a form submits it on Enter, so
  `#builder-search` swallows Enter in a `keydown` handler. Rule: keep anything that changes length
  below the form the user is typing in.

- 2026-12-09 — **Foods and Meals confirmations are toasts.** `#foods-status` and `#meals-status`
  stay the page's one polite region (same element, same `class="status"`, so the markup counts
  are unchanged), but `#foods-status:not(:empty), #meals-status:not(:empty)` in style.css pins them
  `position: fixed` above the tab bar (`bottom: 53px + safe-area + 0.5rem`) with
  `pointer-events: none`, and `toast(node, text)` in main.ts clears the text after `TOAST_MS`
  (3000). Before this, a tap on Add near the bottom of a long list confirmed into a line scrolled
  off the top. Measured in Playwright at 375×568, scrolled 635px: the toast spans y=444–507, above
  the tab bar. Write any new Foods/Meals confirmation with `toast(...)`; `tests/pwa.test.ts` fails
  on a direct `textContent` write.
- 2026-12-10 — **Owner decision: label scanning by on-device OCR, and the dependency rule is
  relaxed for it only.** The owner chose "option 2" (Tesseract.js in the browser) over a paste-
  Live-Text box and over a cloud vision API, accepting a new runtime dependency. Shipped deps are
  `tesseract.js@7.0.0` and `tesseract.js-core@7.0.0`, pinned exact; `tests/scan.test.ts` pins
  that. This is not a precedent for other dependencies. No CDN at any point: `src/scan.ts` passes
  `workerPath`/`corePath` from `?url` imports (hashed assets) and `langPath` = the base URL, where
  `public/eng.traineddata.gz` lives (vendored `4.0.0_best_int` from `@tesseract.js-data/eng@1.0.0`,
  sha256 `45b4cb346724ac1774f1c36f42f182b887bcdb28ebe63e6fff90ac41f3fcff91`). The precache picks
  all of it up with no plugin change (10 entries, ~7 MB). Verified in Playwright chromium: zero
  off-origin requests, and a scan in a fresh page with the context offline works.
- 2026-12-10 — Tesseract.js 7.0.0 traps, read from its source: passing a language as
  `{ code, data }` is **broken** (`initialize` joins `l.data`, not `l.code`, into the language
  string, so init fails with "Error opening data file ./31,139,…"); use a `langPath` directory,
  which forces the unhashed name `eng.traineddata.gz`. A specific `corePath` ending in `.js` skips
  SIMD detection, so only `tesseract-core-simd-lstm.wasm.js` (WASM embedded, so no `.wasm`
  sibling whose name Vite would hash) is shipped. `cacheMethod: "none"` stops a second, unzipped
  11 MB copy in IndexedDB; `workerBlobURL: false` keeps the worker a same-origin URL the service
  worker controls. Gzip is detected by magic bytes, so it works whether or not the server sends
  `Content-Encoding: gzip` (`vite preview` does; `aws s3 sync` does not).
- 2026-12-10 — Measured OCR behaviour, which `readNutritionLabel` in `src/macros.ts` is built
  around (fixtures in `tests/label.test.ts` are verbatim Tesseract output): `0g` reads as `Og`,
  bold `g` reads as `9` (`(559)` for 55g, `Total Fat 289` for 28g), the `l` of a bold "Total"
  reads as `)`, and "Calories" loses its `s`. Tilt: fine to ~6°, loses lines at 10°, nothing at
  15° (FDA sample drawn onto a 3024×4032 photo at 3/6/10/15°), so `photoTexts` yields one read
  per angle in `[0, 8, -8, 15, -15]` and main.ts stops at the first `labelComplete` reading. A
  real curved, glare-covered packet photo still gives only 1 of 3 macros; the status line says
  which to type. Each read is ~0.6–1 s in desktop chromium; **not yet measured on an iPhone**.
- 2026-12-11 — **The invisible-input-over-a-button-face pattern must clip.** The owner reported the
  Today › (next day) button could not be tapped on iPhone. iOS Safari gives `<input type="date">` an
  intrinsic width from its formatted value and ignores `width: 100%`, so the transparent
  `#day-picker` spilled out of `.day-pick` over `#day-next` and took its taps. Reproduced in
  Playwright chromium by forcing `min-width: 120px` on the input (input spanned x 265–385, `›` at
  315–359, `elementFromPoint` at the `›` centre returned `day-picker`). Fixed with
  `overflow: hidden` on `.day-pick` (clips the hit area too) plus `min-width: 0` and
  `appearance: none` on the input, and `.day-nav` gap 0.35rem → 0.5rem. Pinned in
  `tests/pwa.test.ts`. `.scan-pick` is a full-width row with nothing beside it, so it was left
  alone. Pre-existing and unchanged: a past day in an earlier year ("Wed 3 Dec 2025") wraps the
  heading to two lines at 375px both before (194px title) and after (187px) this change.
- 2026-12-11 — **Owner decision: scanned carbs count fibre at 2 kcal/g.** The owner wants
  calories right above all, and the app only derives kcal from macros (carbs at 4 kcal/g), so a
  scan saves `total carbs − fibre/2` (`labelCarbs` in `src/macros.ts`; `KCAL_PER_GRAM_FIBER = 2`).
  Only labels whose carbs **include** fibre are adjusted: US ("Total Carbohydrate", detected by
  the `tota\S?\s*carb` match) and bilingual Canadian ("Glucides"). UK, EU and Australian
  "Carbohydrate" already excludes fibre, so `LabelReading.fiber` is null there and nothing is
  taken off. `LabelReading.carbs` stays the label's own figure so `labelAgrees`/`bestFit` still
  compare against the label's calorie line, which US makers usually compute from total carbs;
  only `fillFromLabel` and the status text use `labelCarbs`. Fibre above carbs is a misread and
  is dropped; soluble/insoluble sub-lines are never read as the fibre total. Typed-in foods are
  not adjusted.
