# Research — four hash-routed pages, linked goals, accessible bars

Branch `agent/pages-tabs`, HEAD `95efeee`. Never switch branches, never push, never open a PR.
Judge everything against the **ACTIVE** product-principle bullet at the end of `AGENTS.md`
`## Learned` ("extremely simple … split into a few short pages"). The two earlier
"one screen, no router, no charts" bullets are struck through and SUPERSEDED; so is the id table
in `.agent-pipeline/research.md` §4 and §11. **Trust the files, not those documents.**

## 0. Baseline, re-measured at 16:27 PST 2026-12-06 before any change

```
$ npm test
 ✓ tests/storage.test.ts (20 tests)
 ✓ tests/markup.test.ts  (46 tests)
 ✓ tests/pwa.test.ts     (33 tests)
 ✓ tests/macros.test.ts  (63 tests)
 Test Files  4 passed (4)
      Tests  162 passed (162)

$ npm run build
tsc --noEmit  -> clean
vite v8.4.1   -> dist/sw.js 3.91 kB, dist/index.html 6.85 kB,
                 dist/assets/index-umTJOFOu.css 3.50 kB, dist/assets/index-z4jwjucn.js 7.24 kB
✓ built in 99ms
```

Both green. Working tree clean except `.agent-pipeline/round` (orchestrator-owned; do not touch).
Any later failure belongs to this work. Toolchain: typescript ^7.0.2, vite ^8.4.1, vitest ^5.1.2,
node >=22. **Zero runtime dependencies. Keep it that way.** `scripts/check-sw.mjs` has 18 checks
and is run by `npm run check:sw` (build + `vite preview`), deliberately not part of `npm test`.

---

## 1. Task restated, with every ambiguity resolved

Split the single screen into **four hash-routed pages** behind a **bottom tab bar**, make the
**four goal values mutually consistent** (calories always derived from macros), and add an
**accessible bar graph** of today's calories/protein/carbs/fat against their goals — without
breaking the PWA, the v1→v2 migration, the 0-floor, or any of the 162 existing tests.

Decisions taken here so the coder has no choice to make:

| # | Question | Decision |
| --- | --- | --- |
| D1 | Tabs as `role="tablist"` or plain links? | **Plain `<a href="#today">` links inside `<nav id="tabbar" aria-label="Sections">`.** Anchors give keyboard support, the back gesture and a focus ring for free, and the hash *is* the state. ARIA tabs would need `aria-selected`, roving `tabindex` and arrow-key handling, and the ARIA pattern does not expect the URL to change — which is exactly what we need for reload and the installed app. Active link carries `aria-current="page"`. |
| D2 | Empty hash (`""` or `"#"`)? | Render **Today**. Do **not** rewrite the URL. `manifest.webmanifest` `start_url` is `"./"`, so the installed app opens with an empty hash and must land on Today — this satisfies it with no history writes. |
| D3 | Unknown hash (`#foo`, `#TODAY`, `#/today`)? | Lowercase, strip a leading `#` and any leading `/`; if the result is not one of the four, render **Today** and **leave the URL alone**. No redirect: `location.hash = …` would push a history entry and `history.replaceState` is banned by `tests/markup.test.ts` ("has no history UI" forbids the substring `history` in `src/main.ts`). |
| D4 | How are pages shown/hidden? | The `hidden` attribute on `<section class="page">`. One mechanism: it removes the inactive page from the a11y tree *and* from tab order with no extra code. Never `display:none` from JS, never CSS-only `:target` (a `:target` rule cannot handle the empty/unknown hash). |
| D5 | Focus on initial load? | **No.** Focus moves to the active page's `<h1 tabindex="-1">` only on a route *change* (`hashchange`), not on first paint. Focusing on load is disorienting and can scroll the page. The owner said "on tab change"; first paint is not a tab change. |
| D6 | Is the route persisted in `AppState`? | **No.** The URL is the only route state. No new stored field, no new key. |
| D7 | State version bump? | **No — `STATE_VERSION` stays 2.** See §5 `src/storage.ts`. |
| D8 | Bar element: `<progress>` or div? | **Custom `<div class="bar" role="img" aria-label="…">` + `<span class="bar-fill">`.** `<progress>` cannot show an over-goal state without `-webkit-appearance:none`, which kills `accent-color` and leaves the Firefox/WebKit fills inconsistent; and it cannot carry a hatch pattern portably. A div + `role="img"` + a live `aria-label` gives the required text equivalent and full control. Ids `#protein-bar` etc. survive, so `tests/markup.test.ts` needs no change for them. |
| D9 | Over-goal, not by colour alone | Three simultaneous signals: a different fill colour (`--over`), a **45° hatch pattern** on the fill (`repeating-linear-gradient`), and the visible note text ending in `N g over` / `N kcal over`. The `aria-label` says `over` too. |
| D10 | Over-goal bar width | **Capped at 100%.** The overage is conveyed by the hatch + the text, never by a bar that escapes its track. |
| D11 | Goal 0 / unset bar | Fill width `0%`, bar gets `data-goal="unset"` → dashed 1px track border, no fill; note text `no goal set`; `aria-label` = `"<Name> 120 g, no goal set"`. The bar element stays in the DOM (never `hidden`) so the four-bar graph keeps its shape. |
| D12 | Goals page: save button or live? | **Live.** Every keystroke-commit and every `+`/`−` tap writes state and repaints all four values immediately ("Every other number updates live on each tap"). The `<form id="goals-form">` element survives (id is asserted by a test) with `novalidate` and a `submit` handler that only calls `preventDefault()`; the submit **button is removed**. |
| D13 | Goals text field commit event | `change` (fires on blur / Enter) **plus** `input` for the live recompute of the other three. Rationale: recomputing the ratio on every keystroke of a half-typed number ("2" on the way to "2000") would destroy the ratio. So: `input` → validate and show the error only; `change` → commit through the pure setter and repaint. The `+`/`−` buttons commit immediately. Record this in a code comment. |
| D14 | Gram step snapping | `+`/`−` add or subtract exactly 5 g (50 kcal) from the current value. **No snapping to multiples of 5.** |
| D15 | Max calorie goal | `MAX_GOAL_CALORIES = 8000`. Chosen because `8000 / 4 = 2000 = MAX_INPUT_GRAMS`: it is the largest cap under which no single-macro split can exceed the existing per-field gram ceiling, so the gram clamp can never fire from the calorie field. |
| D16 | Whole grams for goals | Goal grams are **whole numbers**. Both setters run `normalizeGoals`, which rounds all three to whole grams. A legacy fractional goal (storage allows 1 decimal) is therefore normalised on the first Goals-page edit. With whole grams `4p + 4c + 9f` is an integer, so the four displayed numbers always agree exactly. |
| D17 | Day totals stay 1-decimal | Unchanged. `adjust()` still rounds to 1 decimal and clamps at 0. Goals are whole grams; totals are not. |
| D18 | Foods create form | Wrapped in `<details id="saved-new"><summary>New food</summary>`, collapsed by default, so the Foods page fits 375×667. Native HTML, no JS, no new id dependency. |
| D19 | Calorie goal field `inputmode` | `inputmode="numeric"` (whole kcal), not `decimal`. This keeps `tests/pwa.test.ts`'s `inputmode="decimal"` count predictable — see §4 and §7. |
| D20 | A second HTML file | **Forbidden.** `vite.config.ts:34` filters only `index.html` out of the precache list, so a second HTML entry would be precached as a plain asset. Single page, hash-routed. |

Non-negotiable constraints restated: no framework, no router library, no chart library, **no new
runtime dependencies and no new devDependencies**. Vitest runs in **node** — no jsdom, no
happy-dom, no `@types/node`. Unit tests are DOM-free; DOM/CSS contracts are asserted by reading
`index.html` / `src/main.ts` / `src/style.css` as **text** via `?raw`. Done means `npm run build`
**and** `npm test` both pass.

---

## 2. Current state of the code, file by file

### `index.html` (128 lines) — one `<main>`, everything stacked

Order: `<header class="today">` with `<h1>Today</h1>` and
`<p class="kcal" aria-live="polite"><span id="kcal">0</span> <span class="unit">kcal</span></p>`;
then `<section class="numbers" aria-label="Today's numbers" aria-live="polite">` holding four
`<article class="num" data-key="…">` cards. Each macro card contains, in order:

```html
<h2>Protein</h2>
<p class="big"><span id="protein-value">0</span> <span class="unit">g</span></p>
<p class="goal" id="protein-goal"></p>
<progress id="protein-bar" max="100" value="0" aria-label="Protein goal progress"></progress>
<p class="note" id="protein-note"></p>
<div class="adjust">
  <label class="visually-hidden" for="protein-amount">Protein grams to add or subtract</label>
  <input id="protein-amount" inputmode="decimal" placeholder="5" autocomplete="off" />
  <button id="protein-sub" type="button" aria-label="Subtract protein">−</button>
  <button id="protein-add" type="button" aria-label="Add protein">+</button>
</div>
```

The alcohol card (`<article class="num alcohol" data-key="alcohol">`) has **no** `-goal`, no `-bar`
and a static note `7 kcal/g · counts toward kcal, not a goal`, plus
`<button id="drink-add" type="button" class="wide">+ 1 standard drink (14 g)</button>`.
Then `<p class="error" id="adjust-error" role="alert"></p>`, a saved-foods section
(`<h2 id="saved-heading" tabindex="-1">Saved foods</h2>`, `<ul id="saved-list" class="saved">`,
`<p class="note" id="saved-empty">Nothing saved yet.</p>`, `<form id="saved-form" novalidate>` with
`name` + a `.grid4` of `protein`/`carbs`/`fat`/`alcohol` + `<button type="submit">Save food</button>`
+ `<p class="error" id="saved-error" role="alert">`), and a goals section
(`<h2 id="goals-heading">Daily goals</h2>`, `<form id="goals-form" novalidate>` with a `.grid4` of
`protein`/`carbs`/`fat`, `<button type="submit">Save goals</button>`,
`<p class="error" id="goals-error" role="alert">`, and a static note
`Leave a goal at 0 to track it without a target.`).

**Real element ids as they exist today** (quoted, exhaustive):
`kcal`, `protein-value`, `protein-goal`, `protein-bar`, `protein-note`, `protein-amount`,
`protein-sub`, `protein-add`, and the same five-plus-three for `carbs` and `fat`;
`alcohol-value`, `alcohol-amount`, `alcohol-sub`, `alcohol-add`; `drink-add`; `adjust-error`;
`saved-heading`, `saved-list`, `saved-empty`, `saved-form`, `saved-error`;
`goals-heading`, `goals-form`, `goals-error`. That is **26** ids. Note that
`#goals-heading` has **no** `tabindex`, and there is no `#kcal-goal`, no `#kcal-bar`,
no `#kcal-note`, no `#alcohol-goal`, no `#alcohol-bar`, and no calorie-goal input anywhere.

`<head>` (lines 3-26) carries the PWA contract that `tests/pwa.test.ts` pins verbatim: the
`viewport-fit=cover` viewport with no `user-scalable`/`maximum-scale`,
`color-scheme: light dark`, exactly two `theme-color` metas (`#f4f6f9` light / `#11131a` dark),
`apple-mobile-web-app-capable=yes`, `apple-mobile-web-app-title=Macros`,
`apple-mobile-web-app-status-bar-style=default` (never `black-translucent`),
`<link rel="manifest" href="/manifest.webmanifest" />`,
`<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon-180.png" />`,
`<link rel="stylesheet" href="/src/style.css" />`. Entry: `<script type="module" src="/src/main.ts">`.
**All of that must survive byte-identical.**

### `src/macros.ts` (316 lines) — all pure logic, no DOM, no storage

