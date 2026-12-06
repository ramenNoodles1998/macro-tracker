# Research — round 1: extremely simple personal macro counter

Branch: `agent/simple-macro-counter` (confirmed via `git branch --show-current`). Never switch to
main, never push, never open a PR.

Baseline recorded 2026-12-06:

```
npm test   -> 1 file, 8 tests passed (vitest 5.1.2)
npm run build -> tsc --noEmit clean, vite 8.4.1 built in 46ms
```

Both green before any change, so any later failure belongs to this work.

Pinned versions (from `package-lock.json`): typescript 7.0.2, vite 8.4.1, vitest 5.1.2, node >=22.
No framework, no CSS library, no Playwright, no jsdom installed.

## 1. Task restated

Replace the current per-entry food log with a single-screen counter that tracks today's protein,
carbs, fat and alcohol in grams, shows kcal, supports manual +/- adjustment that never goes below
zero, one-tap add from a persistent list of saved items, a "1 standard drink = 14 g" button, daily
goals for the three macros with consumed/goal and remaining/over, automatic reset each local day
with prior days kept in storage but no history UI, and a non-destructive migration of the existing
v1 localStorage data. Record the "extremely simple" product principle in AGENTS.md.

Energy factors (Atwater general factors): protein 4, carbs 4, fat 9, alcohol 7 kcal/g — NIH
Dietary Reference Intakes for Energy, https://www.ncbi.nlm.nih.gov/books/NBK591029/ ("4 kcal/g for
carbohydrate and protein, 9 kcal/g for fat, and 7 kcal/g for alcohol").
One US standard drink = about 14 g of pure alcohol — NIAAA,
https://www.niaaa.nih.gov/alcohols-effects-health/overview-alcohol-consumption/what-standard-drink.

## 2. Current state (read, not inferred)

`index.html` (whole file, 24 lines): `<main>` with `<h1>Today</h1>`, `<p id="totals"
aria-live="polite">`, a `<form id="add-form" novalidate>` holding text inputs named
`name/protein/carbs/fat` plus a submit button and `<p id="form-error" role="alert">`, and
`<ul id="entries">`. No stylesheet link, no `<style>` block, no CSS file anywhere in the repo.
Script tag: `<script type="module" src="/src/main.ts">`.

`src/macros.ts` (41 lines):
- `interface Entry { id, name, protein, carbs, fat, date }`; grams are numbers, `date` is
  `yyyy-mm-dd` (src/macros.ts:1-9).
- `interface Totals { protein, carbs, fat, calories }` (src/macros.ts:11-16).
- `calories(e: Pick<Entry,"protein"|"carbs"|"fat">)` = `protein*4 + carbs*4 + fat*9`
  (src/macros.ts:19-21). No alcohol term, no rounding.
- `totalsFor(entries, date)` filters by exact string equality on `date`, sums the three macros,
  then sets `calories` from the summed object (src/macros.ts:23-34). This is how totals are
  computed today: recomputed from the full entry array on every render, nothing is cached.
- `parseGrams(raw)` returns `null` for blank, non-finite, negative, or `> 2000` input, otherwise
  rounds to one decimal (`Math.round(n*10)/10`) (src/macros.ts:37-41).

`src/storage.ts` (20 lines):
- `const KEY = "macro-tracker:entries:v1"`.
- `loadEntries(store: Storage = localStorage): Entry[]` — `JSON.parse`, returns `[]` when the key
  is missing, when the parse throws, or when the result is not an array. **It casts with
  `parsed as Entry[]` and validates no field**, so junk inside a valid array reaches the UI.
- `saveEntries(entries, store = localStorage)` — `JSON.stringify` of the whole array.
- The injectable `store` parameter is the existing pattern for testability; keep it.

`src/main.ts` (53 lines):
- `today()` = `new Date().toLocaleDateString("en-CA")`, computed per call (src/main.ts:4).
- Module-level mutable `entries`, loaded once at import (src/main.ts:5).
- Four `document.querySelector(...)!` lookups by id (src/main.ts:7-10).
- `render()` writes one line into `#totals` as a template string
  (`"<kcal> kcal · P <n>g · C <n>g · F <n>g"`) and rebuilds `#entries` with `replaceChildren`,
  one `<li>` per today's entry, each with a `Remove` button carrying
  `aria-label="Remove <name>"`; the click handler filters the array, saves, re-renders
  (src/main.ts:12-39). All text via `textContent`; no `innerHTML` anywhere.
