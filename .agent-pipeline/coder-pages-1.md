# Coder handoff — round 1, pages + tabs + linked goals

Branch `agent/pages-tabs`. Input: `.agent-pipeline/research-pages.md` (followed; deviations listed
in §5). Never switched branches, never pushed, no PR.

## 1. Gate

```
$ npm test
 ✓ tests/storage.test.ts (20 tests)
 ✓ tests/pwa.test.ts     (42 tests)
 ✓ tests/macros.test.ts  (133 tests)
 ✓ tests/markup.test.ts  (101 tests)
 Test Files  4 passed (4)
      Tests  296 passed (296)

$ npm run build
tsc --noEmit -> clean
dist/sw.js 3.91 kB · dist/index.html 12.60 kB
dist/assets/index-wVERQEGG.css 5.14 kB · dist/assets/index-CEaUvFFm.js 10.45 kB
✓ built in 85ms

$ npm run check:sw
19/19 checks passed for base /
```

Test counts before → after: **162 → 296** (storage 20 → 20, markup 46 → 101, pwa 33 → 42,
macros 63 → 133). **No existing test was edited, skipped, weakened or deleted** — not one. All 162
pre-existing cases pass against the new markup unmodified, including the
`count(html, 'inputmode="decimal"') === 11` count (research §4.6 item 1 predicted this: the new
`#goal-kcal` is `inputmode="numeric"`, so the decimal count is unchanged) and
`'id="saved-heading" tabindex="-1"'` (the attribute order was preserved on the new `<h1>`).

`npm run check:sw` reports **19/19**, not the 18/18 the brief expected. `scripts/check-sw.mjs`
contains 19 `check(...)` calls on this branch; nothing failed. Recorded in AGENTS.md.

Service worker after the build: `CACHE = "macros-v1-290d9244"` (baseline was `macros-v1-a2a8591d`,
so the cache version moved on its own as designed) with exactly five precache entries: `/`, the
hashed `.js`, the hashed `.css`, `/apple-touch-icon-180.png`, `/manifest.webmanifest`. No new
asset was added — the tab glyphs are inline SVG — so no `sw.js` or `vite.config.ts` edit was
needed.

## 2. What changed, per file

**`src/storage.ts` — zero diff.** Deliberate. The calorie goal is derived, so `Goals` keeps exactly
`{protein, carbs, fat}`, there is no new stored field, `STATE_VERSION` stays `2` and `STATE_KEY`
stays `macro-tracker:state:v2`. That matters: the presence of the v2 key is the only thing
preventing the v1→v2 migration running twice, so a key change would risk double-counting. The
v1 read-only backup and the `macro-tracker:state:v2:corrupt` quarantine are untouched, and
`tests/storage.test.ts` (20 tests) passes unmodified as the proof.

**`src/sw.js`, `vite.config.ts`, `public/*`, `src/vite-env.d.ts`, `tests/storage.test.ts`,
`tests/raw.d.ts`, `vitest.config.ts`, `package.json` — zero diff.** No new dependency of any kind.

**`src/macros.ts`** (+192 / −8). Additive apart from two optional-parameter edits.
- New constants: `MAX_GOAL_CALORIES = 8000`, `GOAL_GRAM_STEP = 5`, `GOAL_CALORIE_STEP = 50`,
  `DEFAULT_GOAL_SHARES = {protein: 0.3, carbs: 0.4, fat: 0.3}` (frozen), type `MacroShares`.
- New pure functions: `goalCalories`, `normalizeGoals`, `goalShares`, `splitCalories`,
  `setMacroGoal`, `setCalorieGoal`, `stepMacroGoal`, `stepCalorieGoal`, `parseCalories`,
  `calorieProgress`, `barLabel`. Private helper `safeShare`.
- `goalText(p, unit = "g")` and `remainderText(p, unit = "g")` gained a trailing optional
  parameter. Every existing call site and every existing assertion still passes because the
  default is `"g"`; there is an explicit regression test for that.
- Header comment updated from "One screen" to the ACTIVE principle's wording.
- Nothing existing was changed: `adjust`, `calories`, `progressFor`, `parseGrams`, `stepCommand`,
  `coerceState`, `migrateV1`, `sanitizeGrams` and every existing constant are byte-identical, so
  the 0-floor still lives in exactly one place (`adjust`).