Constants: `KCAL_PER_GRAM = { protein: 4, carbs: 4, fat: 9, alcohol: 7 } as const` (:9),
`STANDARD_DRINK_GRAMS = 14` (:12), `MAX_INPUT_GRAMS = 2000` (:15),
`MAX_STORED_GRAMS = 100_000` (:18), `STATE_VERSION = 2` (:20).
Types: `MacroKey = "protein"|"carbs"|"fat"` (:23), `AmountKey = MacroKey|"alcohol"` (:26),
`MACRO_KEYS` (:28), `AMOUNT_KEYS` (:29), `DayTotals` (:32), `SavedItem` (:40),
**`Goals { protein; carbs; fat }`** (:50) — grams, `0` means "no goal set",
`AppState { version; days: Record<string, DayTotals>; saved: SavedItem[]; goals: Goals }` (:56),
`V1Entry` (:65).
Functions: `round1` (:78), `localDay(now = new Date()) = now.toLocaleDateString("en-CA")` (:83),
`isDayKey` (:87), `emptyDay` (:91), `emptyGoals` (:95), `emptyState` (:99),
`sanitizeGrams` (:104 — non-finite or `<= 0` → `0`, else `round1(min(n, 100000))`),
`calories(day)` (:111 — `Math.round(4p + 4c + 9f + 7a)`),
**`adjust(day, key, delta)` (:124 — the single 0-floor: `round1(max(0, min(moved, MAX_STORED_GRAMS)))`)**,
`addItem` (:133), `dayFor` (:140), `setDay` (:145),
`Progress { consumed; goal; hasGoal; remaining; over; percent }` (:149),
`progressFor(consumed, goal)` (:162 — `percent` clamped to 0..100, `0` when no goal),
`macroProgress(day, goals)` (:177 — returns exactly `["protein","carbs","fat"]`),
`parseGrams(raw)` (:189 — `null` for blank/negative/non-numeric/`>2000`),
`StepCommand` (:197) + `stepCommand(raw)` (:204 — `empty` | `invalid` | `{ok, grams}`; an explicit
`0` is `invalid`), `formatGrams` (:212 — `12`, `12.3`),
**`goalText(p)` (:217 — `"120 / 150 g"` or `"120 g · no goal set"`; the `" g"` unit is hard-coded)**,
**`remainderText(p)` (:223 — `"30 g left"` / `"20 g over"` / `"goal met"` / `""`)**,
private `sanitizeDay`/`sanitizeName`/`sanitizeSaved` (:230-252),
`coerceState(value)` (:254 — total; drops bad day keys and nameless saved rows; **ignores
`src["version"]` entirely and always stamps `STATE_VERSION`**), `migrateV1(value)` (:293).

### `src/storage.ts` (65 lines) — the only file that touches `localStorage`

Keys: `V1_KEY = "macro-tracker:entries:v1"` (:7), `STATE_KEY = "macro-tracker:state:v2"` (:9),
`CORRUPT_KEY = "macro-tracker:state:v2:corrupt"` (:11).
`loadState(store = localStorage)` (:35): read `STATE_KEY`; if it parses to a plain object →
`coerceState` and return (so **the presence of v2 is the only thing preventing a second
migration**); if it exists but is unparseable or not a record → **copy the raw string to
`CORRUPT_KEY`** then fall through; read `V1_KEY`, and if absent return `emptyState()` **writing
nothing**; otherwise `migrateV1(parse(legacy))`, `saveState`, return. **`V1_KEY` is only ever read
— there is no `removeItem` anywhere in `src/`.** Whole body in `try/catch` → `emptyState()`.
`saveState(state, store = localStorage)` (:61): `JSON.stringify` under `STATE_KEY` in `try/catch`.
`tests/storage.test.ts` pins all of this in 20 tests.

### `src/main.ts` (252 lines) — the current render path

Module scope: `let state = loadState()` (:24), `let today = localDay()` (:25),
`el<T>(id)` throws `missing element #id` (:27-31), then **nine** module-level `el()` lookups
(:33-41: `kcal`, `adjust-error`, `saved-heading`, `saved-list`, `saved-empty`, `saved-form`,
`saved-error`, `goals-form`, `goals-error`). Everything else is looked up lazily inside the render
loops by template id (`el(\`${key}-value\`)` etc.).

- `commit(change)` (:54): `today = localDay()` **re-read at write time**, `setDay`, `saveState`,
  `renderTotals()` **only** — never `renderSaved()`, so a just-clicked saved-row button keeps focus.
  `tests/markup.test.ts` asserts both halves of that.
- `renderTotals()` (:119): `kcalEl.textContent = String(calories(day))`; for each `AMOUNT_KEYS`
  `el(\`${key}-value\`).textContent = formatGrams(day[key])`; then for each `MACRO_KEYS`
  `el(\`${key}-goal\`).textContent = goalText(p)`, `note.textContent = remainderText(p)`,
  `note.classList.toggle("over", p.over > 0)`, `bar.value = p.percent`,
  `bar.hidden = !p.hasGoal`, `bar.classList.toggle("over", …)`.
- `renderSaved()` (:140): `savedList.replaceChildren(...state.saved.map(savedRow))`,
  `savedEmpty.hidden = state.saved.length > 0`.
- `savedRow(item)` (:67): `createElement` only, `textContent` only, `aria-label`
  `Add <name> to today` / `Delete saved food <name>`; delete goes through `window.confirm`.
- `focusAfterDelete(row)` (:111): focus the `button.remove` that took the deleted row's place,
  else `savedHeading.focus()`.
- `applyStep(key, sign)` (:150): `stepCommand(input.value)` → `empty` writes
  `"Enter grams first."`, `invalid` writes `` `Enter grams between 0 and 2000 for ${key}.` ``,
  `ok` clears the error and the field then commits.
- Wiring (:166-218): the eight `+`/`−` buttons, `drink-add` → `adjust(day,"alcohol",14)`,
  `saved-form` submit, `goals-form` submit (reads `protein`/`carbs`/`fat` via `FormData`,
  blank → `0`, `parseGrams` → `null` rejects with
  `` `${key} goal must be grams between 0 and 2000.` ``, then `state = {...state, goals}`,
  `saveState`, `renderTotals()`).
- `checkDayRollover()` (:220) on a 30 s `setInterval` (:234) and on `visibilitychange` (:235).
- `fillGoalsForm()` (:227) then `render()` (:237-238).
- Service-worker registration (:243-251) guarded by `import.meta.env.PROD &&
  "serviceWorker" in navigator`, registering `` `${import.meta.env.BASE_URL}sw.js` `` with
  `.catch(…)`. `tests/pwa.test.ts` pins that string exactly.

### `src/style.css` (281 lines)

Dark tokens on `:root` (:2-22) with a light override in
`@media (prefers-color-scheme: light)` (:26-41). `body { font: 16px/1.45 system-ui … }` (:46).
`main` (:55-61) is `max-width: 34rem; margin: 0 auto` with
`padding-top: max(1rem, env(safe-area-inset-top, 0px))`, the same for right/left, and
`padding-bottom: max(3rem, calc(env(safe-area-inset-bottom, 0px) + 2rem))`.
`.numbers` is an auto-fit grid at `minmax(14rem, 1fr)` (:98-102). `progress` (:134-142) is
`width:100%; height:0.5rem; accent-color: var(--accent)` with `progress.over` switching to
`--over`. **`input` (:155-168) sets an explicit `font-size: 1rem` (:164) and
`min-height: 2.75rem`** — the recorded iOS zoom trap is **fixed**, and `tests/pwa.test.ts`
asserts the rule contains `font-size: 1rem`, does **not** contain `font: inherit`, and contains
`min-height: 2.75rem`. `button` (:170-180) has `font: inherit`, `min-width: 2.75rem`,
`min-height: 2.75rem` (both pinned by a test). `label` is `font-size: 0.85rem` (:217) — which is
exactly why the explicit 1rem on `input` is load-bearing. `.visually-hidden` (:270-280) is the
standard clip pattern. There is **no** `nav`, `.tabbar`, `.page` or `.bar` rule today.

### `src/sw.js` (89 lines) + `vite.config.ts` (72 lines)