- Submit handler reads `FormData`, requires a non-empty trimmed name and three non-null
  `parseGrams` results, otherwise writes one error sentence into `#form-error`; on success builds
  an `Entry` with `crypto.randomUUID()` and `date: today()` (src/main.ts:41-52).

`tests/macros.test.ts` (18 lines): factory `e(partial)` with defaults
`{id:"1",name:"x",protein:0,carbs:0,fat:0,date:"2026-12-06"}`; one `calories` case (4/4/9 → 170),
one `totalsFor` case (ignores other dates), and a 6-case `it.each` table for `parseGrams`.
**These 8 tests must keep passing — do not edit their expectations.**

`vitest.config.ts`: `{ test: { globals: true, include: ["tests/**/*.test.ts"] } }`. No
`environment` set, so tests run in **node**, and `jsdom`/`happy-dom` are not installed: unit tests
must stay DOM-free. Inject a fake `Storage` instead.

`tsconfig.json`: strict, `noUncheckedIndexedAccess: true`, `types: ["vitest/globals"]`,
`include: ["src","tests"]`, `noEmit`. `npm run build` = `tsc --noEmit && vite build`.

### v1 localStorage shape (the only thing on disk today)

Key `macro-tracker:entries:v1`, value = JSON array, flat, no wrapper object, no version field:

```json
[{"id":"…","name":"Oats","protein":5,"carbs":27,"fat":3,"date":"2026-12-05"}]
```

Dates are local-day strings, so grouping by `date` is already the correct day bucket. Nothing else
in `localStorage` belongs to this app.

## 3. Migration plan (v1 flat array -> v2 state object)

### Keys

| Key | Role |
| --- | --- |
| `macro-tracker:entries:v1` | **read-only backup. Never written, never removed.** |
| `macro-tracker:state:v2` | the live state, one JSON object |
| `macro-tracker:state:v2:corrupt` | last unparseable v2 payload, kept verbatim for recovery |

Decision: one key holding one object rather than three keys (state/saved/goals). One read and one
write per change, no chance of the three keys disagreeing, and it is less code. Cost: every save
rewrites the whole object — irrelevant at this size (one day ≈ 60 bytes).

### Exact interfaces (src/macros.ts)

```ts
export type MacroKey = "protein" | "carbs" | "fat";
export type CounterKey = MacroKey | "alcohol";

/** grams, always >= 0, always rounded to 1 decimal */
export interface DayTotals {
  protein: number;
  carbs: number;
  fat: number;
  alcohol: number;
}

export interface SavedItem {
  id: string;
  name: string;
  protein: number;
  carbs: number;
  fat: number;
  /** grams of pure alcohol; 0 when not a drink */
  alcohol: number;
}

/** grams per day; 0 means "no goal set" */
export interface Goals {
  protein: number;
  carbs: number;
  fat: number;
}

export interface AppState {
  version: 2;
  /** local yyyy-mm-dd -> that day's totals. Past days are kept; there is no history UI. */
  days: Record<string, DayTotals>;
  saved: SavedItem[];
  goals: Goals;
}

/** v1 record as it exists on disk; every field must be treated as untrusted. */
export interface V1Entry {
  id: string;
  name: string;
  protein: number;
  carbs: number;
  fat: number;
  date: string;
}
```

Keep the existing `Entry` and `Totals` exports only if something still uses them; `Entry` is
superseded by `V1Entry` and `Totals` by `DayTotals`. Renaming is fine because
`tests/macros.test.ts` imports `Entry`, so either keep `export interface Entry` as the v1 shape and
use it as the migration input type (**preferred: zero test churn**), or update the import. Choose
the first: `V1Entry` can simply be `Entry` re-used, declared as "the v1 on-disk record".

### Algorithm

`migrateV1(raw: unknown): AppState` — pure, in `src/macros.ts`, fully unit tested:

1. If `raw` is not an array, return `emptyState()`.
2. For each element: skip it unless it is a non-null object whose `date` is a string matching
   `/^\d{4}-\d{2}-\d{2}$/`. Coerce `protein`, `carbs`, `fat` with a `safeGrams()` helper
   (`Number(x)`; non-finite or `< 0` -> `0`; round to 1 decimal). Ignore `id` and `name`.