**`index.html`** (+232 / −… body replaced). `<head>` is **byte-identical** — the viewport, both
`theme-color` metas, the three `apple-*` metas, the manifest and apple-touch-icon links, and
`<link rel="stylesheet" href="/src/style.css" />` are all unchanged, and `tests/pwa.test.ts` pins
them. `<body>` is now four `<section class="page">` blocks inside the one `<main>`, plus
`<nav id="tabbar" aria-label="Sections">` with four `<a href="#…">` links, then the unchanged
`<script type="module" src="/src/main.ts">`. Still one HTML file.
- **Today**: four `.bar-row`s in document order Calories, Protein, Carbs, Fat, each with
  `<div class="bar" id="…-bar" data-goal="unset" role="img" aria-label="…"><span class="bar-fill">`,
  a `#…-goal` line and a `#…-note`; then one `.alcohol-line` with `#alcohol-value`. `.bars` is the
  single `aria-live="polite"` region — the two competing live regions on the old page are gone.
- **Add**: four `.adjust-row`s (`#…-amount` + `#…-sub` + `#…-add`, aria-labels byte-identical),
  `#drink-add`, `#adjust-error`. Labels are now visible, and each carries a `.adjust-now`
  read-back of the current total so a tap is not blind.
- **Foods**: `#saved-heading` is now the page `<h1>` reading "Foods" (id and `tabindex="-1"` kept,
  so `focusAfterDelete` and its test still work), `#saved-list`, `#saved-empty`, and the create
  form inside a collapsed `<details id="saved-new">`.
- **Goals**: `#goals-form` with four `.goal-row`s — `#goal-kcal` (`inputmode="numeric"`) plus
  `#goal-protein` / `#goal-carbs` / `#goal-fat` — each with a `-sub` / `-add` pair, then
  `#goals-error` and `#goals-hint`. **No submit button anywhere on the page.**
- `#protein-bar` / `#carbs-bar` / `#fat-bar` keep their ids but change element type from
  `<progress>` to the bar div (research D8). No id was deleted.

**`src/main.ts`** (+220 / −…). Still a thin DOM layer, no `innerHTML`, no `history.*`, nothing
named `chart` or `calendar` (verified by grep and by the pre-existing test).
- Router: `ROUTES`, `routeFrom(hash)`, `showRoute(route, moveFocus)`, `HEADING_OF`, one
  `hashchange` listener, and `showRoute(routeFrom(location.hash), false)` at startup. Pages are
  shown and hidden with the `hidden` attribute only.
- `renderBar(key, p, unit)` paints one bar; `renderTotals()` calls it once for `kcal`
  (`calorieProgress`, unit `"kcal"`) and once per macro, and also writes the `.adjust-now` nodes.
- `renderGoals()` replaces `fillGoalsForm()`: it fills all four fields, renders `0` as `"0"`
  rather than blank, and skips `document.activeElement` so a repaint cannot clobber a half-typed
  number.
- `commitGoals(next)` is the single goals writer: assign, `saveState`, `renderGoals()`,
  `renderTotals()`. It is **not** called from `commit()`, so the existing "repaints only the
  numbers on a write" test still holds and saved-row focus survives.
- `commit()`, `savedRow`, `focusAfterDelete`, `applyStep`, the eight amount buttons, `drink-add`,
  the saved-food form, `checkDayRollover` + its 30 s interval + `visibilitychange`, and the whole
  service-worker registration block are unchanged.

**`src/style.css`** (+220 / −…). Untouched: the `:root` and light-scheme token blocks, the `input {`
rule (explicit `font-size: 1rem`, `min-height: 2.75rem`, no `font: inherit`), the `button {` rule,
`.saved li`, `.error`, `.visually-hidden`. **No rule anywhere sets a `font-size` below `1rem` on an
input.** Added `.page[hidden]`, `.page-title` (+ `:focus-visible`), `#tabbar`, `.tab`, `.tab-icon`,
`.bars`, `.bar-row`, `.bar-head`, `.bar-name`, `.bar-value`, `.bar`, `.bar[data-goal="unset"]`,
`.bar-fill`, `.bar.over .bar-fill`, `.bar-goal`, `.bar-row .note`, `.alcohol-line`, `.adjust-row`,
`.adjust-label`, `.adjust-now`, `.goal-row`, `.goal-label`, `.goal-unit`, `#saved-new`. Removed the
now-dead `.today`, `.kcal`, `.numbers`, `.num`, `.num .big`, `.goal`, `progress`, `progress.over`
and `h2` rules, and removed `section { margin-top: 1.5rem }` — it would otherwise have indented
every page by 24 px. `main`'s `padding-bottom` is now
`calc(3.5rem + env(safe-area-inset-bottom, 0px) + 1rem)` so content clears the fixed bar.

