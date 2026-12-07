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