3. Accumulate into `days[date]`, summing into an existing bucket when one exists, so two entries
   on the same date become one day total. `alcohol` is always `0` — v1 never recorded it.
4. Round each accumulated field to one decimal at the end (keeps `0.1+0.2` artefacts out).
5. `saved: []` and `goals: { protein: 0, carbs: 0, fat: 0 }`. v1 entry names are deliberately not
   turned into saved items: they were a per-day log, not a food library, and importing them would
   fill the one-tap list with dozens of one-off rows. The names stay recoverable in the untouched
   v1 key.

`loadState(store = localStorage): AppState` — in `src/storage.ts`, the only place that touches
`localStorage`:

1. Read `macro-tracker:state:v2`. If it parses and `parseState()` accepts it, return it. Migration
   never runs again once v2 exists, so totals cannot be double-counted.
2. If the v2 key exists but is unparseable or rejected, copy the raw string to
   `macro-tracker:state:v2:corrupt`, then fall through to step 3.
3. Read `macro-tracker:entries:v1`. If present, `migrateV1(JSON.parse(raw))`, write the result to
   the v2 key, **leave the v1 key exactly as it is**, and return it.
4. Otherwise return `emptyState()` (and do not write anything yet).

`parseState(raw: unknown): AppState | null` — pure, in `src/macros.ts`: requires `version === 2`,
a plain object `days` whose keys match the date regex (other keys dropped) and whose values are
objects with four finite non-negative numbers, an array `saved` whose entries have a non-empty
string `name`, a string `id` and four safe numbers (bad rows dropped), and a `goals` object with
three safe numbers (missing -> 0). Anything structurally wrong returns `null`. This replaces the
current blind `parsed as Entry[]` cast.

`saveState(state, store = localStorage)` — `JSON.stringify` under the v2 key inside `try/catch`
(a full or disabled store must not break the UI). Log only a static message, never state.

`saveEntries()` disappears: nothing writes v1 any more. Keep the v1 read inside `storage.ts` as a
private helper.

## 4. One-screen UI layout

One `<main>`, four stacked sections, no tabs, no routes, no modals, no collapse logic. Vertical
scrolling at 320px is acceptable; navigation is not.

```
main
 ├─ h1  "Macros today"
 ├─ section#today            (aria-live="polite")
 │    PROTEIN 112 g   CARBS 180 g   FAT 61 g        <- big numbers, 3 columns (1 column <420px)
 │      112 / 150 g · 38 g left      180 / 200 g · 20 g left      61 / 55 g · 6 g over
 │    Alcohol 14 g            (no goal line — alcohol is not a macro goal)
 │    1 717 kcal
 ├─ section#adjust           h2 "Adjust"
 │    row per counter: label + number input + [−] [+]
 │      Protein  [   ] [−] [+]
 │      Carbs    [   ] [−] [+]
 │      Fat      [   ] [−] [+]
 │      Alcohol  [   ] [−] [+]  [+1 drink (14 g)]
 │    p#error role="alert"
 ├─ section#saved            h2 "Saved items"
 │    ul#saved-list → li: "Chicken bowl  P40 C55 F12" [Add] [Delete]
 │    (empty state: "No saved items yet. Add one below.")
 │    form#save-form: Name, Protein, Carbs, Fat, Alcohol (optional), [Save item]
 └─ section#goals            h2 "Daily goals"
      form#goals-form: Protein, Carbs, Fat, [Save goals]  + p#goals-status
```

Element id contract — the coder must use exactly these so ux-qa's scripted checks match the markup:

| id / selector | content |
| --- | --- |
| `#today-protein`, `#today-carbs`, `#today-fat`, `#today-alcohol` | grams number only, e.g. `112` |
| `#today-kcal` | integer kcal, e.g. `1717 kcal` |
| `#goal-protein`, `#goal-carbs`, `#goal-fat` | `112 / 150 g · 38 g left`, or `· 6 g over`, or `no goal set` |
| `#adj-protein`, `#adj-carbs`, `#adj-fat`, `#adj-alcohol` | `<input type="number" min="0" step="0.1" inputmode="decimal">` |
| `button[data-action="add"][data-macro="protein"]` etc. | the 8 +/- buttons, `aria-label="Add protein"` / `"Subtract protein"` |
| `#add-drink` | visible text `+1 drink (14 g)` |
| `#saved-list` | `<ul>`, one `<li>` per saved item |
| `li button[data-add]` / `li button[data-del]` | `aria-label="Add <name>"` / `"Delete <name>"` |
| `#save-form` | inputs named `name`, `protein`, `carbs`, `fat`, `alcohol` |
| `#goals-form` | inputs named `protein`, `carbs`, `fat` |
| `#error`, `#save-error`, `#goals-status` | `role="alert"` on the two error nodes |