**`README.md`**: first two paragraphs rewritten for the four pages, the linked goals (including the
few-kcal rounding drift) and the bar graph. The `VITE_BASE` section, the four npm commands and the
whole "Use it on your iPhone" section are unchanged.

**`AGENTS.md`**: six new dated bullets appended to `## Learned` (`git diff --numstat` = `30 0`, i.e.
additions only). No copy of the product principle was added or edited.

**Tests**: `tests/macros.test.ts` +358 lines of new cases, `tests/markup.test.ts` +146,
`tests/pwa.test.ts` +60. `tests/storage.test.ts` untouched.

## 3. The goal math as implemented

Stored state holds only `goals: {protein, carbs, fat}` in **whole grams**. The calorie goal is
always derived.

`goalCalories(g)` = `Math.round(4·sanitizeGrams(p) + 4·sanitizeGrams(c) + 9·sanitizeGrams(f))`.
Whole grams in means an integer out, which is why the four displayed numbers always agree.

`normalizeGoals(g)` — per macro: non-finite → 0, then `Math.round(clamp(n, 0, 2000))`. Both setters
run it, so a legacy one-decimal goal is normalised on the first Goals-page edit.

`goalShares(g)` — each macro's share of current goal kcal (`4p`, `4c`, `9f` over their sum).
When the sum is ≤ 0 it returns `DEFAULT_GOAL_SHARES` (0.3 / 0.4 / 0.3), which is the all-zero rule.

`splitCalories(shares, target)`:
1. `total = Math.round(clamp(Number.isFinite(target) ? target : 0, 0, 8000))`.
2. `total === 0` → `{0, 0, 0}`. A calorie goal of 0 means no goals at all.
3. Per macro, `w = Number.isFinite(s) && s > 0 ? s : 0`. **This is the 0-floor**: a negative or NaN
   weight contributes nothing.
4. `sum = Σw`. If `sum === 0` (every macro clamped away) use `DEFAULT_GOAL_SHARES` with `sum = 1`.
   Otherwise each macro gets `w/sum`. Normalising over the survivors **is** the proportional
   spill-over: what a clamped macro cannot take is divided among the others in proportion to their
   own shares, nothing is lost, and one pass suffices because after step 3 every weight and the
   target are ≥ 0.
5. Grams = `Math.round(total · (w/sum) / kcalPerGram)` with 4 / 4 / 9.
6. Clamp each to `[0, 2000]` (unreachable at the 8000 cap; kept so the function stays total).
7. The caller shows `goalCalories(result)`, never `target`.

`setMacroGoal(g, key, grams)` = `normalizeGoals({...g, [key]: grams})`.
`setCalorieGoal(g, t)` = `splitCalories(goalShares(g), t)`.
`stepMacroGoal(g, key, sign)` = `setMacroGoal(g, key, round(sanitizeGrams(g[key])) + sign·5)` — no
snapping to a multiple of 5.
`stepCalorieGoal(g, sign)` = `setCalorieGoal(g, goalCalories(g) + sign·50)`.

All nine worked examples E1–E9 reproduce exactly and are unit-asserted:
E1 `{0,0,0}` +2000 kcal → `{150, 200, 67}` = 2003 kcal ·
E2 `{150,200,67}` → 2500 → `{187, 250, 84}` = 2504 ·
E3 `{187,250,84}` → 1200 → `{90, 120, 40}` = 1200 exactly ·
E4 `{0,200,60}` → 2000 → `{0, 299, 90}` = 2006 (protein-floor spill-over) ·
E5 `splitCalories({-0.5, 0.3, 0.2}, 1000)` → `{0, 150, 44}` = 996 ·
E6 all-zero / all-negative / all-NaN shares at 1800 → `{135, 180, 60}` = 1800 ·
E7 `stepCalorieGoal({150,200,67}, +1)` → `{154, 205, 69}` = 2057 (asked +50, got +54) ·
E8 `stepMacroGoal({3,200,60}, "protein", -1)` → `{0, 200, 60}` = 1340 ·
E9 `setCalorieGoal(g, 0)` → `{0,0,0}`; `setMacroGoal({150,200,67}, "carbs", 0)` → 1203.