`src/sw.js` is a template: `const CACHE = "__CACHE_VERSION__"` (:11),
`const PRECACHE = ["__PRECACHE__"]` (:12), `const SHELL = PRECACHE[0]` (:15).
`install` → `caches.open(CACHE).then(c => c.addAll(PRECACHE))` + `skipWaiting()` (:17-22).
`activate` → delete every cache whose key `startsWith("macros-")` and `!== CACHE`, then
`clients.claim()` (:24-34). `cached(target)` (:54-57) opens **this build's** cache and does
**`cache.match(target, { ignoreVary: true })` — verified present at src/sw.js:56** and pinned by
`tests/pwa.test.ts` ("reads only this build's cache, and by URL alone so a Vary header cannot hide
a hit", which also asserts `src/sw.js` never contains `caches.match`). `fetch` (:59-88):
non-GET and cross-origin are ignored; `request.mode === "navigate"` is **network-first** with a
cached-shell fallback; everything else is cache-first with a background `cache.put`.

`vite.config.ts`: `normalizeBase` (:11-14), `serviceWorker()` plugin with `apply: "build"` (:25).
`generateBundle` (:32-54) takes **every bundle key except `index.html`** (:33-35), plus **every
file in `publicDir`** read with `readdirSync` (:37-42), builds
`precache = [base, ...[...bundled, ...copied].map(f => base + f)]` (:44) and
`version = sha256(precache.join("\n")).slice(0,8)` (:45), substitutes both placeholders and emits
a never-hashed `sw.js` (:47-53). Measured output of the baseline build:

```js
const CACHE = "macros-v1-a2a8591d";
const PRECACHE = ["/", "/assets/index-umTJOFOu.css", "/assets/index-z4jwjucn.js",
                  "/apple-touch-icon-180.png", "/manifest.webmanifest"];
```

### `src/vite-env.d.ts`, `tsconfig.json`, `vitest.config.ts`, `tests/raw.d.ts`

`src/vite-env.d.ts` is exactly `/// <reference types="vite/client" />` — **so the TS2882 trap is
already neutralised today**: `import.meta.env` typechecks and a side-effect CSS import from
`src/*.ts` would also typecheck. Keep the file; do **not** move the stylesheet into a JS import
anyway, because `tests/pwa.test.ts` and `tests/markup.test.ts` both assert
`html` contains `href="/src/style.css"`.
`tsconfig.json`: `strict`, `noUncheckedIndexedAccess: true`, `lib: ["ES2022","DOM"]`,
`types: ["vitest/globals"]`, `noEmit`, `include: ["src","tests"]` — so `vite.config.ts` and
`vitest.config.ts` are outside the program and `node:fs`/`node:crypto` are safe there, but only
while no test *imports* them as modules.
`vitest.config.ts`: `globals: true`, `include: ["tests/**/*.test.ts"]`, and **`css: true` is
present and verified** — without it a `?raw` import of a `.css` file resolves to the empty string
and every CSS assertion would pass vacuously.
`tests/raw.d.ts` declares `module "*?raw"`.

### `public/` and `scripts/`

`public/manifest.webmanifest` (338 B): `name`/`short_name` `"Macros"`, `id`/`start_url`/`scope`
all `"./"`, `display: "standalone"`, `theme_color`/`background_color` `#11131a`, one
`"./apple-touch-icon-180.png"` 180×180 icon. Every URL is relative because **public files get no
`%BASE_URL%` substitution**; `tests/pwa.test.ts` asserts `startsWith("./")` for all of them and
that the file contains no `%`. `public/apple-touch-icon-180.png` is 462 B.
`scripts/check-sw.mjs` (18 checks) boots `vite preview --bypass-lock`, fakes a `Cache` that
honours `Vary`, and asserts the cache name matches `/^macros-v1-[0-9a-f]{8}$/`, that install
precached the shell + the hashed assets + the manifest and icon, that activate drops only
`macros-*` caches, and that an **offline CORS-mode** request for the `.js` and the `.css` is served
from cache. `scripts/make-icon.mjs` generates the PNG from `node:zlib`.
`README.md` still says "one screen … no history UI" and must be updated.

### Current goals/state shape, in one line

```ts
// stored under "macro-tracker:state:v2"
{ version: 2, days: { "2026-12-06": { protein, carbs, fat, alcohol } }, saved: [...],
  goals: { protein, carbs, fat } }   // grams, 1 decimal, 0 = unset. No calorie goal field.
```

---

## 3. The linked-goal math — exact signatures and algorithm for `src/macros.ts`

All of this is **pure**: no DOM, no storage, no `Date`, no randomness. The DOM only calls it.
Add to `src/macros.ts`; change nothing that exists except the two additive signature tweaks
marked **(edit)**.

### 3.1 New constants and types

```ts
/** Share of goal calories each macro takes when no macro goal is set yet. Sums to 1. */
export const DEFAULT_GOAL_SHARES: Readonly<Record<MacroKey, number>> = Object.freeze({
  protein: 0.3,
  carbs: 0.4,
  fat: 0.3,
});

/**
 * Ceiling on the calorie goal. 8000 / 4 === MAX_INPUT_GRAMS, so even a 100%-protein or
 * 100%-carb split lands at exactly 2000 g: the per-macro gram ceiling can never be hit
 * from the calorie field, which is what keeps the two clamps from fighting.
 */
export const MAX_GOAL_CALORIES = 8000;

/** Step sizes for the eight +/- buttons on the Goals page. */
export const GOAL_GRAM_STEP = 5;
export const GOAL_CALORIE_STEP = 50;

/** Relative weights, one per macro. Need not sum to 1; splitCalories normalises. */
export type MacroShares = Record<MacroKey, number>;
```

### 3.2 New functions

```ts
/**
 * kcal implied by the three macro goals: 4p + 4c + 9f. The calorie goal is ALWAYS this
 * and is never stored. Alcohol is never part of a goal.
 */
export function goalCalories(goals: Goals): number;

/** Whole grams, 0 floor, MAX_INPUT_GRAMS ceiling, applied to all three macro goals. */
export function normalizeGoals(goals: Goals): Goals;

/**
 * Each macro's share of the current goal calories, summing to 1.
 * Falls back to DEFAULT_GOAL_SHARES when the three goals imply 0 kcal.
 */
export function goalShares(goals: Goals): MacroShares;

/**
 * Allocates `calories` kcal across the three macros in proportion to `shares`,
 * returning whole grams. Total for any input, including negative or NaN shares.
 */
export function splitCalories(shares: MacroShares, calories: number): Goals;

/** Sets one macro goal in grams; the calorie goal follows from the result. */
export function setMacroGoal(goals: Goals, key: MacroKey, grams: number): Goals;

/** Sets the calorie goal, re-deriving all three macro goals and preserving their ratio. */
export function setCalorieGoal(goals: Goals, calories: number): Goals;

/** One +/- tap on a macro goal: +/- GOAL_GRAM_STEP grams. */
export function stepMacroGoal(goals: Goals, key: MacroKey, sign: 1 | -1): Goals;

/** One +/- tap on the calorie goal: +/- GOAL_CALORIE_STEP kcal of the derived total. */
export function stepCalorieGoal(goals: Goals, sign: 1 | -1): Goals;

/** Parses a whole-kcal value typed into the calorie-goal field. null = reject. */
export function parseCalories(raw: string): number | null;

/** Today's calorie consumption against the derived calorie goal. */
export function calorieProgress(day: DayTotals, goals: Goals): Progress;

/** The text equivalent for one bar, e.g. "Protein 120 of 160 g, 40 g left". */
export function barLabel(name: string, p: Progress, unit?: string): string;
```

Two **(edit)** signatures — both add an optional trailing parameter, so every existing call site
and every existing test keeps working unchanged:

```ts
// was: goalText(p: Progress): string
export function goalText(p: Progress, unit: string = "g"): string;
// was: remainderText(p: Progress): string
export function remainderText(p: Progress, unit: string = "g"): string;
```

`goalText(p, "kcal")` → `"1717 / 2003 kcal"` or `"1717 kcal · no goal set"`.
`remainderText(p, "kcal")` → `"286 kcal left"` / `"54 kcal over"` / `"goal met"` / `""`.
The existing assertions `goalText(progressFor(120,150)) === "120 / 150 g"`,
`"120 g · no goal set"`, `"30 g left"`, `"20 g over"`, `"goal met"`, `""` all still hold because
the default is `"g"`. **Do not reorder or rename these two functions.**

### 3.3 `splitCalories` — the algorithm, as numbered steps

This single function carries the whole clamp-and-spill rule. The coder implements exactly this.

1. **Sanitise the target.**
   `const total = Math.round(Math.max(0, Math.min(Number.isFinite(calories) ? calories : 0, MAX_GOAL_CALORIES)))`.
2. **Zero target is a full unset.** If `total === 0` return `{ protein: 0, carbs: 0, fat: 0 }`.
   No macro keeps a leftover gram; "calorie goal 0" means "no goals at all".
3. **Clamp each share at 0.** For each `k` of `MACRO_KEYS`:
   `w[k] = Number.isFinite(shares[k]) && shares[k] > 0 ? shares[k] : 0`.
   *This is the 0-floor the owner names.* A macro whose weight would be negative (or NaN)
   contributes nothing.
4. **Spill over the survivors.** `sum = w.protein + w.carbs + w.fat`.
   If `sum === 0` (every macro clamped away — the degenerate case) use
   `w = DEFAULT_GOAL_SHARES` and `sum = 1`. Otherwise normalise `s[k] = w[k] / sum`.
   Normalising over the survivors **is** the proportional spill-over: the calories a clamped
   macro cannot take are divided among the others in proportion to their own shares, and
   nothing is lost. One pass is provably enough — after step 3 every weight is `>= 0` and
   `total >= 0`, so every allocated gram in step 5 is `>= 0` and no second floor violation can
   appear.
5. **Convert each macro's kcal back to grams and round to a whole gram.**
   `protein = Math.round(total * s.protein / 4)`,
   `carbs = Math.round(total * s.carbs / 4)`,
   `fat = Math.round(total * s.fat / 9)`.
   `Math.round` is half-up, which is what JS gives; do not hand-roll banker's rounding.
6. **Clamp each result to `[0, MAX_INPUT_GRAMS]`** and return. (With `MAX_GOAL_CALORIES = 8000`
   the upper clamp is unreachable; keep it so the function stays total if the cap is ever raised.)
7. **Never recompute the target.** The caller displays `goalCalories(result)`, which is
   `4·protein + 4·carbs + 9·fat` from the **rounded** grams. It may differ from `total` by a few
   kcal. That is the designed behaviour — all four displayed numbers agree with each other, which
   matters more than matching the keystroke.

The other functions are thin:

- `goalCalories(g)` = `Math.round(4·sanitizeGrams(g.protein) + 4·sanitizeGrams(g.carbs) + 9·sanitizeGrams(g.fat))`.
- `normalizeGoals(g)` = for each `k`: `Math.round(Math.max(0, Math.min(Number.isFinite(n) ? n : 0, MAX_INPUT_GRAMS)))`.
- `goalShares(g)`: `kp = 4·p`, `kc = 4·c`, `kf = 9·f` (sanitised); `K = kp+kc+kf`;
  if `K <= 0` return `{ ...DEFAULT_GOAL_SHARES }`, else `{ protein: kp/K, carbs: kc/K, fat: kf/K }`.
- `setMacroGoal(g, key, grams)` = `normalizeGoals({ ...g, [key]: grams })`.
- `setCalorieGoal(g, cal)` = `splitCalories(goalShares(g), cal)`.
- `stepMacroGoal(g, key, sign)` = `setMacroGoal(g, key, Math.round(sanitizeGrams(g[key])) + sign * GOAL_GRAM_STEP)`.
- `stepCalorieGoal(g, sign)` = `setCalorieGoal(g, goalCalories(g) + sign * GOAL_CALORIE_STEP)`.
- `parseCalories(raw)`: `""` → `null`; `Number(raw)` non-finite, `< 0` or `> MAX_GOAL_CALORIES`
  → `null`; else `Math.round(n)`. (So `"0"` parses to `0`, which legitimately clears all goals —
  unlike `stepCommand`, where an explicit `0` is invalid because stepping by 0 is meaningless.)
- `calorieProgress(day, goals)` = `progressFor(calories(day), goalCalories(goals))`.
  `progressFor` is unit-agnostic; it rounds to 1 decimal and caps at 100 000, and kcal here are
  whole numbers `<= 34 000`, so it is safe to reuse. Do not duplicate it.
- `barLabel(name, p, unit = "g")`:
  - `!p.hasGoal` → `` `${name} ${formatGrams(p.consumed)} ${unit}, no goal set` ``
  - `p.over > 0` → `` `${name} ${formatGrams(p.consumed)} of ${formatGrams(p.goal)} ${unit}, ${formatGrams(p.over)} ${unit} over` ``
  - `p.remaining === 0` → `` `${name} ${formatGrams(p.consumed)} of ${formatGrams(p.goal)} ${unit}, goal met` ``
  - otherwise → `` `${name} ${formatGrams(p.consumed)} of ${formatGrams(p.goal)} ${unit}, ${formatGrams(p.remaining)} ${unit} left` ``

### 3.4 Worked numeric examples — the coder must reproduce these exactly

Nine cases. Every number below was computed by hand from the steps above; they are the unit-test
expectations in §7.

**E1 — calorie goal typed up from an all-zero state (default ratio).**
`setCalorieGoal({0,0,0}, 2000)`. `goalShares` → `K = 0` → default `0.3 / 0.4 / 0.3`.
protein `2000·0.3/4 = 150` → **150 g**; carbs `2000·0.4/4 = 200` → **200 g**;
fat `2000·0.3/9 = 66.666…` → **67 g**.
`goalCalories` = `600 + 800 + 603` = **2003 kcal**. Typed 2000, shown 2003: expected drift.

**E2 — ratio preserved when the calorie goal is raised.**
From `{protein: 150, carbs: 200, fat: 67}` (K = 2003; shares 0.2995507 / 0.3994009 / 0.3010484),
`setCalorieGoal(g, 2500)`:
protein `2500·0.2995507/4 = 187.2192` → **187 g**;
carbs `2500·0.3994009/4 = 249.6256` → **250 g**;
fat `2500·0.3010484/9 = 83.6246` → **84 g**.
`goalCalories` = `748 + 1000 + 756` = **2504 kcal**.
New shares 29.87% / 39.94% / 30.19% versus the old 29.96% / 39.94% / 30.10% — preserved to
within whole-gram rounding, which is the guarantee.

**E3 — calorie goal lowered; exact landing.**
From `{187, 250, 84}` (K = 2504; shares 0.2987220 / 0.3993610 / 0.3019169),
`setCalorieGoal(g, 1200)`:
protein `1200·0.2987220/4 = 89.6166` → **90 g**;
carbs `1200·0.3993610/4 = 119.8083` → **120 g**;
fat `1200·0.3019169/9 = 40.2556` → **40 g**.
`goalCalories` = `360 + 480 + 360` = **1200 kcal** — dead on. Drift is not guaranteed in either
direction; sometimes it is zero.

**E4 — protein-floor spill-over: a macro at 0 stays at 0 and the others absorb everything.**
From `{protein: 0, carbs: 200, fat: 60}` (kp 0, kc 800, kf 540, K = 1340; shares
**0** / 0.5970149 / 0.4029851), `setCalorieGoal(g, 2000)`:
protein stays **0 g** (step 3 clamps, step 4 renormalises without it);
carbs `2000·0.5970149/4 = 298.5075` → **299 g**;
fat `2000·0.4029851/9 = 89.5522` → **90 g**.
`goalCalories` = `0 + 1196 + 810` = **2006 kcal**. All 2000 target kcal went to carbs and fat
in proportion to their shares (59.7% / 40.3%), and protein never went negative.

**E5 — the clamp branch itself, called with a hostile share vector.**
`splitCalories({ protein: -0.5, carbs: 0.3, fat: 0.2 }, 1000)`:
step 3 → `w = {0, 0.3, 0.2}`, `sum = 0.5`; step 4 → `s = {0, 0.6, 0.4}`;
protein **0 g**, carbs `1000·0.6/4 = 150` → **150 g**, fat `1000·0.4/9 = 44.444…` → **44 g**.
`goalCalories` = `0 + 600 + 396` = **996 kcal**. This is the branch unit tests must hit directly;
see the reachability note in §8 R2.

**E6 — degenerate case: every macro clamps to 0.**
`splitCalories({ protein: 0, carbs: 0, fat: 0 }, 1800)` → step 4 `sum === 0` → default ratio:
protein `1800·0.3/4 = 135` → **135 g**; carbs `1800·0.4/4 = 180` → **180 g**;
fat `1800·0.3/9 = 60` → **60 g**. `goalCalories` = `540 + 720 + 540` = **1800 kcal** exactly.
Same result for `splitCalories({-1, -1, -1}, 1800)` and `splitCalories({NaN, NaN, NaN}, 1800)`.

**E7 — rounding drift on a calorie step.**
From `{150, 200, 67}` (K = 2003), `stepCalorieGoal(g, +1)` targets `2003 + 50 = 2053`:
protein `2053·0.2995507/4 = 153.7445` → **154 g**;
carbs `2053·0.3994009/4 = 204.9930` → **205 g**;
fat `2053·0.3010484/9 = 68.6504` → **69 g**.
`goalCalories` = `616 + 820 + 621` = **2057 kcal**. The tap asked for +50 and delivered +54.
**UI copy must say so** — see §4 `#goals-hint`.

**E8 — the gram floor on a macro step.**
From `{protein: 3, carbs: 200, fat: 60}`, `stepMacroGoal(g, "protein", -1)`:
`3 - 5 = -2` → clamped to **0 g**. Carbs and fat are untouched (**200**, **60**).
`goalCalories` drops from `12 + 800 + 540 = 1352` to `0 + 800 + 540 = **1340**` — i.e. by 12 kcal,
not 20. A macro step never spills; only the calorie field redistributes.

**E9 — goal 0 handling, both directions.**
`setCalorieGoal({150, 200, 67}, 0)` → `{protein: 0, carbs: 0, fat: 0}`, `goalCalories` **0**.
`setMacroGoal({150, 200, 67}, "carbs", 0)` → `{150, 0, 67}`, `goalCalories` =
`600 + 0 + 603` = **1203**. In both cases every macro whose goal is now 0 renders
`no goal set` with an unfilled dashed bar (D11), and the calorie bar renders `no goal set` only
when all three are 0.

### 3.5 Invariants the coder must preserve

1. `goalCalories(setCalorieGoal(g, t))` and `goalCalories(setMacroGoal(g, k, n))` are always
   **integers** (whole grams in → integer kcal out), for every `g`, `t`, `n`.
2. `setCalorieGoal(g, t).protein >= 0`, same for carbs and fat — for every `g` and every `t`
   including negatives, `NaN` and `Infinity`.
3. `setCalorieGoal(g, 0)` is exactly `{protein: 0, carbs: 0, fat: 0}`.
4. `|goalCalories(setCalorieGoal(g, t)) - clamp(t)| <= 11` for any `g`, `t` in range. The worst
   case is three half-gram roundings: `0.5·4 + 0.5·4 + 0.5·9 = 8.5`, so 11 is a safe bound to
   assert and is the number the test should use.
5. No function in `src/macros.ts` touches `document`, `window`, `localStorage` or `Date.now()`.
6. Alcohol never appears in `Goals`, `goalShares`, `splitCalories` or `goalCalories`. It still
   contributes 7 kcal/g to `calories(day)`, so **today's** kcal can exceed the macro-derived
   goal through drink alone — correct and intended.

---

## 4. Element-id / DOM contract — exhaustive, for all four pages and the tab bar

`tests/markup.test.ts` and ux-qa assert against this. **Every id below must appear exactly once
in `index.html`** (there is a test for that). Ids marked **NEW** do not exist today; ids marked
**KEEP** survive unchanged; the one **RENAME** is called out in §4.6.

### 4.1 Skeleton

```html
<body>
  <main>
    <section id="page-today" class="page" aria-labelledby="today-heading"> … </section>
    <section id="page-add"   class="page" aria-labelledby="add-heading"   hidden> … </section>
    <section id="page-foods" class="page" aria-labelledby="saved-heading" hidden> … </section>
    <section id="page-goals" class="page" aria-labelledby="goals-heading" hidden> … </section>
  </main>
  <nav id="tabbar" aria-label="Sections">
    <a class="tab" id="tab-today" href="#today" aria-current="page">…</a>
    <a class="tab" id="tab-add"   href="#add">…</a>
    <a class="tab" id="tab-foods" href="#foods">…</a>
    <a class="tab" id="tab-goals" href="#goals">…</a>
  </nav>
  <script type="module" src="/src/main.ts"></script>
</body>
```

`#page-today` ships **without** `hidden` so a JS-less or pre-hydration paint shows Today rather
than a blank screen. `main.ts` fixes the attributes on first render.

Each tab link contains an inline-SVG glyph marked `aria-hidden="true"` plus
`<span class="tab-label">Today</span>` as the accessible name. **Inline SVG only** — no icon font,
no image file, so the precache list and the manifest are untouched.

| id | KEEP/NEW | element | notes |
| --- | --- | --- | --- |
| `page-today` | NEW | `<section class="page">` | visible by default |
| `page-add` | NEW | `<section class="page" hidden>` | |
| `page-foods` | NEW | `<section class="page" hidden>` | |
| `page-goals` | NEW | `<section class="page" hidden>` | |
| `tabbar` | NEW | `<nav aria-label="Sections">` | fixed to the bottom |
| `tab-today` / `tab-add` / `tab-foods` / `tab-goals` | NEW | `<a class="tab" href="#today">` … | exactly one carries `aria-current="page"` |
| `today-heading` | NEW | `<h1 class="page-title" tabindex="-1">Today</h1>` | focus target |
| `add-heading` | NEW | `<h1 class="page-title" tabindex="-1">Add</h1>` | focus target |
| `saved-heading` | KEEP | `<h1 class="page-title" tabindex="-1">Foods</h1>` | **text changes from "Saved foods" to "Foods"; the id and `tabindex="-1"` stay**, so `focusAfterDelete` and its test keep working |
| `goals-heading` | KEEP | `<h1 class="page-title" tabindex="-1">Goals</h1>` | **gains `tabindex="-1"`**; was an `<h2>` with no tabindex |

Four `<h1>`s, one per page, only one of them inside a non-`hidden` section at a time. That is
valid and gives each page its own document title line. There is **no** global `<h1>`; the app name
lives in `<title>Macro Counter</title>` (keep that string — `scripts/check-sw.mjs` asserts the
offline shell contains `<title>Macro Counter`).

### 4.2 Page 1 — Today (`#page-today`): totals + the four-bar graph

```html
<h1 class="page-title" id="today-heading" tabindex="-1">Today</h1>

<div class="bars" aria-live="polite">
  <div class="bar-row" data-key="kcal">
    <p class="bar-head"><span class="bar-name">Calories</span>
       <span class="bar-value"><span id="kcal">0</span> <span class="unit">kcal</span></span></p>
    <div class="bar" id="kcal-bar" role="img" aria-label="Calories 0 kcal, no goal set">
      <span class="bar-fill"></span></div>
    <p class="bar-goal" id="kcal-goal"></p>
    <p class="note" id="kcal-note"></p>
  </div>
  <!-- identical structure for data-key="protein" | "carbs" | "fat" -->
  <p class="alcohol-line">Alcohol <span id="alcohol-value">0</span> <span class="unit">g</span>
     · 7 kcal/g · counts toward kcal, not a goal</p>
</div>
```

| id | KEEP/NEW | content written by `main.ts` | example |
| --- | --- | --- | --- |
| `kcal` | KEEP | integer kcal consumed today, number only | `1717` |
| `kcal-bar` | NEW | `<div role="img">`; `aria-label` = `barLabel("Calories", p, "kcal")` | `Calories 1717 of 1895 kcal, 178 kcal left` |
| `kcal-goal` | NEW | `goalText(p, "kcal")` | `1717 / 1895 kcal` |
| `kcal-note` | NEW | `remainderText(p, "kcal")` | `178 kcal left` |

(The examples in this table are all for today `112 / 180 / 61 / 0` with goals `150 / 200 / 55`,
so the goal kcal is `4·150 + 4·200 + 9·55 = 1895` — verified with node.)
| `protein-value` | KEEP | grams, number only | `112` |
| `protein-bar` | KEEP (element type changes `<progress>` → `<div role="img">`) | `aria-label` = `barLabel("Protein", p)` | `Protein 112 of 150 g, 38 g left` |
| `protein-goal` | KEEP | `goalText(p)` | `112 / 150 g` |
| `protein-note` | KEEP | `remainderText(p)` | `38 g left` |
| `carbs-value` / `carbs-bar` / `carbs-goal` / `carbs-note` | KEEP | as protein | `180 / 200 g`, `20 g left` |
| `fat-value` / `fat-bar` / `fat-goal` / `fat-note` | KEEP | as protein | `61 / 55 g`, `6 g over` |
| `alcohol-value` | KEEP | grams, number only | `14` |

Rules:
- Bar order is **Calories, Protein, Carbs, Fat**, then the alcohol text line. Alcohol has **no**
  bar, **no** goal and **no** note of its own: `#alcohol-goal`, `#alcohol-bar` and
  `#alcohol-note` must **not exist** (a markup test asserts their absence).
- `main.ts` sets the fill with `fill.style.width = p.percent + "%"` — `p.percent` is already
  clamped to 0..100 by the existing `progressFor`, which is how over-goal bars are capped (D10).
- Over-goal: `row.classList.toggle("over", p.over > 0)` on the `.bar` element. CSS gives `.over`
  a `--over` fill **and** a hatch; the note text independently ends in `g over` / `kcal over`.
- Goal unset: `bar.dataset.goal = p.hasGoal ? "set" : "unset"`. `[data-goal="unset"]` → dashed
  track border, 0% fill. The element is never `hidden`, so the graph keeps four rows.
- **No `aria-live` on the individual bars.** `.bars` is the single polite live region. The old
  `aria-live` on `<header class="today">` and on `<section class="numbers">` is removed — two
  competing regions is the bug to avoid.
- `role="img"` + `aria-label` is deliberate: it makes each bar one atomic announcement.
  Do **not** use `role="progressbar"`; it would force `aria-valuenow`/`min`/`max` bookkeeping and
  announce a bare percentage instead of the grams.

### 4.3 Page 2 — Add (`#page-add`): the eight +/- controls and the drink button

```html
<h1 class="page-title" id="add-heading" tabindex="-1">Add</h1>
<div class="adjust-row" data-key="protein">
  <label class="adjust-label" for="protein-amount">Protein</label>
  <input id="protein-amount" inputmode="decimal" placeholder="5" autocomplete="off" />
  <button id="protein-sub" type="button" aria-label="Subtract protein">−</button>
  <button id="protein-add" type="button" aria-label="Add protein">+</button>
</div>
<!-- carbs, fat, alcohol identically -->
<button id="drink-add" type="button" class="wide">+ 1 standard drink (14 g)</button>
<p class="error" id="adjust-error" role="alert"></p>
```

All twelve ids are **KEEP**: `protein-amount`/`-sub`/`-add`, `carbs-…`, `fat-…`, `alcohol-…`,
`drink-add`, `adjust-error`. The `aria-label` strings on the eight buttons stay byte-identical
(`Add protein`, `Subtract protein`, `Add carbs`, …). The labels become **visible**
(`<label class="adjust-label">`, no longer `.visually-hidden`) because the page no longer has the
big number next to each field; keep `for="…-amount"` so the association is explicit either way.
Error copy is unchanged: `Enter grams first.` and
`` `Enter grams between 0 and 2000 for ${key}.` `` — `tests/markup.test.ts` pins the first.

The Add page shows a small read-back of the current number next to each row so the user is not
blind after a tap: `<span class="adjust-now" data-key="protein">` with **no id** (it is addressed
by `[data-key]`, which keeps the "each id exactly once" rule simple and avoids a second
`#protein-value`). `main.ts` writes it in `renderTotals()` via
`document.querySelectorAll<HTMLElement>(".adjust-now")`.

### 4.4 Page 3 — Foods (`#page-foods`)

```html
<h1 class="page-title" id="saved-heading" tabindex="-1">Foods</h1>
<ul id="saved-list" class="saved"></ul>
<p class="note" id="saved-empty">Nothing saved yet.</p>
<details id="saved-new">
  <summary>New food</summary>
  <form id="saved-form" novalidate>
    <label>Name <input name="name" autocomplete="off" required /></label>
    <div class="grid4">
      <label>Protein <input name="protein" inputmode="decimal" placeholder="0" autocomplete="off" /></label>
      <label>Carbs   <input name="carbs"   inputmode="decimal" placeholder="0" autocomplete="off" /></label>
      <label>Fat     <input name="fat"     inputmode="decimal" placeholder="0" autocomplete="off" /></label>
      <label>Alcohol <input name="alcohol" inputmode="decimal" placeholder="0" autocomplete="off" /></label>
    </div>
    <button type="submit">Save food</button>
    <p class="error" id="saved-error" role="alert"></p>
  </form>
</details>
```

`saved-heading`, `saved-list`, `saved-empty`, `saved-form`, `saved-error` are all **KEEP** with
identical semantics; `saved-new` is **NEW** (the disclosure, D18). Row markup, the
`Add <name> to today` / `Delete saved food <name>` aria-labels, the `window.confirm` on delete and
`focusAfterDelete` are all unchanged — `saved-heading` is still the empty-list focus fallback.
The field `name=` attributes stay `name`/`protein`/`carbs`/`fat`/`alcohol` (a test iterates
`["name", ...AMOUNT_KEYS]`).

### 4.5 Page 4 — Goals (`#page-goals`): four linked values, eight step buttons

```html
<h1 class="page-title" id="goals-heading" tabindex="-1">Goals</h1>
<form id="goals-form" novalidate>
  <div class="goal-row" data-key="kcal">
    <label class="goal-label" for="goal-kcal">Calories</label>
    <input id="goal-kcal" name="kcal" inputmode="numeric" autocomplete="off" />
    <span class="goal-unit">kcal</span>
    <button id="goal-kcal-sub" type="button" aria-label="Decrease calorie goal by 50">−</button>
    <button id="goal-kcal-add" type="button" aria-label="Increase calorie goal by 50">+</button>
  </div>
  <div class="goal-row" data-key="protein">
    <label class="goal-label" for="goal-protein">Protein</label>
    <input id="goal-protein" name="protein" inputmode="decimal" autocomplete="off" />
    <span class="goal-unit">g</span>
    <button id="goal-protein-sub" type="button" aria-label="Decrease protein goal by 5 grams">−</button>
    <button id="goal-protein-add" type="button" aria-label="Increase protein goal by 5 grams">+</button>
  </div>
  <!-- carbs and fat identically -->
  <p class="error" id="goals-error" role="alert"></p>
</form>
<p class="note" id="goals-hint">
  Calories always come from the macros: 4 kcal per gram of protein and carbs, 9 for fat.
  Changing calories keeps the current macro ratio and rounds each macro to whole grams, so the
  calorie total can land a few kcal from the number you typed. Set a goal to 0 to turn it off.
</p>
```

| id | KEEP/NEW | notes |
| --- | --- | --- |
| `goals-form` | KEEP | `novalidate`; `submit` handler only `preventDefault()`; **no submit button** (D12) |
| `goals-error` | KEEP | `role="alert"` |
| `goals-heading` | KEEP, gains `tabindex="-1"` | text `Goals` |
| `goal-kcal` | NEW | `inputmode="numeric"`, `name="kcal"` |
| `goal-protein` / `goal-carbs` / `goal-fat` | NEW | `inputmode="decimal"`, `name` matches `MacroKey` |
| `goal-kcal-sub` / `goal-kcal-add` | NEW | step 50 kcal |
| `goal-protein-sub` / `-add`, `goal-carbs-sub` / `-add`, `goal-fat-sub` / `-add` | NEW | step 5 g |
| `goals-hint` | NEW | the rounding-drift copy above; it is the UI copy the owner asked for |

Behaviour:
- Field values are rendered from state on every repaint: `goal-kcal` ← `String(goalCalories(goals))`,
  `goal-<macro>` ← `formatGrams(goals[macro])`. **`0` renders as `0`, not as an empty string** —
  the old `fillGoalsForm` wrote `""` for 0; with four linked numbers an empty box would read as
  "unknown" rather than "off". Update `fillGoalsForm` accordingly and rename it `renderGoals`.
- Do **not** overwrite a field the user is currently editing: in `renderGoals`, skip any input
  that is `document.activeElement`. Otherwise typing "20" into calories is clobbered on the
  first `input` event.
- Reject copy: `` `${key} goal must be grams between 0 and 2000.` `` (unchanged wording, so the
  existing phrasing convention holds) and a new
  `Calorie goal must be a whole number between 0 and 8000.`
- `alcohol` must appear **nowhere** inside `#goals-form` — `tests/markup.test.ts` slices from
  `id="goals-form"` to the next `</form>` and asserts the slice does not contain `alcohol`.
  The slice now contains `goal-kcal`, which is fine.

### 4.6 Renames and the tests that must be updated

Only **one** id changes meaning, and **no id is deleted**:

| old | new | why |
| --- | --- | --- |
| `#protein-bar`, `#carbs-bar`, `#fat-bar` | same ids, element changes `<progress max="100" value="0">` → `<div role="img" aria-label="…"><span class="bar-fill"></span></div>` | D8 |
| `<h2 id="saved-heading">Saved foods</h2>` | `<h1 id="saved-heading" tabindex="-1">Foods</h1>` | page title; id and tabindex kept on purpose |
| `<h2 id="goals-heading">Daily goals</h2>` | `<h1 id="goals-heading" tabindex="-1">Goals</h1>` | page title |

Tests that assert something which **will no longer be true** and therefore must be updated
(nothing else in `tests/` may be weakened):

1. `tests/pwa.test.ts`, `describe("index.html inputs")`:
   `expect(count(html, 'inputmode="decimal"')).toBe(11)` → **`toBe(14)`**.
   Count: 4 Add-page amount fields + 4 Foods-form fields + 3 Goals macro fields = 11, plus the
   3 new Goals macro fields… precisely: Add 4, Foods 4, Goals macros 3 — that is 11 today
   (Goals already has 3). The new total is Add 4 + Foods 4 + Goals macros 3 = 11 **unchanged**,
   because `#goal-kcal` uses `inputmode="numeric"` (D19). **So this test needs no change —
   verify the count is still 11 after the edit and only touch the number if it is not.**
   The accompanying assertion that `<input name="name" …>` has no `inputmode` still holds.
2. `tests/markup.test.ts`, `REQUIRED_IDS`: append the new ids
   (`page-today`, `page-add`, `page-foods`, `page-goals`, `tabbar`, `tab-today`, `tab-add`,
   `tab-foods`, `tab-goals`, `today-heading`, `add-heading`, `kcal-bar`, `kcal-goal`, `kcal-note`,
   `goals-heading`, `goals-hint`, `saved-new`, `goal-kcal`, `goal-protein`, `goal-carbs`,
   `goal-fat`, and the eight `goal-*-sub` / `goal-*-add`). The derived entries
   `AMOUNT_KEYS.flatMap(…)` and `MACRO_KEYS.flatMap(…)` keep working unchanged.
3. `tests/markup.test.ts`,
   `it("makes the saved-foods heading focusable…")`:
   asserts the literal `'id="saved-heading" tabindex="-1"'`. Keep the attribute **in that order**
   on the new `<h1>` and the test passes untouched. Write
   `<h1 class="page-title" id="saved-heading" tabindex="-1">Foods</h1>` — `class` before `id` is
   fine, the substring is `id="saved-heading" tabindex="-1"`.
4. `tests/pwa.test.ts`, `describe("src/style.css: phone layout")`: the `input {` and `button {`
   rules must keep `font-size: 1rem`, no `font: inherit`, and `min-*: 2.75rem`. Do not touch
   those two rules. The `.saved li { … flex-wrap: wrap … }` and `--field-border: #6b7686`
   assertions must also keep holding.
5. `tests/markup.test.ts`, `it("has no history UI")`: `src/main.ts` lowercased must not contain
   `history`, `chart` or `calendar`. **Therefore: no `history.pushState`, no
   `history.replaceState`, and nothing named `chart`.** Use `location.hash`, the `hashchange`
   event, and the words `bar` / `bars`.
6. `tests/markup.test.ts`, `it("repaints only the numbers on a write…")`: `commit()`'s body must
   contain `renderTotals()` and must **not** contain `renderSaved()`. Keep that. If the Goals
   page needs repainting on a day change, call `renderGoals()` from `render()`, not from
   `commit()`.

---

## 5. File-by-file plan

### 5.1 `index.html`

Keep `<head>` byte-identical (§2). Replace the whole `<body>` content with the four `<section
class="page">` blocks from §4 plus the `<nav id="tabbar">`, then the unchanged
`<script type="module" src="/src/main.ts">`. `<main>` stays the single wrapper so the existing
`main { max-width: 34rem; margin: 0 auto }` and safe-area padding keep working.
No second HTML file (D20). No `<img>`, no icon font — tab glyphs are inline `<svg aria-hidden="true">`.

### 5.2 `src/macros.ts`

Purely additive except the two optional-parameter edits in §3.2. Add the §3.1 constants and types
and the §3.2 functions, implemented exactly as §3.3. Do not change `adjust`, `calories`,
`progressFor`, `parseGrams`, `stepCommand`, `coerceState`, `migrateV1`, `sanitizeGrams` or any
existing constant — 63 macro tests depend on them. Update the file's header comment: the
"One screen" sentence is now wrong; replace it with the ACTIVE principle's wording
("a few short pages: Today, Add, Foods, Goals") without copying the whole AGENTS.md bullet.

### 5.3 `src/storage.ts` — **no change at all**

**No version bump. `STATE_VERSION` stays `2` and `STATE_KEY` stays `macro-tracker:state:v2`.**
Reasons, stated for the reviewer:

1. **The calorie goal is derived, so there is no new stored field.** `Goals` keeps exactly
   `{protein, carbs, fat}`. Storing a calorie goal would create a second source of truth that
   could disagree with the grams — the whole thing the owner asked us to prevent.
2. **No existing field changes type or meaning.** Goal grams become whole numbers in practice,
   but `sanitizeGrams` already accepts and preserves whole numbers, and a legacy 1-decimal goal
   still loads, still renders and is normalised on the user's first Goals-page edit (D16). That
   is a value change the user initiated, not a migration.
3. **`coerceState` ignores `src["version"]`** (src/macros.ts:254-291) and always stamps
   `STATE_VERSION`, so a bump would be inert unless we added version gating — new code, new risk,
   zero benefit.
4. A bump would mean a new key, which would mean the current `macro-tracker:state:v2` payload is
   no longer the one that blocks re-migration, and the v1→v2 migration could fire a second time
   on a user who already has data. That is the exact double-count failure the design avoids.

What must keep working, verbatim, and is already covered by the 20 storage tests:
`loadState` order (v2 → quarantine unreadable v2 under `macro-tracker:state:v2:corrupt` → migrate
v1 → `emptyState()` writing nothing); `V1_KEY` is **read-only** forever (no `removeItem` anywhere
in `src/`); the presence of v2 is the only re-migration guard; `saveState` swallows a throwing
store. The new pages must not add a second writer: all writes still go through `saveState(state)`
from `src/main.ts`.

The route is **not** persisted (D6), so no new key and nothing new in `localStorage`.

### 5.4 `src/main.ts` — thin wiring, target under ~300 lines

Keep: `el()`, `field()`, `commit()` (including `today = localDay()` inside it and
`renderTotals()`-only), `savedSummary`, `savedRow`, `focusAfterDelete`, `renderSaved`,
`applyStep`, the eight `+`/`−` wirings, `drink-add`, the `saved-form` submit handler,
`checkDayRollover` with its 30 s interval and `visibilitychange`, and the whole service-worker
registration block **byte-identical** (`tests/pwa.test.ts` pins the register string).

Add:

```ts
const ROUTES = ["today", "add", "foods", "goals"] as const;
type Route = (typeof ROUTES)[number];

/** Empty, unknown and mixed-case hashes all resolve to "today" (D2, D3). */
function routeFrom(hash: string): Route {
  const name = hash.replace(/^#\/?/, "").toLowerCase();
  return (ROUTES as readonly string[]).includes(name) ? (name as Route) : "today";
}

function showRoute(route: Route, moveFocus: boolean): void {
  for (const name of ROUTES) {
    el(`page-${name}`).hidden = name !== route;
    const tab = el(`tab-${name}`);
    if (name === route) tab.setAttribute("aria-current", "page");
    else tab.removeAttribute("aria-current");
  }
  if (moveFocus) el(HEADING_OF[route]).focus();
}
```

with `const HEADING_OF: Record<Route, string> = { today: "today-heading", add: "add-heading",
foods: "saved-heading", goals: "goals-heading" }`.
Wire `window.addEventListener("hashchange", () => showRoute(routeFrom(location.hash), true))` and
call `showRoute(routeFrom(location.hash), false)` once at startup — `false` is D5.
**No `history.*` call** (§4.6 item 5). The tab `<a>` elements need **no** click handler: the
browser changes the hash, `hashchange` fires, we repaint. That is the whole router.

Rewrite `renderTotals()` to:

```ts
function renderBar(key: "kcal" | MacroKey, name: string, p: Progress, unit: string): void {
  el(`${key}-goal`).textContent = goalText(p, unit);
  const note = el(`${key}-note`);
  note.textContent = remainderText(p, unit);
  note.classList.toggle("over", p.over > 0);
  const bar = el(`${key}-bar`);
  bar.setAttribute("aria-label", barLabel(name, p, unit));
  bar.classList.toggle("over", p.over > 0);
  bar.dataset["goal"] = p.hasGoal ? "set" : "unset";
  const fill = bar.firstElementChild;
  if (fill instanceof HTMLElement) fill.style.width = `${p.percent}%`;
}
```

called once for `kcal` (with `calorieProgress(day, state.goals)` and unit `"kcal"`) and once per
`MACRO_KEYS` (unit `"g"`). Keep `kcalEl.textContent = String(calories(day))` and the
`AMOUNT_KEYS` value loop, and add the `.adjust-now` read-back loop (§4.3). Note `bar.dataset["goal"]`
with bracket access: `noUncheckedIndexedAccess` makes dotted `dataset.goal` a type error on read
but assignment is fine either way — use brackets consistently to stay safe.

Replace the `goals-form` submit handler with live editing (D12, D13):

- `goalsForm.addEventListener("submit", (ev) => ev.preventDefault())`.
- For each of the four rows, a `change` listener on the input that parses and commits:
  `goal-kcal` → `parseCalories` then `setCalorieGoal`; `goal-<macro>` → `parseGrams` then
  `setMacroGoal`. `null` → write the reject message to `#goals-error` and **leave state alone**.
- An `input` listener that only validates (sets or clears `#goals-error`) and does not commit.
- The eight buttons → `stepCalorieGoal` / `stepMacroGoal`, committing immediately.
- A single `commitGoals(next: Goals)` helper: `state = { ...state, goals: next }`,
  `saveState(state)`, `renderGoals()`, `renderTotals()`. Both repaints, so the Today bars are
  already right when the user taps the Today tab. Do **not** put this in `commit()`.
- `renderGoals()` (renamed from `fillGoalsForm`) fills all four fields from state, skipping
  `document.activeElement` (§4.5).

`render()` becomes `renderTotals(); renderSaved(); renderGoals();`.

### 5.5 `src/style.css` — layout, the tab bar, and the bars

**Do not touch** the `:root`/light-scheme token blocks, the `input {}` rule, the `button {}` rule,
`.saved li {}`, `.visually-hidden {}`, or the four `env(safe-area-inset-*)` references in
`main {}` — every one of them is pinned by a `tests/pwa.test.ts` assertion.

Change `main`'s bottom padding so content clears the fixed tab bar:

```css
main {
  /* unchanged top/right/left */
  padding-bottom: calc(3.5rem + env(safe-area-inset-bottom, 0px) + 1rem);
}
```

(keeps an `env(safe-area-inset-bottom` occurrence, which the test requires.)

Add:

```css
.page[hidden] { display: none; }          /* explicit: belt and braces over the UA default */
.page-title   { margin: 0 0 0.75rem; font-size: 1.5rem; }
.page-title:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }

#tabbar {
  position: fixed;
  inset: auto 0 0 0;
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  background: var(--card);
  border-top: 1px solid var(--field-border);
  padding-top: 4px;
  /* The home indicator. 0 on an iPhone SE, 34px on a notched phone. */
  padding-bottom: calc(4px + env(safe-area-inset-bottom, 0px));
}

.tab {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  min-height: 44px;          /* 44px minimum tap target */
  text-decoration: none;
  color: var(--muted);
  font-size: 0.7rem;
}
.tab[aria-current="page"] { color: var(--accent); font-weight: 700; }

.bar {
  height: 0.75rem;
  border-radius: 0.375rem;
  background: var(--field-bg);
  border: 1px solid var(--field-border);
  overflow: hidden;
}
.bar[data-goal="unset"] { border-style: dashed; }
.bar-fill { display: block; height: 100%; width: 0%; background: var(--accent); }
/* Over goal: colour AND a hatch, never colour alone. The note text says "over" too. */
.bar.over .bar-fill {
  background: var(--over);
  background-image: repeating-linear-gradient(45deg,
    rgb(0 0 0 / 0.35) 0 4px, rgb(0 0 0 / 0) 4px 8px);
}
@media (prefers-reduced-motion: reduce) { .bar-fill { transition: none; } }
```

`.bars`, `.bar-row`, `.bar-head`, `.bar-name`, `.bar-value`, `.bar-goal`, `.alcohol-line`,
`.adjust-row`, `.adjust-label`, `.adjust-now`, `.goal-row`, `.goal-label`, `.goal-unit`,
`#saved-new` get straightforward flex/grid rules. `.goal-row` is
`grid-template-columns: 1fr auto auto auto` with the label spanning the first row at 375px.
**Never set a `font-size` below `1rem` on an `input`** — the global rule's explicit `1rem` is the
only thing stopping iOS from zooming, and `.goal-label` / `label` are `0.85rem` (§8 R6).
The Foods list scrolls with the page; do not give `#saved-list` its own `overflow: auto`
(a nested scroller on iOS traps the page's own scroll-to-top gesture).

#### Vertical budget at 375×667 (iPhone SE)

Two cases. `env(safe-area-inset-bottom)` is **0** on an SE — it has a physical home button, no
home indicator — so the budget must not rely on the inset for breathing room.

| | installed (standalone) | Safari tab |
| --- | --- | --- |
| viewport height | 667 | 667 |
| minus status bar / Safari chrome | − 20 | − 48 top, − 51 bottom bar |
| **visible viewport** | **647** | **568** |
| minus `#tabbar` (4 + 44 + 4 + 1 border, inset 0) | − 53 | − 53 |
| minus `main` padding-top (`max(1rem, inset-top)` = 16) | − 16 | − 16 |
| **content height available** | **578** | **499** |

**Design target: every page must fit in 499 px of content at 375 px wide.** On a notched phone the
tab bar costs 53 + 34 = 87 px but the viewport is taller (844), so SE is the binding constraint.
Per-page budget the coder should hit:

| page | element | px |
| --- | --- | --- |
| Today | `h1` + margin | 36 |
| | 4 bar rows × (head 22 + bar 12 + goal 20 + note 18 + gap 10) | 4 × 82 = 328 |
| | alcohol text line (wraps to 2 lines at 375px) | 44 |
| | **total** | **408** (91 px slack) |
| Add | `h1` + margin | 36 |
| | 4 rows × (visible label 18 + control row 44 + gap 10) | 4 × 72 = 288 |
| | drink button + margin | 52 |
| | `#adjust-error` reserved line | 20 |
| | **total** | **396** (103 px slack) |
| Goals | `h1` + margin | 36 |
| | 4 rows × (label 18 + control row 44 + gap 10) | 4 × 72 = 288 |
| | `#goals-error` reserved line | 20 |
| | `#goals-hint` (≈ 4 lines at 0.85rem) | 76 |
| | **total** | **420** (79 px slack) |
| Foods | `h1` + margin | 36 |
| | `<details>` summary, collapsed | 44 |
| | **chrome total** | **80**, leaving **419 px** ≈ 6 rows before the page scrolls |

Foods is the page allowed to scroll (long list, or the disclosure opened). The other three must
not in the common case. If Today overflows, cut the `.bar-goal` line and fold "112 / 150 g" into
`.bar-value` — but keep `#protein-goal` in the DOM, because tests assert the id.

### 5.6 `src/sw.js` — **no change**

The precache list and the cache name are both generated by `vite.config.ts` at build time, so:

- **A new asset needs no `sw.js` edit** as long as it is either (a) referenced from `index.html`
  / imported from `src/*.ts` so Vite bundles it — `generateBundle` takes every bundle key except
  `index.html` (vite.config.ts:33-35) — or (b) dropped into `public/`, which is read with
  `readdirSync` (vite.config.ts:37-42). Both paths are automatic. This plan adds **no** new
  asset: tab glyphs are inline SVG and there is no new CSS or JS file.
- **The cache name needs no manual bump.** It is
  `macros-v1-${sha256(precache.join("\n")).slice(0,8)}` (vite.config.ts:44-50), and the precache
  entries contain Vite's content hashes. `src/main.ts` and `src/style.css` both change in this
  task, so `assets/index-*.js` and `assets/index-*.css` get new names and the cache version moves
  on its own. Verify after the build that `dist/sw.js`'s `CACHE` differs from the baseline
  `macros-v1-a2a8591d`.
- **Edge case to know, not to fix:** a change to `index.html` *alone* would not move the cache
  name, because `index.html` is filtered out of the hashed list. That is safe because navigations
  are network-first (src/sw.js:67-70) and the shell is the only mutable URL. It is not safe to
  rely on when only the HTML changes offline — mention it, do not engineer around it.
- **`cache.match(target, { ignoreVary: true })` at src/sw.js:56 is still present and must stay.**
  It is the fix for the `Vary: Origin` precache miss (a precache entry is stored from a plain URL
  string with no `Origin` header, while the browser asks for the module script and the
  `crossorigin` stylesheet in CORS mode). `tests/pwa.test.ts` pins both `ignoreVary: true` and the
  absence of `caches.match`. Keep `caches.open(CACHE)` for both lookups.
- Run `npm run check:sw` once after the build; it should report **18/18**. It is not part of
  `npm test` because it needs a build and a `vite preview` server (and `--bypass-lock`, since
  vite 8 refuses a second preview per project).

### 5.7 `vite.config.ts` — **no change**

Nothing here needs to move. Do not import it from a test as a module: it pulls
`node:fs`/`node:crypto`/`process` into the typecheck program and there is no `@types/node`
(TS2591). `tests/pwa.test.ts` already reads it as `?raw` text; keep that pattern.

### 5.8 `tests/`

`tests/macros.test.ts` — extend only, never weaken. The 63 existing cases must stay green,
including the `goalText`/`remainderText` string assertions (the new `unit` parameter defaults to
`"g"`, so they do). Add the cases named in §7.1.

`tests/markup.test.ts` — extend `REQUIRED_IDS` (§4.6 item 2) and add the tab-bar / page / bar
assertions from §7.2. The "has no history UI", "no innerHTML", "reads the local day inside
commit", "repaints only the numbers on a write", "restores focus after the saved list is
rebuilt", "applies no hidden default step" and "saved-foods heading focusable" tests must all
pass **unmodified**.

`tests/pwa.test.ts` — extend with the tab-bar CSS assertions from §7.3. Verify the
`inputmode="decimal"` count is still 11 (§4.6 item 1) and only change the number if the build
proves otherwise. Do not weaken any head/manifest/sw assertion.

`tests/storage.test.ts` — **unchanged**. Its 20 tests are the proof that the migration and the
quarantine behaviour survived.

No new test file is required. If the coder wants one, `tests/goals.test.ts` for the §3.4 examples
is acceptable; it must be DOM-free and must not import `vite.config.ts` as a module.
**No new devDependency.** No jsdom, no happy-dom, no Playwright.

### 5.9 `README.md`

The first paragraph still says "Deliberately tiny: one screen, no framework, no accounts, no
server, no history UI" — the "one screen" clause is now false. Rewrite the first two paragraphs to
describe the four pages and the bottom tab bar, the linked goals (calories always derived from
macros, 4/4/9/7, no direct calorie entry, changing calories preserves the macro ratio and may land
a few kcal off), and the bar graph. Keep "no framework, no accounts, no server, no history UI".
Keep the `VITE_BASE` section, the four npm commands and the entire "Use it on your iPhone"
section unchanged — the storage-eviction paragraph is still accurate and valuable.
Mention that the four hash routes (`#today`, `#add`, `#foods`, `#goals`) are shareable and
reload-safe.

---

## 6. Acceptance criteria

Each one is mechanically checkable from a loaded page (browser console) or from a test. Expected
strings are exact.

- [ ] **AC1 — calories are always derived from macros, everywhere.**
  `grep -c 'name="calories"' index.html` is `0`, and no input anywhere writes a calorie **total**:
  `#goal-kcal` is a *goal* field and goes through `setCalorieGoal`, which only ever writes macro
  grams. With today at protein 10, carbs 10, fat 10, alcohol 10, `#kcal` reads `240`
  (40 + 40 + 90 + 70). No field exists that can set today's kcal directly.

- [ ] **AC2 — the four goal values are mutually consistent.**
  From `{0,0,0}`, type `2000` into `#goal-kcal` and blur: `#goal-protein` = `150`,
  `#goal-carbs` = `200`, `#goal-fat` = `67`, `#goal-kcal` = `2003` (E1). Then type `187` into
  `#goal-protein` and blur: `#goal-kcal` = `4·187 + 4·200 + 9·67` = `2151`, carbs and fat unchanged.
  At every moment `Number(#goal-kcal.value) === 4·P + 4·C + 9·F` using the three visible gram
  values.

- [ ] **AC3 — the calorie goal preserves the macro ratio.**
  From `{150, 200, 67}`, type `2500` into `#goal-kcal` and blur → `187 / 250 / 84`, `#goal-kcal`
  = `2504` (E2). Protein's share of goal kcal is 748/2504 = 29.9%, was 600/2003 = 30.0%.
  Lowering to `1200` gives `90 / 120 / 40` and `#goal-kcal` = `1200` (E3).

- [ ] **AC4 — protein-floor spill-over and the all-zero default.**
  From `{0, 200, 60}`, type `2000` into `#goal-kcal` → `#goal-protein` stays `0`,
  `#goal-carbs` = `299`, `#goal-fat` = `90`, `#goal-kcal` = `2006` (E4). No field ever shows a
  negative number or `NaN`. From `{0,0,0}` the split uses 30/40/30 (E6:
  `splitCalories({0,0,0}, 1800)` → `{135, 180, 60}`, exactly `1800` kcal).
  `splitCalories({protein:-0.5, carbs:0.3, fat:0.2}, 1000)` → `{0, 150, 44}` (E5).

- [ ] **AC5 — step buttons and live update.**
  `#goal-kcal-add` / `#goal-kcal-sub` move the calorie target by 50; `#goal-protein-add` /
  `-sub` and the carbs/fat pairs move grams by 5. One tap on `#goal-kcal-add` from
  `{150, 200, 67}` gives `154 / 205 / 69` and `#goal-kcal` = `2057` (E7). One tap on
  `#goal-protein-sub` from `{3, 200, 60}` gives `#goal-protein` = `0` and `#goal-kcal` = `1340`
  (E8). Every other field repaints on the same tap, with no Save button anywhere on the page
  (`#page-goals` contains no `type="submit"`). State survives `location.reload()`.

- [ ] **AC6 — the bar graph, accessible and capped.**
  `#page-today` contains exactly four `.bar` elements, with ids `kcal-bar`, `protein-bar`,
  `carbs-bar`, `fat-bar`, in that document order. With today `112 / 180 / 61 / 0` and goals
  `150 / 200 / 55`:
  `#protein-goal` = `112 / 150 g`, `#protein-note` = `38 g left`,
  `#protein-bar` `aria-label` = `Protein 112 of 150 g, 38 g left`, fill width `75%`;
  `#fat-goal` = `61 / 55 g`, `#fat-note` = `6 g over`,
  `#fat-bar` `aria-label` = `Fat 61 of 55 g, 6 g over`, `#fat-bar` has class `over`,
  **fill width exactly `100%`** (capped);
  `#kcal-goal` = `1717 / 1895 kcal`, `#kcal-note` = `178 kcal left`
  (goal kcal = `4·150 + 4·200 + 9·55` = `1895`; `1895 − 1717` = `178`).
  With a goal of `0`, that bar's `#…-goal` reads `112 g · no goal set`, `#…-note` is `""`,
  `aria-label` ends `, no goal set`, `data-goal="unset"` and fill width `0%`. Over-goal is signalled
  by the note text and a hatch pattern, not by colour alone.

- [ ] **AC7 — alcohol is a number only.**
  `document.getElementById("alcohol-bar")`, `"alcohol-goal"` and `"alcohol-note"` are all `null`.
  `#page-goals` contains no occurrence of `alcohol`. `#alcohol-value` exists on `#page-today` and
  `#alcohol-amount`/`-add`/`-sub` exist on `#page-add`. One tap on `#drink-add` sets
  `#alcohol-value` to `14` and raises `#kcal` by `98`.

- [ ] **AC8 — four pages, hash routing, back gesture.**
  Loading `/` shows `#page-today` and hides the other three (`.hidden === true`), with
  `#tab-today[aria-current="page"]` and no `aria-current` on the other three. Clicking
  `#tab-goals` sets `location.hash` to `#goals`, shows only `#page-goals`, moves
  `aria-current`, and `document.activeElement.id === "goals-heading"`. `history.back()` returns
  to `#today` and the focus and `aria-current` follow. `location.hash = "#nonsense"` and
  `location.hash = ""` both show Today and **do not rewrite the URL**. A reload at `#foods`
  opens Foods. Checked in the source: `src/main.ts` contains no `history.` call and
  `index.html` contains no `role="tablist"` or `role="tab"`.

- [ ] **AC9 — the tab bar is thumb-reachable, safe-area aware and 44px.**
  `getComputedStyle(document.getElementById("tabbar")).position === "fixed"` and its `bottom`
  is `0px`. Its `paddingBottom` resolves to `4px` on a device with no home indicator and to
  `38px` where `env(safe-area-inset-bottom)` is 34px. Every `.tab` has
  `getBoundingClientRect().height >= 44`. `src/style.css` contains
  `padding-bottom: calc(4px + env(safe-area-inset-bottom, 0px))` inside the `#tabbar` rule and
  `min-height: 44px` inside the `.tab` rule.

- [ ] **AC10 — each page fits 375×667 without scrolling (Foods excepted).**
  At a 375×667 viewport with the tab bar rendered, `document.documentElement.scrollHeight <=
  window.innerHeight` while on `#today`, `#add` and `#goals` with goals set and `#adjust-error`
  empty. On `#foods` with `#saved-new` closed and up to 6 saved items, the same holds; with the
  disclosure open or a longer list the page may scroll, and nothing is clipped at 320px width.

- [ ] **AC11 — the 0-floor survives everywhere.**
  Entering `25` on `#page-add` and tapping `#protein-sub` from a total of `10` leaves
  `#protein-value` at `0`, never negative, never `NaN`. Same for carbs, fat and alcohol.
  Entering `2001` is rejected with `#adjust-error` =
  `Enter grams between 0 and 2000 for protein.`; an empty field gives `Enter grams first.`
  On the Goals page no goal field can be driven below `0` (AC4, AC5).

- [ ] **AC12 — storage, migration and quarantine are untouched.**
  `tests/storage.test.ts` passes unmodified (20 tests). `src/storage.ts` has zero diff.
  With only `macro-tracker:entries:v1` present, loading migrates into
  `macro-tracker:state:v2`, leaves the v1 string byte-identical, and a second load does not
  double any number. With `macro-tracker:state:v2` set to `{"days":{"2026-12-06":{"protein":120`
  the raw string appears under `macro-tracker:state:v2:corrupt` after load. Existing goals and
  days survive this change: seed a v2 payload with `goals: {protein: 150, carbs: 200, fat: 60}`
  and three past days, reload, and all of it is still there with `#goal-kcal` = `1940`
  (`4·150 + 4·200 + 9·60`).

- [ ] **AC13 — the PWA still works.**
  `npm run build` emits `dist/sw.js` whose `CACHE` matches `/^macros-v1-[0-9a-f]{8}$/` and
  differs from the baseline `macros-v1-a2a8591d`, and whose `PRECACHE` contains `/`, the hashed
  `.css` and `.js`, `/manifest.webmanifest` and `/apple-touch-icon-180.png` — five entries, no
  more. `src/sw.js` is unchanged and still contains `ignoreVary: true`. `npm run check:sw`
  reports `18/18`. The `<head>` of `index.html` is unchanged and the 33 `tests/pwa.test.ts`
  assertions hold.

- [ ] **AC14 — the gate.** `npm run build` and `npm test` both pass; the test count is **≥ 162**
  with **0 failures** and no test deleted, skipped or weakened.

---

## 7. Test plan

### 7.1 New unit cases in `tests/macros.test.ts` (node, DOM-free)

`describe("goalCalories")`
- `{protein:150, carbs:200, fat:67}` → `2003`.
- `{0,0,0}` → `0`.
- ignores alcohol: there is no alcohol field in `Goals`, so assert the type by passing a
  `{protein:0,carbs:0,fat:0}` and a day with alcohol 100 and showing the goal is still `0`.
- a negative or NaN stored goal is treated as 0: `{protein: -5, carbs: 200, fat: 0}` → `800`.

`describe("goalShares")`
- `{150, 200, 67}` → protein `600/2003`, carbs `800/2003`, fat `603/2003` (use `toBeCloseTo`, 6 dp).
- the three shares sum to `1` (`toBeCloseTo(1, 10)`).
- `{0,0,0}` → exactly `DEFAULT_GOAL_SHARES` (`0.3 / 0.4 / 0.3`).
- `{0, 200, 60}` → `{protein: 0, carbs: 0.5970149, fat: 0.4029851}`.

`describe("splitCalories")`
- E1: `splitCalories(DEFAULT_GOAL_SHARES, 2000)` → `{protein:150, carbs:200, fat:67}`.
- E5 spill-over: `splitCalories({protein:-0.5, carbs:0.3, fat:0.2}, 1000)` → `{0, 150, 44}`.
- E6 degenerate: `splitCalories({protein:0,carbs:0,fat:0}, 1800)` → `{135, 180, 60}`; same for
  all-negative and all-`NaN` share vectors.
- `splitCalories(anyShares, 0)` → `{0,0,0}`.
- clamps the target: `calories` of `-500`, `NaN`, `Infinity` → `{0,0,0}`;
  `99999` behaves exactly like `MAX_GOAL_CALORIES` (8000) and no macro exceeds `MAX_INPUT_GRAMS`.
- shares that do not sum to 1 are normalised: `splitCalories({protein:3, carbs:4, fat:3}, 2000)`
  equals `splitCalories(DEFAULT_GOAL_SHARES, 2000)`.
- never mutates the input shares object.

`describe("setCalorieGoal")`
- E1, E2, E3, E4, E9 verbatim, asserting both the returned `Goals` and `goalCalories` of it.
- invariant: `for (const t of [0, 1, 7, 50, 999, 2000, 2003, 8000])` → every field `>= 0`,
  every field an integer, and `|goalCalories(result) - t| <= 11` (§3.5 #4).
- `setCalorieGoal(g, 0)` → `{0,0,0}` from a non-zero `g`.
- does not mutate the input `Goals`.

`describe("setMacroGoal")`
- rounds to whole grams: `setMacroGoal({0,0,0}, "protein", 150.6)` → `protein 151`.
- clamps at 0: `setMacroGoal({150,200,67}, "protein", -40)` → `protein 0`, carbs/fat untouched.
- clamps at `MAX_INPUT_GRAMS`: `…"carbs", 5000` → `carbs 2000`.
- normalises the untouched macros too: `setMacroGoal({150.4, 200.5, 67}, "fat", 70)` →
  `{150, 201, 70}` (D16; `Math.round(200.5)` is `201`, half-up).
- recomputes calories: `goalCalories(setMacroGoal({150,200,67}, "protein", 187))` → `2151`.

`describe("stepMacroGoal / stepCalorieGoal")`
- E8: `stepMacroGoal({3,200,60}, "protein", -1)` → `{0, 200, 60}`, `goalCalories` `1340`.
- `stepMacroGoal({150,200,67}, "carbs", 1)` → `carbs 205`.
- no snapping: `stepMacroGoal({152,0,0}, "protein", 1).protein` → `157`, not `155` (D14).
- E7: `stepCalorieGoal({150,200,67}, 1)` → `{154, 205, 69}`, `goalCalories` `2057`.
- `stepCalorieGoal({0,0,0}, -1)` → `{0,0,0}` (target clamps at 0, never negative).
- `stepCalorieGoal({0,0,0}, 1)` → the 50 kcal default split: `{4, 5, 2}`
  (`50·0.3/4 = 3.75 → 4`, `50·0.4/4 = 5`, `50·0.3/9 = 1.666… → 2`), `goalCalories` `54`.

`describe("parseCalories")`
- `it.each`: `"" → null`, `"-1" → null`, `"abc" → null`, `"8001" → null`, `"0" → 0`,
  `"2000" → 2000`, `"2000.6" → 2001`, `"8000" → 8000`.

`describe("calorieProgress")`
- day `{112, 180, 61, 0}`, goals `{150, 200, 55}` → `consumed 1717`, `goal 1895`,
  `hasGoal true`, `remaining 178`, `over 0`, `percent 91`.
- alcohol counts: day `{0,0,0,100}`, goals `{150,200,55}` → `consumed 700`.
- goals `{0,0,0}` → `hasGoal false`, `remaining 0`, `over 0`, `percent 0`.
- over: day `{300, 300, 100, 0}` (1200 + 1200 + 900 = 3300) vs goals `{150,200,55}` (1895) →
  `over 1405`, `percent 100`.

`describe("goalText / remainderText with a unit")`
- `goalText(progressFor(1717, 2003), "kcal")` → `"1717 / 2003 kcal"`.
- `goalText(progressFor(1717, 0), "kcal")` → `"1717 kcal · no goal set"`.
- `remainderText(progressFor(1717, 2003), "kcal")` → `"286 kcal left"`.
- `remainderText(progressFor(2100, 2003), "kcal")` → `"97 kcal over"`.
- the no-argument forms still return the `g` strings (regression guard for the default param).

`describe("barLabel")`
- `barLabel("Protein", progressFor(120, 160))` → `"Protein 120 of 160 g, 40 g left"`
  (the owner's example, verbatim).
- `barLabel("Fat", progressFor(61, 55))` → `"Fat 61 of 55 g, 6 g over"`.
- `barLabel("Carbs", progressFor(200, 200))` → `"Carbs 200 of 200 g, goal met"`.
- `barLabel("Protein", progressFor(112, 0))` → `"Protein 112 g, no goal set"`.
- `barLabel("Calories", progressFor(1717, 2003), "kcal")` →
  `"Calories 1717 of 2003 kcal, 286 kcal left"`.
- a 1-decimal consumed value formats short: `barLabel("Fat", progressFor(12.3, 55))` →
  `"Fat 12.3 of 55 g, 42.7 g left"`.

`describe("constants")`
- `DEFAULT_GOAL_SHARES` equals `{protein: 0.3, carbs: 0.4, fat: 0.3}` and its values sum to 1.
- `MAX_GOAL_CALORIES / KCAL_PER_GRAM.carbs === MAX_INPUT_GRAMS` — the invariant behind D15.
- `GOAL_GRAM_STEP === 5`, `GOAL_CALORIE_STEP === 50`.

### 7.2 New markup assertions in `tests/markup.test.ts` (reads `index.html` / `src/main.ts` as text)

- `REQUIRED_IDS` extended per §4.6 item 2, with the existing "defines #%s" and "defines each id
  exactly once" cases covering them automatically.
- Four pages: `for (const r of ["today","add","foods","goals"])`
  `expect(html).toContain(\`id="page-${r}" class="page"\`)` — or assert the two substrings
  separately so attribute order is not over-constrained.
- Exactly three `hidden` page sections in the source and `#page-today` is the one without it:
  `expect(count(html, 'class="page" hidden')).toBe(3)`.
- Tab bar: `expect(html).toContain('<nav id="tabbar" aria-label="Sections">')`;
  four `href="#today"`/`#add`/`#foods`/`#goals` anchors, each exactly once;
  `expect(count(html, 'aria-current="page"')).toBe(1)`.
- Plain links, not ARIA tabs (D1): `expect(html).not.toContain('role="tablist"')` and
  `expect(html).not.toContain('role="tab"')`.
- Focus targets: for each of `today-heading`, `add-heading`, `saved-heading`, `goals-heading`,
  `expect(html).toContain(\`id="${id}" tabindex="-1"\`)` — this also keeps the pre-existing
  saved-heading test honest.
- Bars: four `role="img"` bar divs with ids `kcal-bar`, `protein-bar`, `carbs-bar`, `fat-bar`,
  each followed by a `class="bar-fill"` span; `expect(count(html, 'class="bar-fill"')).toBe(4)`.
- Alcohol has no bar and no goal: `expect(html).not.toContain('id="alcohol-bar"')`,
  `not.toContain('id="alcohol-goal"')`, `not.toContain('id="alcohol-note"')`.
- No direct calorie entry: `expect(html).not.toContain('name="calories"')`; and the only
  calorie input is the goal field — `expect(count(html, 'id="goal-kcal"')).toBe(1)`.
- No `<progress>` left: `expect(html).not.toContain("<progress")`.
- Goals page has no submit button:
  `const goals = html.slice(html.indexOf('id="page-goals"'), html.indexOf("</section>", …));`
  `expect(goals).not.toContain('type="submit"')`.
- `src/main.ts`: `expect(mainSrc).toContain('addEventListener("hashchange"')`;
  `expect(mainSrc.toLowerCase()).not.toContain("history")` (already there — keeps
  `pushState`/`replaceState` out); `expect(mainSrc).not.toContain("innerHTML")` (already there);
  `expect(mainSrc).toContain('aria-current')`; the route resolver falls back to today —
  assert the source contains `"today"` inside the `routeFrom` body slice.
- `src/main.ts` never writes a calorie total: `expect(mainSrc).not.toContain("setCalorie" + "Total")`
  is theatre; instead assert `expect(mainSrc).toContain("setCalorieGoal")` and
  `expect(mainSrc).toContain("goalCalories(")`, i.e. the derived path is the one used.
- Focus on route change only (D5): slice `showRoute` and assert it contains `.focus()`, and
  assert the startup call site contains `showRoute(routeFrom(location.hash), false)`.

### 7.3 New CSS assertions in `tests/pwa.test.ts` (reads `src/style.css` as text; `css: true` is required and present)

- Tab bar is fixed to the bottom and respects the home indicator:
  ```ts
  const tabbar = css.slice(css.indexOf("#tabbar {"), css.indexOf("}", css.indexOf("#tabbar {")));
  expect(tabbar).toContain("position: fixed");
  expect(tabbar).toContain("padding-bottom: calc(4px + env(safe-area-inset-bottom, 0px))");
  ```
- 44px targets on the tabs:
  `const tab = css.slice(css.indexOf("\n.tab {"), …); expect(tab).toContain("min-height: 44px")`.
- Content clears the fixed bar: the `main {` rule's `padding-bottom` contains
  `env(safe-area-inset-bottom` **and** a `3.5rem` (or larger) allowance.
- Over-goal is not colour alone: the `.bar.over .bar-fill` rule contains
  `repeating-linear-gradient` as well as `var(--over)`.
- Unset goal is visually distinct without colour: `.bar[data-goal="unset"]` contains
  `border-style: dashed`.
- The pre-existing `input {` / `button {` / `.saved li {` / token assertions still pass
  **unmodified** — that is the regression guard for the iOS zoom trap and the 44px buttons.
- `expect(css).not.toContain("@keyframes")` and no `transition` on `.bar-fill` outside the
  reduced-motion guard — optional, but cheap insurance against animation creep.

### 7.4 Manual / ux-qa

AC1–AC13 above, run in Safari at 375×667 and in the installed Home Screen app. Playwright is not
installed and must not be added; the checks are expressible as console DOM assertions against the
id contract in §4, which is exactly why that contract is fixed here. Offline: build, `vite
preview`, load once online, go offline, reload — the shell, CSS and JS must all come from cache,
and `npm run check:sw` must report 18/18.

---

## 8. Risks, ranked

**R1 — data loss or double-counting on the goal change (highest impact).**
The failure mode is a coder who "adds a calorie goal field" to `Goals` and bumps
`STATE_VERSION`, creating a second source of truth and a new key that no longer blocks the v1→v2
migration. Mitigation: §5.3 forbids it in writing; `src/storage.ts` has **zero diff**;
`tests/storage.test.ts` runs unmodified; AC12 seeds a v2 payload with real goals and past days and
asserts they survive. The calorie goal is derived, full stop.

**R2 — kcal and grams disagreeing on screen.**
Two sub-risks. (a) Displaying the typed calorie value instead of the recomputed one — forbidden by
§3.3 step 7 and caught by AC2's `4P + 4C + 9F` identity check. (b) Fractional goal grams making
`goalCalories` a non-integer that rounds inconsistently — prevented by `normalizeGoals` in both
setters (D16) and by invariant §3.5 #1.
Also record honestly: with the ratio-preserving rule and a target clamped to `[0, 8000]`, the
clamp-at-0 branch of `splitCalories` **cannot be reached from the Goals page**, because
`k_i + (T - K)·s_i = T·s_i >= 0` for all non-negative shares and `T >= 0` — distributing the delta
by share and scaling to the target are the same arithmetic. The branch is kept because it makes
the function total for any share vector (including a corrupt or negative one), because a macro
already at 0 genuinely stays at 0 while the others absorb everything (E4 — the user-visible
spill-over shape), and because the owner named it. It is exercised directly in unit tests (E5, E6).
**Do not let the reviewer file this as dead code; do not let the coder delete it.**

**R3 — offline cache staleness.**
If `src/main.ts` or `src/style.css` change, the asset hashes change, the precache list changes,
and the cache name changes automatically (vite.config.ts:44-50) — no manual bump. The real risk is
the coder adding an asset that is neither bundled nor in `public/` (e.g. a file fetched at runtime
from a hard-coded path), which would be uncached and break offline. Mitigation: this plan adds no
asset; tab glyphs are inline SVG. Verify with AC13 that `PRECACHE` has exactly five entries and
`CACHE` differs from `macros-v1-a2a8591d`. Second risk: touching `src/sw.js` and dropping
`{ ignoreVary: true }` (src/sw.js:56) or switching to `caches.match` — both are pinned by
`tests/pwa.test.ts`, and `npm run check:sw` fails loudly (it reported 17/19 on the broken version
in the recorded history).

**R4 — focus management on route change.**
Three traps: (a) focusing on initial load (D5 forbids it); (b) a heading without `tabindex="-1"`
silently not receiving focus — four headings must have it, and §7.2 asserts the attribute for all
four; (c) focus left inside a now-`hidden` section, which in some browsers leaves focus nowhere.
Setting `hidden` on the old page and then `.focus()` on the new heading in that order avoids (c).
Also keep the existing `focusAfterDelete` path on the Foods page: it is already correct and
`saved-heading` is still its fallback. Add a visible `:focus-visible` outline on `.page-title`,
otherwise the focus move is invisible to a sighted keyboard user.

**R5 — 375×667 overflow.**
The budget in §5.5 leaves 79–103 px of slack per page, but `#goals-hint` is four lines of copy and
`#adjust-error` / `#goals-error` reserve a line each (`.error { min-height: 1.2em }` with an
`:empty` override already in the CSS). The things most likely to blow the budget: a second line in
`.bar-head` at 375px, the alcohol line wrapping to three lines, and the `.goal-row` label wrapping
above the controls. Mitigation: measure in a real 375×667 viewport (AC10), and if Today overflows,
fold `.bar-goal` into `.bar-value` while keeping `#protein-goal` in the DOM. Also check 320px
width: nothing may be clipped (WCAG 1.4.10), which the existing `.saved li { flex-wrap: wrap }`
already handles for the Foods rows.

**R6 — iOS input zoom.**
Currently **fixed**: `src/style.css:155-168` sets an explicit `font-size: 1rem` on `input` and no
longer uses `font: inherit`, and `tests/pwa.test.ts` pins exactly that. The regression risk is new
CSS: `.goal-row input`, `.adjust-row input` or a `.goal-label`-scoped rule setting a smaller size,
or wrapping a field in a `<label>` (`0.85rem`) and reverting to `font: inherit`. Rule for the
coder: **never set `font-size` below `1rem` on any `input`.** `inputmode="numeric"` on
`#goal-kcal` does not change this.

**R7 — a second `aria-live` region fighting the first.**
Today there are two (`<header class="today">` and `<section class="numbers">`). The new Today page
must have exactly **one**: `aria-live="polite"` on `.bars`. Four bars each announcing on every tap
would be unusable. Do not add `aria-live` to the Goals page — the fields' own values are read back
by the AT when focused, and the `role="alert"` on `#goals-error` already announces rejections.

**R8 — `noUncheckedIndexedAccess` friction.**
`state.days[date]`, `shares[key]`, `bar.dataset["goal"]` and `querySelectorAll(...)[i]` are all
`T | undefined` under this flag. The existing code already handles it (`dayFor` spreads over
`emptyDay()`); new code must too. Build `MacroShares` as a concrete object literal rather than
indexing into a partial, and iterate `MACRO_KEYS` with explicit per-key reads.

**R9 — test churn hiding a regression.**
`REQUIRED_IDS` is additive, and no existing assertion in the four test files may be deleted,
skipped or softened. If `tests/pwa.test.ts`'s `inputmode="decimal"` count has to change, change
only the number and say why in the commit message. The test count after this work must be
**≥ 162** with zero failures.

**R10 — scope creep against the ACTIVE principle.**
Adding a fifth page, a history view, a chart library, or a calorie-entry field all violate the
owner's bullet. §9 is the list.

---

## 9. Simplicity budget — deliberately NOT built

- **No history UI.** No past-day view, no date picker, no weekly or trend view, no streaks. Past
  days stay in `state.days` and are never rendered. `tests/markup.test.ts` enforces the absence of
  `history` / `chart` / `calendar` in `src/main.ts`.
- **No direct calorie entry anywhere.** Not for today's total, not per food. Calories are
  `4/4/9/7` from grams, always.
- **No alcohol goal, no alcohol bar**, no macro-percentage targets, no TDEE, no weight or body
  metrics, no water tracking.
- **No router library, no framework, no chart or SVG library, no icon font, no CSS framework, no
  state library, no new runtime or dev dependency.** The router is `location.hash` plus one
  `hashchange` listener; the bars are two divs and a `style.width`.
- **No `role="tablist"`** and no roving-tabindex keyboard model (D1).
- **No animation**, no transitions on the bars, no page-transition effect, no toast system, no
  skeleton states.
- **No fifth page**, no settings screen, no onboarding, no modal, no drawer, no swipe gestures
  between tabs (swipe would fight the browser's back gesture).
- **No goal presets**, no "cut / bulk / maintain" buttons, no macro-ratio picker beyond the
  30/40/30 fallback, no per-day goal overrides, no goal history.
- **No editing a saved food** — delete and recreate, as today. No reordering, categories, search,
  favourites, serving sizes or per-100g scaling.
- **No export/import, no sync, no accounts, no server, no analytics, no i18n, no theme toggle**
  (the OS colour scheme already drives the palette).
- **No day-pruning or storage-quota management.** A day costs ~60 bytes; decades fit in 5 MB.
- **No `localStorage` writes outside `saveState`**, and no new storage key — including for the
  route.