UI rules:
- A blank adjust input is a no-op plus the hint `Enter grams first.` in `#error`; rejected input
  (negative, `> 2000`, non-numeric) gets `Enter grams between 0 and 2000.`. Clear `#error` on the
  next successful action. Clear the adjust input after a successful +/-.
- Subtracting past zero lands on `0`, never a negative number and never an error.
- `+1 drink (14 g)` adds 14 g alcohol, nothing else.
- Saved item names: trimmed, required, max 40 characters, rendered with `textContent`.
- Goals: blank or `0` means "no goal set"; the goal line then reads `no goal set` instead of a
  division. `#goals-status` confirms `Goals saved.`
- After a delete, the `<ul>` is rebuilt, so move focus to the next remaining item's Delete button,
  or to the `Saved items` heading (`tabindex="-1"`) when the list is empty. Otherwise keyboard
  users are dumped at the top of the document.
- Re-render on `document.visibilitychange` when the document becomes visible, so a tab left open
  overnight shows the new day instead of yesterday's numbers.

### CSS — and a confirmed build quirk

`tsconfig.json` sets `types: ["vitest/globals"]`, which excludes `vite/client`, so
`import "./style.css"` from `src/main.ts` **fails the typecheck**. Verified with the repo's own
compiler:

```
$ ./node_modules/.bin/tsc --ignoreConfig --noEmit --strict --target ES2022 --module ESNext \
    --moduleResolution Bundler --lib ES2022,DOM --skipLibCheck probe.ts
probe.ts(1,8): error TS2882: Cannot find module or type declarations for side-effect import of './p.css'.
```

Do it one of these ways, in order of preference:
1. `<link rel="stylesheet" href="/src/style.css" />` in `index.html`. Vite bundles stylesheets
   referenced from the HTML entry; TypeScript is not involved. Confirm with `npm run build`.
2. Add `"vite/client"` to the `types` array in `tsconfig.json` and import the CSS from `main.ts`.
3. A `<style>` block in `index.html` (no user data in it, so no injection risk).

Minimal CSS only: a readable system font stack, `max-width: 32rem; margin: 0 auto; padding: 1rem`,
the three today numbers at roughly `2.5rem` with `font-variant-numeric: tabular-nums`, labels
small and uppercase, touch targets at least 44x44 px, a one-column fallback under 420px, and
near-black text on white (4.5:1 or better). No animation, no theming, no dark-mode toggle.

## 5. File-by-file plan

### `src/macros.ts` — all logic, all unit tested, no DOM, no `localStorage`, no `Date.now()`