Invariants asserted: every field ≥ 0 and an integer for every target in
`{0, 1, 7, 50, 999, 2000, 2003, 8000}` across four starting states; drift
`|goalCalories(result) − target| ≤ 11` (measured peak **7**).

**UI copy for the drift** (owner requirement): `#goals-hint` reads "Changing calories keeps your
macro ratio and rounds to whole grams, so the total can land a few kcal from the number you typed."
A markup test asserts that sentence fragment is present.

Today's calories: unchanged `calories(day)` = `round(4p + 4c + 9f + 7·alcohol)`. No calorie input
exists anywhere — a markup test asserts `name="calories"` appears nowhere and that `#goal-kcal` (a
*goal* field that only ever writes macro grams) is the single calorie field in the document.

## 4. Routing

`<a href="#today|#add|#foods|#goals">` plus one `hashchange` listener. No `history.*` call
(banned by `tests/markup.test.ts`), no router library, no click handlers on the tabs: the browser
sets the hash, the listener repaints. `routeFrom` strips a leading `#` and `/`, lowercases, and
falls back to `today` for an empty or unknown hash **without rewriting the URL** — a rewrite would
either push a navigation entry or need the banned API. The manifest's `start_url` is `"./"`, so the
installed app opens with no hash and lands on Today. Focus moves to the active page's
`<h1 tabindex="-1">` on a route change only, not on first paint.

## 5. Deviations from the plan

1. **`.bar-goal` and `.note` share one row.** The plan's §5.5 budget assumed 82 px per bar row;
   the implementation's card padding and 1.5 rem value number put a stacked two-line row at
   ≈ 110 px, which takes Today to ≈ 557 px against a 499 px Safari-tab budget. `.bar-row` is now a
   two-column grid with the goal text left and the note right-aligned, which the plan itself names
   as the fallback ("fold `.bar-goal` into `.bar-value`… keep `#protein-goal` in the DOM"). Both
   ids stay in the DOM with the same text content; only their placement changed. Today now costs
   ≈ 462 px.
2. **`#goals-hint` copy shortened** from the plan's four-sentence version to three. The long
   version is ≈ 6 lines at 375 px (≈ 118 px) and pushed the Goals page to ≈ 507 px. The required
   "a few kcal from the number you typed" wording is kept verbatim.
3. **`.adjust-now` says "0 g today"**, not bare grams, because on the Add page there is no nearby
   context to make a bare number readable.
4. **The `change` handlers echo the stored value back into the field** they just read. `renderGoals`
   skips the focused field, and `change` fires on Enter without blurring, so without the echo a
   field committed with Enter would keep showing e.g. `150.6` while state held `151`.
5. **`.bars` carries the live region, `#today` does not exist as an id.** The plan's skeleton put
   `aria-live` on `.bars`; I followed that. There is now exactly one live region on the page.
6. **The HTML comment above the tab bar does not contain the string `role="tablist"`.** Writing it
   there failed the new `not.toContain('role="tablist"')` assertion, because a raw-text markup test
   sees comments. Recorded in AGENTS.md.
7. **Removed `section { margin-top: 1.5rem }` and the `h2 {}` rule** from `src/style.css`. The
   first silently indented every page now that pages *are* sections; the second is dead (no `<h2>`
   remains). Not called out in the plan, but it is a direct consequence of the structure change.
8. **`npm run check:sw` is 19/19, not 18/18.** The script has 19 checks on this branch. No failures.

Nothing in the plan was skipped. No existing assertion had to be updated — the one item the plan
flagged as possibly needing a number change (`inputmode="decimal"` count) stayed at 11 as
predicted.

## 6. Acceptance criteria (research-pages.md §6)