| function | behaviour |
| --- | --- |
| `KCAL_PER_GRAM` | frozen `{ protein: 4, carbs: 4, fat: 9, alcohol: 7 }` |
| `STANDARD_DRINK_G = 14` | one named constant, used by the drink button |
| `safeGrams(n: unknown): number` | `Number()`, non-finite/negative -> 0, rounded to 1 decimal |
| `emptyTotals(): DayTotals` / `emptyState(): AppState` | fresh zeroed values |
| `calories(m: { protein: number; carbs: number; fat: number; alcohol?: number }): number` | `Math.round(4p + 4c + 9f + 7a)`; `alcohol` optional so the existing 4/4/9 test still passes |
| `adjust(t: DayTotals, key: CounterKey, delta: number): DayTotals` | returns a new object; the touched field becomes `max(0, round1(old + delta))`. This is the single clamp-at-zero rule |
| `addItem(t: DayTotals, item: SavedItem): DayTotals` | adds all four fields, clamped and rounded |
| `goalProgress(consumed: number, goal: number)` | `{ consumed, goal, remaining, over, status: "unset" \| "under" \| "met" \| "over" }`; `goal <= 0` -> `status: "unset"`, `remaining: 0`, `over: 0`; otherwise `remaining = max(0, goal - consumed)`, `over = max(0, consumed - goal)` |
| `formatGrams(n: number): string` | integer when whole, one decimal otherwise (`112`, `0.5`) |
| `localDateKey(d: Date = new Date()): string` | `d.toLocaleDateString("en-CA")` — the only date rule, same as src/main.ts:4 |
| `dayTotals(state, date): DayTotals` | `state.days[date] ?? emptyTotals()`; satisfies `noUncheckedIndexedAccess` |
| `withDay(state, date, totals): AppState` | immutable `{ ...state, days: { ...state.days, [date]: totals } }` — this plus `localDateKey` is the whole day-rollover mechanism: a new local day has no bucket, so it reads as zeros and past days stay untouched |
| `addSaved(state, item: SavedItem): AppState` / `removeSaved(state, id): AppState` | immutable list updates; `main.ts` supplies the id |
| `setGoals(state, goals: Goals): AppState` | clamps each goal with `safeGrams` |
| `normalizeName(raw: string): string \| null` | trim, reject empty, cap at 40 chars |
| `parseGrams(raw: string)` | unchanged, reused by every numeric input |
| `migrateV1(raw: unknown): AppState`, `parseState(raw: unknown): AppState \| null` | as specified in section 3 |

`crypto.randomUUID()` stays in `main.ts` so `macros.ts` is deterministic and easy to test.

### `src/storage.ts` — I/O only

Three key constants, `loadState(store = localStorage)`, `saveState(state, store = localStorage)`,
and a private `readV1(store)`. No business logic: it calls `parseState` and `migrateV1`. Keep the
injectable `Storage` parameter — that is what makes migration testable in the node environment.

### `src/main.ts` — thin wiring, stays under roughly 120 lines

`querySelector` lookups by the ids above; one `state` variable; `commit(next)` that assigns, calls
`saveState`, and re-renders; `render()` that writes `textContent` on the number and goal nodes and
rebuilds `#saved-list` with `createElement` + `replaceChildren` (the pattern already at
src/main.ts:20-38); handlers for the eight +/- buttons (read `data-macro`/`data-action`), the drink
button, the save-item form, the goals form, and per-row Add/Delete; `visibilitychange` -> render.
No `innerHTML`, no string-built markup, no template literals containing user text.

### `index.html`

The structure in section 4, semantic sections with `<h2>`, every input wrapped in or linked to a
`<label>`, `#today` as the single `aria-live="polite"` region, `role="alert"` on error paragraphs,
and the existing `<script type="module" src="/src/main.ts">` untouched.

### `tests/`

`tests/macros.test.ts` extended (existing 8 cases unchanged) and a new `tests/storage.test.ts`
using an in-memory fake. Note for the coder: TypeScript's `Storage` type needs
`getItem/setItem/removeItem/clear/key/length` plus an index signature, so a small class with a
`Map` and `[name: string]: unknown` — or a cast at the single construction site — is required under
`strict`.

### `README.md`

Replace the one description paragraph so it matches the new app (today's counter, saved items,
goals, alcohol, data in localStorage, v1 data migrated automatically). The commands do not change.

### `AGENTS.md`

Requirement 8 is **already done**: research appended a dated "extremely simple" bullet to the
`## Learned` section. Do not rewrite or duplicate it; append new dated bullets only.

## 6. Acceptance criteria

One per numbered requirement, each checkable from a loaded page.

- [ ] **AC1 — today's numbers.** With `protein 10, carbs 10, fat 10, alcohol 10` added for today,
  `#today-protein`/`#today-carbs`/`#today-fat` read `10` and `#today-alcohol` reads `10`, and
  `#today-kcal` reads `240 kcal` (40+40+90+70). The three macro numbers render at a computed
  `font-size` of at least 32px.
- [ ] **AC2 — manual adjust, floor at zero.** Typing `25` into `#adj-protein` and clicking
  `[data-action="add"][data-macro="protein"]` raises `#today-protein` by 25; clicking the matching
  `sub` button lowers it by 25. From any value, entering `9999`… is rejected with the
  `0 and 2000` message; entering a value larger than the current total and subtracting leaves the
  number at exactly `0` and never a negative or `NaN`. Same for carbs, fat and alcohol.
- [ ] **AC3 — saved items.** Saving `Test bowl / P 40 / C 55 / F 12 / alcohol blank` adds one `<li>`
  to `#saved-list`; clicking its Add button once raises protein by 40, carbs by 55, fat by 12 and
  leaves alcohol unchanged; clicking Delete removes that `<li>` and does not change today's totals;
  after `location.reload()` the remaining saved items are still listed.
- [ ] **AC4 — alcohol.** Clicking `#add-drink` once sets `#today-alcohol` to `14` and raises
  `#today-kcal` by `98`; no goal line is rendered for alcohol (`#goal-alcohol` does not exist) and
  alcohol appears nowhere in `#goals-form`.
- [ ] **AC5 — goals.** Saving goals `protein 150, carbs 200, fat 55` with today's totals at
  `112/180/61` makes `#goal-protein` read `112 / 150 g · 38 g left`, `#goal-carbs`
  `180 / 200 g · 20 g left`, and `#goal-fat` `61 / 55 g · 6 g over`. With a goal of `0` or blank
  the line reads `no goal set`. Goals survive `location.reload()`.
- [ ] **AC6 — day rollover, no history UI.** Seed `macro-tracker:state:v2` with a `days` entry for
  yesterday's local date and reload: all four of today's numbers read `0`, `#today-kcal` reads
  `0 kcal`, yesterday's bucket is still present in `localStorage`, and the page contains no
  date picker, no day list and no chart (grep the rendered DOM for yesterday's date string: absent).
- [ ] **AC7 — migration.** With only `macro-tracker:entries:v1` set to two entries on today's date
  (`P5/C27/F3` and `P20/C0/F10`) plus one on an older date, loading the page shows
  `#today-protein 25`, `#today-carbs 27`, `#today-fat 13`, `#today-alcohol 0`; afterwards
  `localStorage` contains a `macro-tracker:state:v2` object whose `days` has both dates, **and
  `macro-tracker:entries:v1` is still present and byte-identical**. Reloading again does not double
  any number.
- [ ] **AC8 — principle recorded.** `AGENTS.md` contains a dated bullet in `## Learned` stating the
  extremely-simple product principle, and the pre-existing sections above `## Learned` are
  unchanged (`git diff` on AGENTS.md shows additions only).
- [ ] **AC9 — gate.** `npm run build` and `npm test` both pass, including the 8 pre-existing tests.

## 7. Test plan

Unit (`tests/macros.test.ts`, node environment, no DOM):
- `calories`: 4/4/9 without alcohol (existing case must stay green), with alcohol 7, rounding of a
  fractional input.
- `adjust`: add, subtract, subtract below zero -> `0`, `0.1` rounding (`adjust(t,"fat",0.15)`), each
  of the four keys, input object not mutated.
- `addItem`: all four fields added; item with `alcohol: 0` leaves alcohol unchanged.
- `goalProgress`: under, exactly met, over, `goal: 0` -> `"unset"`.
- `formatGrams`, `normalizeName` (blank, whitespace, 41 chars), `parseGrams` (existing table).
- `localDateKey(new Date(2026, 11, 6))` -> `"2026-12-06"` (construct with local parts, never a
  `Z`-suffixed string, or the test becomes timezone dependent).
- `withDay`/`dayTotals`: writing today leaves other days untouched; unknown date reads as zeros.
- `addSaved`/`removeSaved`/`setGoals`: immutability and clamping.
- `migrateV1`: two entries same date summed; different dates separate buckets; `alcohol` 0;
  malformed records (missing date, `date: 42`, negative grams, `null` element, non-array input)
  skipped without throwing; empty array -> `emptyState()`.
- `parseState`: accepts a round-tripped valid state; rejects `null`, `[]`, wrong `version`, missing
  `days`; drops a bogus `days` key and a saved row without a name.

Integration (`tests/storage.test.ts`, fake `Storage`):
- v1 only -> migrated, v2 written, v1 unchanged (assert the exact original string).
- v2 present and v1 present -> v1 ignored, numbers not doubled.
- both absent -> `emptyState()`, nothing written.
- corrupt v2 (`"{"`) -> raw copied to `macro-tracker:state:v2:corrupt`, then v1 migration runs.
- `saveState` round-trips through `loadState`; a `setItem` that throws does not propagate.

Manual / ux-qa: the AC list above. Playwright is not installed; the checks are expressible as
browser-console DOM assertions against the id contract, which is why the contract is fixed here.
If ux-qa installs Playwright it must be a devDependency only and must not change `npm test`.

## 8. Risks

Data
- Double counting if migration ran twice. Mitigated by "v2 exists -> never migrate" and by an
  explicit reload test.
- Silent loss if the coder deletes the v1 key or writes v2 before a successful parse. The v1 key is
  read-only by contract and AC7 asserts it still exists.
- Corrupt v2 wiping the current day. Mitigated by the `:corrupt` backup key.
- Unbounded `days` growth: about 60 bytes per day, so decades fit in a 5MB quota. No pruning.

Security
- All rendering is `textContent`/`createElement`; saved item names are user data and must never
  reach `innerHTML` (AGENTS.md convention, already followed at src/main.ts:20-24).
- `localStorage` is untrusted input: `parseState` validates instead of casting, which fixes the
  current blind `parsed as Entry[]` at src/storage.ts:10. `JSON.parse` creates `__proto__` as an own
  property rather than touching the prototype, but validating date keys against
  `/^\d{4}-\d{2}-\d{2}$/` drops it anyway.
- No network calls, no accounts, no secrets anywhere in this app.

UX / accessibility
- Focus loss when the saved list is rebuilt after a delete (see section 4) — likely P1 otherwise.
- Totals must be announced: `#today` is the single polite live region. Avoid a second live region
  competing with it.
- Large numbers need 4.5:1 contrast and must not overflow at 320px.
- `type="number"` still needs `parseGrams`; browsers allow `e`, `+`, and pasted junk.

## 9. Open questions and the default chosen

1. One state key or three? **One** (`macro-tracker:state:v2`) — atomic write, less code.
2. Import v1 names as saved items? **No.** v1 was a per-day log; names stay recoverable in the
   untouched v1 key.
3. Keep the per-entry log and its `Remove` buttons? **No.** Requirement 2 replaced it with +/-
   adjustment; keeping both would double the screen.
4. Blank adjust input on +/-? **No-op with a hint**, no implicit default step.
5. `0` vs `null` for an unset goal? **`0`**, with `status: "unset"` so no `/ 0` text appears.
6. Does subtracting below zero warn? **No**, it clamps silently. Zero is the expected result.
7. Alcohol in goals? **Never** — requirement 4 says kcal only.
8. Rollover timer or on-visibility re-render? **On `visibilitychange`**; a `setInterval` clock is
   extra machinery for a personal tool.
9. CSS delivery? **`<link>` from `index.html`** to avoid the confirmed TS2882 typecheck failure.
10. Precision? **One decimal everywhere** (reuses the existing `parseGrams` rounding), kcal rounded
    to an integer.

## 10. Simplicity budget — deliberately NOT built

- No history UI: no past-day view, no date picker, no weekly summary. Past days live in storage
  only (requirement 6).
- No charts, graphs, rings or progress bars; goal progress is text.
- No router, no hash routes, no tabs, no modals, no framework, no state library.
- No per-entry log: today is four numbers, not a list of events. No undo stack (subtract is the
  undo).
- No editing a saved item: delete and recreate. No reordering, no categories, no search, no
  favourites, no serving sizes or per-100g scaling.
- No alcohol goal, no calorie goal, no macro-percentage targets, no TDEE or weight tracking.
- No accounts, no sync, no export/import, no service worker, no offline manifest, no dark mode, no
  settings screen, no i18n, no toast system.
- No new runtime dependencies. Vitest and the existing devDependencies are the whole toolchain.
- No day-pruning or storage-quota management.

---

## 11. Addendum — implementation landed while this was being written (13:28 PST, 2026-12-06)

Sections 1-10 were written against the pre-change code I read at 13:22 (baseline: 8 tests, build
clean). Between 13:24 and 13:28 another stage wrote `src/macros.ts`, `src/storage.ts`,
`src/main.ts`, `src/style.css`, `index.html`, `tests/macros.test.ts`, `tests/storage.test.ts` and
`tests/markup.test.ts`. `npm test` now reports **120 tests passed in 3 files**. Section 2 is still
the correct record of the *starting* state; the rest of section 1-10 is the plan, and the live code
deviates from it in the ways listed below. **ux-qa and the reviewer must check the real files, not
my proposed id contract.**

### Real element ids (verified by reading `index.html` at 13:28) — use these, not the table in §4

| purpose | actual selector |
| --- | --- |
| today's grams | `#protein-value`, `#carbs-value`, `#fat-value`, `#alcohol-value` |
| kcal | `#kcal` (number only; the `kcal` word is a sibling `span.unit`) |
| goal line | `#protein-goal`, `#carbs-goal`, `#fat-goal` (`"112 / 150 g"` or `"112 g · no goal set"`) |
| remaining / over | `#protein-note`, `#carbs-note`, `#fat-note` (`"38 g left"`, `"6 g over"`, `"goal met"`) |
| goal progress bar | `#protein-bar`, `#carbs-bar`, `#fat-bar` (`<progress max="100">`) |
| adjust amount input | `#protein-amount`, `#carbs-amount`, `#fat-amount`, `#alcohol-amount` (`inputmode="decimal"`, not `type="number"`) |
| +/- buttons | `#protein-add` / `#protein-sub`, same for `carbs`, `fat`, `alcohol`; `aria-label="Add protein"` / `"Subtract protein"` |
| standard drink | `#drink-add`, text `+ 1 standard drink (14 g)` |
| saved items | `#saved-list`, empty-state `#saved-empty`, form `#saved-form` (inputs `name`/`protein`/`carbs`/`fat`/`alcohol`), error `#saved-error` |
| goals | `#goals-form` (inputs `protein`/`carbs`/`fat`), error `#goals-error` |
| adjust error | `#adjust-error` (`role="alert"`) |

Storage keys actually used (`src/storage.ts:4-8`): `macro-tracker:entries:v1`,
`macro-tracker:entries:v1:backup`, `macro-tracker:state:v2`. CSS is delivered via
`<link rel="stylesheet" href="/src/style.css" />` in `index.html` — option 1 from §4, so the TS2882
trap was avoided.

### Deviations from the plan, and what to do about each

1. **The v1 key is removed after migration.** `loadState` copies the raw v1 string verbatim to
   `macro-tracker:entries:v1:backup` (only if that key is empty), writes v2, then
   `store.removeItem(V1_KEY)` (src/storage.ts:34-37). My §3 said leave v1 in place. Requirement 7
   says v1 data must never be *silently dropped*; a verbatim copy under a backup key satisfies that,
   and the write order means a failed v2 write leaves v1 intact. **Accept it, and retarget AC7**:
   assert `macro-tracker:entries:v1:backup` holds a string byte-identical to the original v1 JSON,
   and that a second load does not double any number.
2. **A corrupt v2 record silently zeroes today.** `coerceState` is total: a non-object, or an object
   whose `days` is junk, yields `emptyState()` (src/macros.ts, `coerceState`), and nothing copies
   the unreadable raw string anywhere. A truncated write therefore loses the current day with no
   recovery path. Recommended fix (small): before falling back, copy the raw v2 string to
   `macro-tracker:state:v2:corrupt`. This is the one data risk in the current implementation and a
   fair P1 for the reviewer.
3. **`<progress>` bars were added** (`#protein-bar` etc.), which §10 listed as not-built. They are
   native elements, no dependency, and carry `aria-label`s, so this is taste, not a defect — P3 at
   most. Do not send the work back over it. If anything is cut for simplicity, cut these.
4. **Adjust inputs are text + `inputmode="decimal"`**, matching the old form at index.html:13-16
   rather than `type="number"`. Fine: `parseGrams` validates every value anyway, and it avoids the
   browser stepper's locale quirks.
5. **`tests/markup.test.ts` is new**: it reads `index.html` and `src/main.ts` as text to check the
   element-id contract, which is the right move given vitest runs in node with no jsdom. Keep it.

### What ux-qa should run

The AC list in §6 is still the right set of checks; swap in the selectors above, and for AC7 assert
the backup key rather than the original v1 key. Expected goal rendering with totals 112/180/61 and
goals 150/200/55 is `#protein-goal` = `112 / 150 g` with `#protein-note` = `38 g left`, and
`#fat-goal` = `61 / 55 g` with `#fat-note` = `6 g over`.