| AC | Status |
| --- | --- |
| AC1 calories always derived | **Satisfied.** No `name="calories"` in the document; `#goal-kcal` is the only kcal field and goes through `setCalorieGoal`, which writes macro grams only. `calories(day)` unchanged. Markup-tested. |
| AC2 four goal values consistent | **Satisfied by construction and unit test.** The calorie goal is never stored; `goalCalories` is the only source. E1 + the `setMacroGoal` → 2151 case assert it. |
| AC3 ratio preserved | **Satisfied.** E2, E3 unit-tested, ratio drift < 0.002 of the old share. |
| AC4 protein-floor spill-over, 30/40/30 default | **Satisfied.** E4, E5, E6 unit-tested. |
| AC5 step buttons, live update, no Save button | **Satisfied in code and markup-tested** (`#page-goals` contains no `type="submit"`; eight step buttons present; E7, E8 unit-tested). Live repaint and reload persistence need a browser — see below. |
| AC6 bar graph accessible and capped | **Satisfied in code.** Four `.bar` elements, ids in order `kcal`, `protein`, `carbs`, `fat`, `role="img"` with a `barLabel` name, `percent` capped at 0–100 by the untouched `progressFor`, `data-goal="unset"` + dashed track when unset. Exact rendered strings are unit-tested through `goalText` / `remainderText` / `barLabel`. |
| AC7 alcohol is a number only | **Satisfied.** `#alcohol-bar` / `-goal` / `-note` asserted absent; `#page-goals` asserted free of the word `alcohol`; `#drink-add` adds `STANDARD_DRINK_GRAMS`. |
| AC8 four pages, hash routing, back gesture | **Satisfied in code and source-tested.** Needs a browser for the back-gesture and focus observation. |
| AC9 tab bar fixed, safe-area aware, 44 px | **Satisfied.** CSS-tested: `position: fixed`, `inset: auto 0 0 0`, `padding-bottom: calc(4px + env(safe-area-inset-bottom, 0px))`, `.tab { min-height: 44px }`. |
| AC10 each page fits 375×667 | **Calculated, not rendered — flag for ux-qa.** No headless browser is installed on this machine (`chromium`/`firefox`/Playwright all absent) and Playwright must not be added. By CSS box-model arithmetic at 375 px: Today ≈ 462 px, Add ≈ 416 px, Goals ≈ 487 px against a 499 px Safari-tab budget; Foods chrome ≈ 150 px, so ~5 rows before it scrolls. Goals has the least slack (≈ 12 px) and is the one to measure first. |
| AC11 0-floor everywhere | **Satisfied.** `adjust()` is byte-identical and is still the only subtraction path; the `Enter grams first.` / `Enter grams between 0 and 2000 for …` copy is unchanged; goal grams are floored in `normalizeGoals` and `splitCalories`. |
| AC12 storage, migration, quarantine untouched | **Satisfied.** `src/storage.ts` has zero diff and its 20 tests pass unmodified. |
| AC13 PWA still works | **Satisfied.** `src/sw.js` zero diff (still `ignoreVary: true`, no `caches.match`), `CACHE` moved to `macros-v1-290d9244`, five precache entries, `<head>` byte-identical, `npm run check:sw` 19/19. |
| AC14 gate | **Satisfied.** 296 tests, 0 failures, 0 deleted or skipped; build clean. |

## 7. Knowingly left undone

- **Browser verification.** Everything that needs a live DOM — AC5's live repaint, AC6's rendered
  fill widths and `aria-label` values, AC8's back gesture and focus move, AC10's scroll heights, and
  the 320 px no-clipping check — is asserted at the source/unit level only, because vitest runs in
  node with no jsdom and no browser is installed here. ux-qa should run AC5, AC6, AC8 and AC10 in
  Safari at 375×667 and in the installed Home Screen app.
- **The clamp-at-0 branch of `splitCalories` is unreachable from the Goals page** (research R2
  proves `k_i + (T − K)·s_i = T·s_i ≥ 0` for non-negative shares). It is kept because it makes the
  function total for a corrupt share vector, because a macro already at 0 genuinely stays at 0 while
  the others absorb everything (E4, which *is* user-visible), and because the owner named it. It is
  exercised directly by the E5 and E6 unit tests. **It is not dead code; do not delete it.**
- **No editing a saved food**, no history UI, no fifth page, no presets, no export — all on the
  plan's §9 "deliberately not built" list.
