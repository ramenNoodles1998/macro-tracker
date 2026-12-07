# Research — round 6: five feature additions to the pages app

Branch: `agent/run-6`. Read AGENTS.md first.

Baseline recorded 2026-12-06:
```
npm test   -> 326 tests in 4 files (macros 146, markup 114, pwa 46, storage 20), all passed
npm run build -> tsc --noEmit clean, vite 8.4.1 built in 61ms
               dist: sw.js 3.91kB, index.html 13.23kB, assets/index-*.css 5.23kB, assets/index-*.js 11.59kB
```

Both green before any change.

---

## 1. Task restated

Five focused changes to the existing four-page macro tracker:

1. **Goals page — macro-anchored rebalancing**: Editing a macro gram goal keeps the calorie
   goal fixed and redistributes the freed/required calories between the other two macros
   proportionally. Currently editing a macro goal simply sets that macro and leaves the other
   two alone (calorie goal moves with it).

2. **Goals page sliders**: Under each goal field, add a `<input type="range">` slider that stays
   two-way in sync with the number field. Remove the existing +/- step buttons.

3. **Foods page — calorie display**: Show each saved food's calories inline in its row.

4. **Today's log with remove**: Replace the bare `DayTotals` day bucket with a list of log
   entries. Every addition creates an entry. Today page shows the log below the bars, newest
   first, each removable. Totals = sum of log entries. Storage migration required.

5. **Add page unified form**: Replace the four independent +/- rows with one form (four fields,
   one Add button). No subtract buttons. Add a "1 drink = 14 g" hint/quick-fill next to Alcohol.

---

## 2. Current state of each file (exact, not inferred)

### `src/macros.ts` (key exports, in order of definition)

Constants: `KCAL_PER_GRAM`, `STANDARD_DRINK_GRAMS = 14`, `MAX_INPUT_GRAMS = 2000`,
`MAX_STORED_GRAMS = 100_000`, `STATE_VERSION = 2`, `MAX_GOAL_CALORIES = 8000`,
`GOAL_GRAM_STEP = 5`, `GOAL_CALORIE_STEP = 50`.

Types: `MacroKey = "protein"|"carbs"|"fat"`, `AmountKey = MacroKey|"alcohol"`,
`MacroShares = Record<MacroKey, number>`, `DEFAULT_GOAL_SHARES = {protein:0.3, carbs:0.4, fat:0.3}`.

Interfaces:
- `DayTotals { protein, carbs, fat, alcohol }` — four gram numbers for one day
- `SavedItem { id, name, protein, carbs, fat, alcohol }` — a saved food
- `Goals { protein, carbs, fat }` — daily gram goals (no alcohol, no calories stored)
- `AppState { version: 2, days: Record<string, DayTotals>, saved: SavedItem[], goals: Goals }`
- `V1Entry { id, name, protein, carbs, fat, date }` — the v1 on-disk shape

Functions (all pure):
- `round1(n)`, `localDay(now?)`, `isDayKey(value)`, `emptyDay()`, `emptyGoals()`, `emptyState()`
- `sanitizeGrams(value)` — coerce any unknown to safe non-negative gram number
- `calories(day: DayTotals): number` — `Math.round(4p+4c+9f+7a)`
- `adjust(day, key, delta)` — returns new DayTotals with one field adjusted, floor 0
- `addItem(day, item)` — adds all four amounts
- `dayFor(state, date)` — returns day bucket or emptyDay()
- `setDay(state, date, day)` — immutable update
- `Progress { consumed, goal, hasGoal, remaining, over, percent }` interface
- `progressFor(consumed, goal): Progress`
- `macroProgress(day, goals): Record<MacroKey, Progress>`
- `parseGrams(raw): number|null`
- `StepCommand` type + `stepCommand(raw): StepCommand`
- `formatGrams(n): string`
- `goalText(p, unit?)`, `remainderText(p, unit?)`, `barLabel(name, p, unit?)`
- Confirmation copy: `amountsText`, `addedFoodText`, `savedFoodText`, `deletedFoodText`, `adjustedText`, `goalsSavedText`
- Linked goals: `goalCalories(goals)`, `normalizeGoals(goals)`, `goalShares(goals)`, `splitCalories(shares, target)`, `setMacroGoal(goals, key, grams)`, `setCalorieGoal(goals, target)`, `stepMacroGoal(goals, key, sign)`, `stepCalorieGoal(goals, sign)`, `parseCalories(raw)`
- `calorieProgress(day, goals)`
- Private helpers: `sanitizeDay`, `sanitizeName`, `sanitizeSaved`
- `coerceState(value)` — total function: returns valid AppState from anything
- `migrateV1(value)` — converts flat v1 Entry[] into AppState

**Key gap for task 1**: `setMacroGoal` currently calls `normalizeGoals({ ...goals, [key]: grams })`,
which sets that macro and rounds all three to whole grams. It does NOT rebalance the other two.
There is no `setMacroGoalAnchored` function.

**Key gap for task 4**: `DayTotals` has no log. `AppState.days` maps date string to `DayTotals`
directly. No `LogEntry` type exists.

### `src/storage.ts`

Keys: `V1_KEY = "macro-tracker:entries:v1"`, `STATE_KEY = "macro-tracker:state:v2"`,
`CORRUPT_KEY = "macro-tracker:state:v2:corrupt"`.

Functions: `loadState(store?)`, `saveState(state, store?)`. Both accept an injectable `Storage`.

`loadState` logic:
1. Try to read STATE_KEY and parse. If record, `coerceState` and return.
2. If non-null but non-record, copy to CORRUPT_KEY.
3. Read V1_KEY. If present, `migrateV1` the parsed value, `saveState`, return.
4. Otherwise return `emptyState()`.

### `src/main.ts` (key structure)

Imports and state: `let state = loadState(); let today = localDay();`

DOM lookups via `el(id)` helper: kcalEl, adjustError, savedHeading, savedList, savedEmpty,
savedForm, savedError, goalsForm, goalsError, addStatus, foodsStatus, goalsStatus.

Key functions:
- `commit(change: (day: DayTotals) => DayTotals)` — updates today's day bucket, saves, renders totals
- `commitGoals(next)` — updates goals, saves, re-renders goals+totals
- `savedRow(item)` — builds an `<li>` for a saved food
- `focusAfterDelete(row)` — moves focus after a delete
- `renderBar(key, p, unit)` — paints one progress bar
- `renderTotals()` — repaints kcal, macro values, `.adjust-now` spans, all four bars
- `renderSaved()` — rebuilds saved list (replaceChildren)
- `renderGoals()` — fills goal inputs from state
- `writeGoalField(id, value)` — skips if focused
- `render()` — calls all three render functions
- `applyStep(key, sign)` — reads amount input, runs `stepCommand`, calls `commit`
- Event listeners: 8 `+/−` buttons (by id `${key}-add` / `${key}-sub`), `drink-add`, `saved-form submit`, goals form field `input`/`change` events, `goal-${k}-add`/`-sub` per macro
- Routing: `ROUTES`, `HEADING_OF`, `routeFrom(hash)`, `showRoute(route, moveFocus)`
- Day rollover: `checkDayRollover()`, `setInterval 30s`, `visibilitychange`
- SW registration guarded by `import.meta.env.PROD`

**What changes for task 5**: The Add page currently has `${key}-add` and `${key}-sub` button ids
plus `drink-add`. The `applyStep` function and all its listeners must be replaced by a form submit.

**What changes for task 2**: The goal rows currently have `goal-${k}-add` and `goal-${k}-sub` buttons.
Those listeners, plus `goal-kcal-add` and `goal-kcal-sub`, must be replaced by sliders.

### `index.html`

Four `<section class="page">` blocks with `id="page-{today,add,foods,goals}"`.

**Add page** (`#page-add`): four `.adjust-row` divs, each with label, text input
(`id="${k}-amount" inputmode="decimal"`), `<button id="${k}-sub">` and `<button id="${k}-add">`.
Plus `<button id="drink-add" class="wide">+ 1 standard drink (14 g)</button>`.
Plus `<p class="error" id="adjust-error" role="alert">` and `<p class="status" id="add-status" aria-live="polite">`.

**Foods page** (`#page-foods`): `<ul id="saved-list" class="saved">`, `<p id="saved-empty">`,
`<details id="saved-new">` with `<form id="saved-form">` containing inputs for `name`, `protein`,
`carbs`, `fat`, `alcohol`. No calorie display per row.

**Goals page** (`#page-goals`): four `.goal-row` divs, each with
`<label class="goal-label">`, `<input id="goal-{key}">`, `<span class="goal-unit">`,
`<button id="goal-{key}-sub">` and `<button id="goal-{key}-add">`.

**Tab bar**: plain `<a>` anchors, not ARIA tabs.

### `src/style.css`

Dark-first with `@media (prefers-color-scheme: light)` override. Key layout:
- `main`: max-width 34rem, safe-area padding, `padding-bottom: calc(3.5rem + env(safe-area-inset-bottom, 0px) + 0.5rem)`
- `.page[hidden] { display: none }`
- `.goal-row { grid-template-columns: 4.5rem 1fr auto auto auto }` — 5 columns: label, input, unit, sub-btn, add-btn
- `input { font-size: 1rem; min-height: 2.75rem }` (iOS zoom prevention)
- `button { min-width: 2.75rem; min-height: 2.75rem }`
- `.bar`, `.bar-fill`, `.bar.over .bar-fill` — bar graph with hatch over-goal pattern
- `.saved li { display: flex; flex-wrap: wrap }` — saved food row layout
- `.status`, `.status:empty`, `.error` — live region and alert paragraphs
- No `@keyframes`, no `transition:`

### `tests/markup.test.ts`

Reads `index.html` and `src/main.ts` as text. Checks:
- `REQUIRED_IDS` list (see below): every id present, each exactly once
- saved-form field names include `name` + all AMOUNT_KEYS
- `goals-form` has no alcohol input
- `main.ts` has no `innerHTML`/`outerHTML`/`insertAdjacentHTML`
- `main.ts` has no `history`/`chart`/`calendar` (banned strings — cannot appear even in comments)
- `main.ts`'s `commit()` calls `localDay()` and `renderTotals()` but NOT `renderSaved()` or `renderGoals()`
- Routing uses `hashchange` / `location.hash`
- `+/-` step buttons: `goal-${k}-add`/`goal-${k}-sub` for all MACRO_KEYS, and `goal-kcal-add`/`goal-kcal-sub`
- `drink-add` button, `adjust-error`, `add-status`, `foods-status`, `goals-status`
- `${k}-amount`, `${k}-add`, `${k}-sub` for all AMOUNT_KEYS
- 4 bars (`kcal`, `protein`, `carbs`, `fat`), no alcohol bar
- 11 `inputmode="decimal"` attributes
- Goals page has no submit button
- Goals page hint contains "a few kcal from the number you typed"
- Goals page: `goalsSavedText` on `goalsStatus`; macro goal fields restore on reject
- Per-page confirmations: each page's section contains exactly one `aria-live="polite"`

**Critically**: the following ids are in REQUIRED_IDS and will need updating for the new features:
- `${k}-add` and `${k}-sub` for all AMOUNT_KEYS (task 5 removes these from Add page, keeps them absent from goals? No — currently in Add page; task 2 removes from Goals page)
- `goal-${k}-add` and `goal-${k}-sub` for MACRO_KEYS (task 2 replaces with sliders)
- `goal-kcal-add` and `goal-kcal-sub` (task 2 replaces with slider)
- `drink-add` (task 5 removes)

The test file must be updated to reflect these removals. The "11 `inputmode="decimal"`" count will also change.

**Current REQUIRED_IDS that will be REMOVED**:
- `drink-add` (task 5)
- `${k}-add`, `${k}-sub` for all 4 AMOUNT_KEYS — 8 buttons (task 5 removes from Add page)
- `goal-kcal-add`, `goal-kcal-sub` (task 2)
- `goal-${k}-add`, `goal-${k}-sub` for all 3 MACRO_KEYS — 6 buttons (task 2)

**New ids that will be ADDED**:
- `add-form` — the new unified Add form
- Sliders: `goal-kcal-slider`, `goal-protein-slider`, `goal-carbs-slider`, `goal-fat-slider`
- Log list: `today-log`, items in the log each with a remove button
- `${k}-value` already exists for AMOUNT_KEYS — no change needed

### `tests/storage.test.ts`

20 tests covering: empty install, v1 migration (non-double-counting, v1 key untouched),
malformed storage (corrupt v2 parked, v1 fallback), `saveState` round-trip + quota failure.

Will need new tests for: v3 migration (day with no log entries gets a synthetic "Earlier" entry),
v2 round-trip (new shape with `log` field), log entries stored and loaded intact.

### `tests/pwa.test.ts`

46 tests covering: iOS head meta, manifest, CSS phone layout, SW lifecycle, vite.config.ts,
service worker registration. Checks `count(html, 'inputmode="decimal"') === 11`.

**Will need updating**: the decimal input count changes when Add page's 4 inputs are replaced
by a form with 4 inputs — count stays the same (4 inputs still exist). But the `+/-` button
assertions and the `drink-add` assertion in markup.test.ts will need removing.

---

## 3. Detailed interfaces and function signatures

### Task 1 — macro-anchored rebalancing

**New function in `src/macros.ts`:**

```typescript
/**
 * Splits `calories` kcal across only TWO macros in proportion to their shares,
 * converting to whole grams. The third macro (the edited one) is not touched.
 *
 * Used when a user edits one macro goal and we want to keep the calorie total fixed
 * while rebalancing the other two.
 *
 * @param shares  The two receiving macros' current shares of goal calories.
 *                If both are 0 or negative, split evenly by calorie factor (4/4 or 4/9).
 * @param caloriesToDistribute  Total kcal to allocate between the two receivers.
 *                              If <= 0, both receivers get 0.
 * @param keys  The two MacroKey receivers, in order. Result is indexed by key.
 * @param kcalFactors  kcal/g for each receiver key (from KCAL_PER_GRAM).
 * @returns  Partial<Goals> with only the two receiver keys set.
 */
function splitCaloriesTwo(
  shareA: number,
  shareB: number,
  total: number,
  keyA: MacroKey,
  kcalA: number,
  keyB: MacroKey,
  kcalB: number,
): Record<MacroKey, number>  // only keyA and keyB are meaningful
```

Actually, a cleaner design is a single exported function:

```typescript
/**
 * Sets one macro goal (whole grams) while keeping goalCalories() unchanged.
 *
 * The freed or required calories are split between the OTHER two macros in proportion
 * to their current share of goal calories. If both other macros have 0 goal, the split
 * is even by kcal/g (protein and carbs each get half; fat gets its half / 9 * 4 worth).
 * No macro goes below 0. If the other two are both 0, the edited macro is capped so it
 * does not exceed the current calorie goal.
 *
 * After rounding to whole grams the shown calorie total may differ by a few kcal from
 * what was stored before the edit — this is expected and goalCalories(result) is what
 * the UI should display.
 *
 * Returns normalised Goals (all three whole-gram, floor 0, cap MAX_INPUT_GRAMS).
 */
export function setMacroGoalAnchored(goals: Goals, key: MacroKey, grams: number): Goals
```

**Algorithm for `setMacroGoalAnchored`:**

```
1. newGoals = normalizeGoals({ ...goals, [key]: clamp(grams, 0, MAX_INPUT_GRAMS) })
2. targetKcal = goalCalories(goals)  // keep this fixed
3. If targetKcal === 0:
     // No calorie goal — just set the macro, same as setMacroGoal
     return newGoals
4. editedKcal = newGoals[key] * KCAL_PER_GRAM[key]
5. remainingKcal = max(0, targetKcal - editedKcal)
   // If the edited macro already exceeds the calorie goal, cap it:
   if editedKcal > targetKcal:
     // Check if the other two are both 0
     otherKeys = MACRO_KEYS.filter(k !== key)
     if newGoals[otherKeys[0]] === 0 && newGoals[otherKeys[1]] === 0:
       // Cap the edited macro at what fits
       cappedGrams = floor(targetKcal / KCAL_PER_GRAM[key])
       newGoals[key] = cappedGrams
       return newGoals  // other two stay 0
     else:
       // Just set remainingKcal to 0 — edited macro takes the whole budget
       remainingKcal = 0
6. otherKeys = MACRO_KEYS.filter(k !== key)  // always 2 keys
7. shareA = newGoals[otherKeys[0]] * KCAL_PER_GRAM[otherKeys[0]]
   shareB = newGoals[otherKeys[1]] * KCAL_PER_GRAM[otherKeys[1]]
   totalShare = shareA + shareB
8. If totalShare === 0:
     // Both others have 0 goal. Split evenly by kcal/g weight:
     // kcalA and kcalB are KCAL_PER_GRAM for each. Split proportionally to 1/kcal
     // (i.e. equal gram allocation would weight by kcal, so split by 1/kcal is equal grams)
     // Simpler: just split evenly in calories (50/50):
     allocA = round(remainingKcal / 2 / KCAL_PER_GRAM[otherKeys[0]])
     allocB = max(0, round((remainingKcal - allocA * KCAL_PER_GRAM[otherKeys[0]]) / KCAL_PER_GRAM[otherKeys[1]]))
   Else:
     wA = shareA / totalShare
     wB = shareB / totalShare
     allocA = max(0, min(MAX_INPUT_GRAMS, round(remainingKcal * wA / KCAL_PER_GRAM[otherKeys[0]])))
     allocB = max(0, min(MAX_INPUT_GRAMS, round(remainingKcal * wB / KCAL_PER_GRAM[otherKeys[1]])))
9. newGoals[otherKeys[0]] = allocA
   newGoals[otherKeys[1]] = allocB
10. return newGoals
```

**Exact edge cases to test:**
- Editing protein from 150→200 with carbs 200, fat 67, calorie goal 2003:
  - editedKcal = 800; remainingKcal = 1203
  - shareC = 800, shareF = 603, total = 1403
  - allocCarbs = round(1203 * (800/1403) / 4) = round(171.8) = 172
  - allocFat = round(1203 * (603/1403) / 9) = round(57.7) = 58
  - result = {protein: 200, carbs: 172, fat: 58}
  - goalCalories = 800+688+522 = 2010 (differs from 2003 by 7 — within rounding)
- Both other macros at 0 with positive calorie goal → edited macro capped
- Edited macro set to 0 → other two absorb entire calorie goal (like setCalorieGoal behaviour)
- targetKcal === 0 → behaves like setMacroGoal (no anchoring possible)
- remainingKcal goes slightly negative due to rounding → clamp to 0

**Updated confirmation function:**

```typescript
// No change to goalsSavedText — it still reads all three macros.
// The rebalancing is a macro-layer concern, transparent to the confirmation.
```

**Update to `main.ts`**: In the goals form `change` handler for each macro field, call
`setMacroGoalAnchored` instead of `setMacroGoal`. The `+/-` step buttons are being removed (task 2),
so there is no `stepMacroGoal` to replace — but the slider `input` event calls the new function.

---

### Task 2 — Goals page sliders

**No new functions in `src/macros.ts`** — the existing `setCalorieGoal` / `setMacroGoalAnchored`
are what the slider fires on change.

**New HTML elements (per slider):**

```html
<!-- Calorie slider -->
<input type="range" id="goal-kcal-slider"
       min="0" max="5000" step="50"
       aria-label="Calorie goal slider"
       aria-controls="goal-kcal" />

<!-- Protein slider -->
<input type="range" id="goal-protein-slider"
       min="0" max="500" step="5"
       aria-label="Protein goal slider"
       aria-controls="goal-protein" />

<!-- Carbs slider -->
<input type="range" id="goal-carbs-slider"
       min="0" max="500" step="5"
       aria-label="Carbs goal slider"
       aria-controls="goal-carbs" />

<!-- Fat slider -->
<input type="range" id="goal-fat-slider"
       min="0" max="250" step="5"
       aria-label="Fat goal slider"
       aria-controls="goal-fat" />
```

Slider ranges: calories 0–5000 step 50; protein/carbs 0–500 step 5; fat 0–250 step 5.

**Slider ↔ number field sync in `main.ts`:**

- `renderGoals()` already writes to number fields; it must also write to sliders.
  Slider value = `String(goalCalories(state.goals))` for kcal, `String(state.goals[key])` for macros.
  `writeGoalField` already skips the focused field — extend it to also skip sliders when focused.
- Number field `change` event: existing logic, then `renderGoals()` syncs the slider.
- Slider `input` event (fires live while dragging):
  - For kcal slider: `commitGoals(setCalorieGoal(state.goals, Number(slider.value)))`
  - For macro slider: `commitGoals(setMacroGoalAnchored(state.goals, key, Number(slider.value)))`
  - `commitGoals` calls `renderGoals()` which syncs all fields+sliders.

**Removing +/- buttons**: Delete `goal-kcal-add`, `goal-kcal-sub`, `goal-${k}-add`, `goal-${k}-sub`
from HTML and their event listeners from `main.ts`. The goal-row grid changes from 5 columns to 3:
`grid-template-columns: 4.5rem 1fr auto` (label, input, unit). Slider goes on the next line full-width.

**New `.goal-row` layout:**

```css
.goal-row {
  display: grid;
  grid-template-columns: 4.5rem 1fr auto;
  align-items: center;
  gap: 0.4rem;
  margin-bottom: 0.6rem;
}

.goal-slider {
  grid-column: 1 / -1;
  width: 100%;
  /* Explicitly set height for touch target */
  height: 2.75rem;
  cursor: pointer;
}
```

**Vertical budget check for Goals page (Safari tab, 375×667, ≈568px visible, 53px for tab bar → 515px):**
- Heading `h1`: ~38px (1.5rem font + margin 0.75rem bottom = ~1.5*16 + 12 = 36px)
- Form gap 0.6rem = 9.6px between rows
- Each goal row: input line ~44px + slider ~44px + gap = ~97px
- 4 rows × 97px = 388px
- Error paragraph (empty): 0px
- Status paragraph: ~20px
- Hint note: ~40px (short text ≤ 200 chars wraps to ~4 lines at 0.85rem in 343px)
- Total: 38 + 388 + 20 + 40 = 486px < 515px ✓

Removing the +/− buttons actually *saves* space compared to current layout and the slider on a new line adds ~44px per row (4 × 44 = 176px more) but removes two buttons per row (~2 × 44px = 88px × 4 = 352px saved). Net: substantial savings. The page should fit comfortably.

**markup.test.ts changes for task 2:**
- Remove from REQUIRED_IDS: `goal-kcal-add`, `goal-kcal-sub`, `goal-${k}-add`, `goal-${k}-sub` for all MACRO_KEYS (10 ids total)
- Add to REQUIRED_IDS: `goal-kcal-slider`, `goal-protein-slider`, `goal-carbs-slider`, `goal-fat-slider`
- Remove test: "offers a +/- pair for all four values" — replace with slider test
- Remove test: "names the step size in each button's label" — replace with slider aria-label test
- Update: `${k}-add` and `${k}-sub` for AMOUNT_KEYS are in Add page, not Goals — these stay (until task 5 removes them)

---

### Task 3 — Foods page calorie display

**No new functions** — `calories(item)` already works on a `DayTotals`-shaped object; since
`SavedItem` has `protein, carbs, fat, alcohol`, we can call `calories` with it directly:
`calories({ protein: item.protein, carbs: item.carbs, fat: item.fat, alcohol: item.alcohol })`.

**Change in `savedRow()` in `main.ts`:**
Add a `<span class="kcal">` element after the macros span:
```typescript
const kcalSpan = document.createElement("span");
kcalSpan.className = "item-kcal";
kcalSpan.textContent = `${calories(item)} kcal`;
```

Append before the Add button: `li.append(name, macros, kcalSpan, add, remove)`.

**CSS addition:**
```css
.saved .item-kcal {
  flex: 0 0 auto;
  font-size: 0.85rem;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}
```

**markup.test.ts**: add a test asserting that `savedRow` includes a kcal span. Since the test
reads `src/main.ts` as text, it can assert `mainSrc.toContain("item-kcal")` and
`mainSrc.toContain("calories(item)")`.

---

### Task 4 — Today's log with remove

This is the most invasive change. It requires:
1. A new `LogEntry` type
2. A new `DayData` type (replaces bare `DayTotals` as the value in `days`)
3. `AppState.days` changes from `Record<string, DayTotals>` to `Record<string, DayData>`
4. `STATE_VERSION` bumps to `3` → new storage key `macro-tracker:state:v3`
5. Migration: v2 day buckets become v3 day buckets with one synthetic "Earlier" log entry
6. All `DayTotals` computation functions become `sumLog(entries): DayTotals`
7. New `LogEntry` CRUD functions
8. Today page gets a `<section>` with log list and remove buttons
9. `commit(change)` is replaced by `commitAdd(entry)` and `commitRemove(id)`

#### New types in `src/macros.ts`

```typescript
export interface LogEntry {
  id: string;             // crypto.randomUUID() from main.ts
  /** ISO 8601 local timestamp: "2026-12-06T18:30:00" — no Z, no timezone offset */
  time: string;
  /** Display label: food name, "Manual add", "Earlier", etc. */
  label: string;
  protein: number;        // grams, >= 0, rounded to 1 decimal
  carbs: number;
  fat: number;
  alcohol: number;
}

export interface DayData {
  /** All log entries for this day, in insertion order (oldest first). */
  log: LogEntry[];
}

// AppState.days type changes:
export interface AppState {
  version: 3;  // bumped from 2
  days: Record<string, DayData>;
  saved: SavedItem[];
  goals: Goals;
}
```

**`DayTotals` is KEPT as a pure derived type** — it is used throughout the codebase for
bar rendering, calorie calculation, goals progress. It stays as-is. What changes is that
it is computed from the log rather than stored directly.

#### New/changed functions in `src/macros.ts`

```typescript
export const STATE_VERSION = 3;  // was 2

/** Derives running totals by summing all log entries. */
export function sumLog(entries: LogEntry[]): DayTotals {
  return entries.reduce(
    (acc, e) => ({
      protein: round1(acc.protein + e.protein),
      carbs: round1(acc.carbs + e.carbs),
      fat: round1(acc.fat + e.fat),
      alcohol: round1(acc.alcohol + e.alcohol),
    }),
    emptyDay(),
  );
}

/** Returns an empty DayData (no log entries). */
export function emptyDayData(): DayData {
  return { log: [] };
}

/**
 * Looks up a day's data. Unknown date returns emptyDayData().
 * Replaces dayFor(state, date) which returned DayTotals.
 */
export function dayDataFor(state: AppState, date: string): DayData {
  return { ...emptyDayData(), ...state.days[date] };
}

/**
 * Convenience: today's running totals derived from the log.
 * Replaces the DayTotals use in render/commit.
 */
export function dayTotalsFor(state: AppState, date: string): DayTotals {
  return sumLog(dayDataFor(state, date).log);
}

/**
 * Immutably stores a day's data.
 * Replaces setDay(state, date, day: DayTotals).
 */
export function setDayData(state: AppState, date: string, data: DayData): AppState {
  return { ...state, days: { ...state.days, [date]: data } };
}

/**
 * Appends a log entry to today. Returns new AppState.
 * id must be supplied by main.ts (crypto.randomUUID()).
 */
export function addLogEntry(state: AppState, date: string, entry: LogEntry): AppState {
  const data = dayDataFor(state, date);
  return setDayData(state, date, { ...data, log: [...data.log, entry] });
}

/**
 * Removes a log entry by id from today (or any day — id is unique).
 * Returns new AppState. Totals for the affected day update automatically via sumLog().
 */
export function removeLogEntry(state: AppState, date: string, id: string): AppState {
  const data = dayDataFor(state, date);
  return setDayData(state, date, { ...data, log: data.log.filter((e) => e.id !== id) });
}

/**
 * Formats a LogEntry's time (ISO local string) as a short HH:MM label.
 * Input: "2026-12-06T18:30:00"
 * Output: "6:30 PM" (or locale equivalent)
 */
export function formatLogTime(isoLocal: string): string {
  // Parse without timezone interpretation: split on "T", take the time part
  const timePart = isoLocal.split("T")[1] ?? "00:00:00";
  const [hStr, mStr] = timePart.split(":");
  const h = Number(hStr ?? 0);
  const m = Number(mStr ?? 0);
  const period = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${m.toString().padStart(2, "0")} ${period}`;
}

/**
 * Returns the local ISO timestamp "YYYY-MM-DDTHH:MM:SS" for a Date,
 * without any timezone suffix. Used when creating LogEntry.time.
 */
export function localISOTime(now: Date = new Date()): string {
  const pad = (n: number): string => String(n).padStart(2, "0");
  return `${localDay(now)}T${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
}
```

**Keep `dayFor` and `setDay` for backward compat of tests?** No — `dayFor` and `setDay` are
imported and used by `tests/macros.test.ts`. Those tests will need updating since the
state shape changes. `dayFor` returns `DayTotals` from a `Record<string, DayTotals>` state;
the new equivalent is `dayTotalsFor(state, date)`. Existing tests that call `setDay(state, date, day)` 
must call `setDayData(state, date, { log: [syntheticEntry] })` or use a helper.

**Simplest path**: keep `dayFor` and `setDay` exported but have them operate on the new shape:
- `dayFor(state, date)` → `dayTotalsFor(state, date)` (re-export under old name)
- `setDay(state, date, day)` — cannot be trivially kept since it takes a DayTotals, not DayData

The cleanest approach: **delete `dayFor` and `setDay`, update all call sites in tests and main.ts**.
The existing tests that use `setDay` are in `tests/macros.test.ts` ("daily rollover" suite).
Those tests cover the day-keying behaviour, which still works the same — the tests just need to
be rewritten to use log entries. This is a planned update, not a defect.

#### Storage migration plan (v2 → v3)

New key: `macro-tracker:state:v3`
Old key (v2): `macro-tracker:state:v2` — becomes backup (never written, never deleted)
Old key (v1): `macro-tracker:entries:v1` — still never touched

```
STATE_KEY (new) = "macro-tracker:state:v3"
V2_KEY (read-only) = "macro-tracker:state:v2"
V1_KEY = "macro-tracker:entries:v1"  (unchanged)
CORRUPT_KEY = "macro-tracker:state:v3:corrupt"
```

**`loadState` logic (new):**
1. Read STATE_KEY (`v3`). If non-null and parses to record, `coerceStateV3()`, return.
2. If non-null but non-record (or corrupted), copy to CORRUPT_KEY, fall through.
3. Read V2_KEY. If non-null, parse, `migrateV2(parsed)` → v3 state, `saveState(v3)`, return.
4. Read V1_KEY. If non-null, parse, `migrateV1V2(parsed)` (existing migrateV1) → v2 DayTotals map,
   then `migrateV2FromDayTotals(v2DayTotals)` → v3 state, `saveState(v3)`, return.
5. Return `emptyState()`.

**`migrateV2(raw: unknown): AppState` (v3 shape):**
- Reads a v2 state (days map to plain DayTotals objects) 
- For each day, creates a single `LogEntry` with:
  - `id`: `"earlier-${date}"` (deterministic, so a repeated migration stays idempotent)
  - `time`: `"${date}T00:00:00"` (midnight of that day — earliest possible)
  - `label`: `"Earlier"`
  - `protein/carbs/fat/alcohol`: the sanitized v2 DayTotals values
  - Skips days where all four values are 0 (the day was empty)
- Copies `saved` and `goals` unchanged (same structure)
- Returns AppState with version: 3

```typescript
export function migrateV2(raw: unknown): AppState {
  const state = emptyState();
  if (typeof raw !== "object" || raw === null) return state;
  const src = raw as Record<string, unknown>;
  
  // Migrate days: each old DayTotals becomes a single "Earlier" LogEntry
  const days = src["days"];
  if (typeof days === "object" && days !== null) {
    for (const [date, totals] of Object.entries(days as Record<string, unknown>)) {
      if (!isDayKey(date)) continue;
      const t = sanitizeDay(totals);  // reuse existing helper
      // Skip completely empty days
      if (t.protein === 0 && t.carbs === 0 && t.fat === 0 && t.alcohol === 0) continue;
      state.days[date] = {
        log: [{
          id: `earlier-${date}`,
          time: `${date}T00:00:00`,
          label: "Earlier",
          ...t,
        }],
      };
    }
  }

  // saved and goals carry over unchanged
  const saved = src["saved"];
  if (Array.isArray(saved)) {
    saved.forEach((raw, i) => {
      const item = sanitizeSaved(raw, i);
      if (item) state.saved.push(item);
    });
  }
  const goals = src["goals"];
  if (typeof goals === "object" && goals !== null) {
    const g = goals as Record<string, unknown>;
    state.goals = {
      protein: sanitizeGrams(g["protein"]),
      carbs: sanitizeGrams(g["carbs"]),
      fat: sanitizeGrams(g["fat"]),
    };
  }

  return state;
}
```

**`coerceStateV3(raw: unknown): AppState`** — validates/coerces new shape:
- Same as current `coerceState` except:
  - Validates `days[date]` as an object with a `log` array
  - Each `log` entry must be an object with a non-empty string `time` matching the ISO local pattern,
    a string `label`, and four safe gram numbers
  - Bad log entries are dropped (not fatal)
  - Completely empty days (empty log) are kept (a day can be opened with no entries yet)

#### `emptyState()` update

```typescript
export function emptyState(): AppState {
  return { version: 3, days: {}, saved: [], goals: emptyGoals() };
}
```

#### Today page log section (HTML)

Below the existing `.bars` div, inside `#page-today`:

```html
<section id="today-log-section" aria-labelledby="today-log-heading">
  <h2 id="today-log-heading" class="log-heading">Today's log</h2>
  <ul id="today-log" class="log-list" aria-label="Today's food log"></ul>
  <p id="today-log-empty" class="note">No entries yet.</p>
</section>
```

Log entry list item (built by `main.ts` with createElement):
```
<li class="log-entry">
  <span class="log-time">6:30 PM</span>
  <span class="log-label">Chicken bowl</span>
  <span class="log-macros">P40 C55 F12 · 488 kcal</span>
  <button class="remove" type="button" aria-label="Remove Chicken bowl at 6:30 PM">Remove</button>
</li>
```

Entries are rendered newest-first (reverse order of `log` array).

#### `main.ts` changes for task 4

Replace `commit(change)` with two functions:

```typescript
/**
 * Adds a log entry to today and saves. The entry's id must be supplied by the caller.
 */
function commitAdd(entry: LogEntry): void {
  today = localDay();
  state = addLogEntry(state, today, entry);
  saveState(state);
  renderTotals();
  renderLog();
}

/**
 * Removes a log entry from today (by id) and saves.
 * Totals are recomputed from the remaining log.
 */
function commitRemove(id: string): void {
  state = removeLogEntry(state, today, id);
  saveState(state);
  renderTotals();
  renderLog();
}
```

The old `commit(change: (day: DayTotals) => DayTotals)` function is removed. All callers updated:
- `addItem` from Foods page → `commitAdd({ id: uuid, time: localISOTime(), label: item.name, ...item })`
- Drink button → `commitAdd({ id: uuid, time: localISOTime(), label: "1 standard drink", alcohol: 14, protein:0, carbs:0, fat:0 })`
- Add page unified form → `commitAdd({ id: uuid, time: localISOTime(), label: "Manual", protein, carbs, fat, alcohol })`

**renderTotals** changes: `const day = dayTotalsFor(state, today)` instead of `dayFor(state, today)`.

**renderLog()** new function:
```typescript
function renderLog(): void {
  const data = dayDataFor(state, today);
  const entries = [...data.log].reverse(); // newest first
  todayLog.replaceChildren(
    ...entries.map((e) => logRow(e))
  );
  todayLogEmpty.hidden = entries.length > 0;
}
```

**logRow(entry: LogEntry): HTMLLIElement** new function:
Builds a `<li>` with time, label, macro summary, kcal, and Remove button.
Remove button calls `commitRemove(entry.id)` and updates status.

**Confirmation text**: removing a log entry needs a status message. Add to `src/macros.ts`:
```typescript
export function removedEntryText(label: string, day: DayTotals): string {
  return `Removed ${label}. Today ${calories(day)} kcal.`;
}
```

After `commitRemove`, write `removedEntryText` to a status node. Since removes happen on
the Today page itself, a new `today-status` live region on the Today page makes sense.

```html
<p class="status" id="today-status" aria-live="polite"></p>
```

This becomes the 5th live region (one per page, plus Today now has one below the bars).
The existing test asserts `count(html, "aria-live=") === 4`. That test must be updated to 5.
Also the test "gives each page exactly one live region" must stay correct — Today will have one
(`today-status`) in the new region. But the `.bars` div currently has `aria-live="polite"` on it.
The bars div is the Today page's live region. The question is: do we add a *second* one on Today?

**Decision**: The bars `aria-live` region already covers any update to Today's numbers. Remove
the bars live region and use `today-status` instead, OR keep the bars live region and don't add
another. Given the existing test asserts exactly one per page, keep only one on Today. The bars
live region serves both bar updates and log confirmation messages. Add `id="today-status"` to
the existing `.bars` div or use it as-is (the div already has `aria-live="polite"`).

Alternatively: the log section gets its own `today-status` underneath, and the bars live
region is renamed/kept. The test checks `count(section("today"), 'aria-live="polite"') === 1`
so we can only have one. Keep the bars live region, write confirmations into the bars div
title or use a separate `today-status` para that is the ONLY live region on Today (and remove
`aria-live` from `.bars`).

**Simplest**: Add `<p class="status" id="today-status" aria-live="polite"></p>` just before or
after the bars div, and remove `aria-live="polite"` from `.bars`. The bars update silently (they
are visual, the numbers also update in `today-status` text). Write a remove confirmation to
`today-status`. Update markup tests accordingly.

#### `renderTotals()` confirmation text

Currently `renderTotals()` is called from `commit()` which is also called from the Foods add button.
After the refactor, `commitAdd` calls `renderTotals()` + `renderLog()`. The status messages are
written by the calling handler, not by `renderTotals()` itself — no change needed here.

---

### Task 5 — Add page unified form

#### New HTML for Add page

Replace the four `.adjust-row` divs and `#drink-add` button with:

```html
<section id="page-add" class="page" hidden aria-labelledby="add-heading">
  <h1 class="page-title" id="add-heading" tabindex="-1">Add</h1>
  <form id="add-form" novalidate>
    <div class="grid4">
      <label>Protein (g) <input id="add-protein" name="protein" inputmode="decimal" placeholder="0" autocomplete="off" /></label>
      <label>Carbs (g)   <input id="add-carbs"   name="carbs"   inputmode="decimal" placeholder="0" autocomplete="off" /></label>
      <label>Fat (g)     <input id="add-fat"     name="fat"     inputmode="decimal" placeholder="0" autocomplete="off" /></label>
      <label>
        Alcohol (g)
        <input id="add-alcohol" name="alcohol" inputmode="decimal" placeholder="0" autocomplete="off" />
        <span class="drink-hint" id="drink-hint">1 drink = 14 g
          <button type="button" id="drink-fill" class="hint-btn">Fill</button>
        </span>
      </label>
    </div>
    <button type="submit" class="wide">Add</button>
    <p class="error" id="adjust-error" role="alert"></p>
  </form>
  <p class="status" id="add-status" aria-live="polite"></p>
</section>
```

**Note**: `id="adjust-error"` is kept — it's in REQUIRED_IDS and used by `main.ts`. The id
contract for the old `${k}-amount` inputs changes: they become `add-${k}` (since the `-amount`
suffix was for the old +/- layout). But REQUIRED_IDS currently includes `${k}-amount` for each
AMOUNT_KEY. These must be updated in markup tests.

**Alternative**: keep the input ids as `${k}-amount` (e.g. `protein-amount`) to minimise test churn.
Since the test checks `AMOUNT_KEYS.flatMap((k) => [..., `${k}-amount`, ...])`, keeping the same
ids and just removing `${k}-add`/`${k}-sub` is cleaner. Use `name="protein"` etc. for form
submission.

**Decision**: Keep `id="${k}-amount"` for the four inputs in the new form. Remove `id="${k}-add"`
and `id="${k}-sub"` from REQUIRED_IDS and from HTML. Remove `id="drink-add"`.

**Drink hint/fill**: a `<button id="drink-fill">` that sets the alcohol field to "14". This is not
"adding" alcohol — it just pre-fills the field. The user then clicks Add to submit. Alternatively,
clicking it fills AND submits immediately. The spec says "quick-fill next to Alcohol field", which
implies just filling. The user then clicks the main Add button.

**REQUIRED_IDS changes for task 5:**
- Remove: `drink-add`, `protein-add`, `carbs-add`, `fat-add`, `alcohol-add`, `protein-sub`, `carbs-sub`, `fat-sub`, `alcohol-sub`
- Add: `add-form`, `drink-fill`
- Keep: `protein-amount`, `carbs-amount`, `fat-amount`, `alcohol-amount`, `adjust-error`, `add-status`

**`main.ts` handler for new form:**

```typescript
const addForm = el<HTMLFormElement>("add-form");
const drinkFill = el<HTMLButtonElement>("drink-fill");

addForm.addEventListener("submit", (ev) => {
  ev.preventDefault();
  const amounts: Partial<Record<AmountKey, number>> = {};
  let anyNonZero = false;
  for (const key of AMOUNT_KEYS) {
    const raw = field(addForm, key);
    const grams = raw.trim() === "" ? 0 : parseGrams(raw);
    if (grams === null) {
      adjustError.textContent = `${key} must be grams between 0 and 2000.`;
      return;
    }
    amounts[key] = grams;
    if (grams > 0) anyNonZero = true;
  }
  if (!anyNonZero) {
    adjustError.textContent = "Enter at least one value greater than 0.";
    return;
  }
  adjustError.textContent = "";
  addForm.reset();
  const entry: LogEntry = {
    id: crypto.randomUUID(),
    time: localISOTime(),
    label: "Manual",
    protein: amounts.protein ?? 0,
    carbs: amounts.carbs ?? 0,
    fat: amounts.fat ?? 0,
    alcohol: amounts.alcohol ?? 0,
  };
  commitAdd(entry);
  addStatus.textContent = adjustedText(
    // Pick the most significant macro for the confirmation
    "protein",  // actually show amountsText
    dayTotalsFor(state, today)
  );
});

drinkFill.addEventListener("click", () => {
  const alcoholInput = el<HTMLInputElement>("alcohol-amount");
  alcoholInput.value = "14";
  alcoholInput.focus();
});
```

**Update `adjustedText` or add new Add-page confirmation text in `src/macros.ts`:**

The existing `adjustedText(key, day)` returns "Protein 25 g today. 100 kcal." — it shows only
one field. The new unified form adds multiple fields at once. Use `amountsText` instead:

```typescript
/**
 * Confirmation for a unified Add submission.
 */
export function addedAmountsText(entry: LogEntry, day: DayTotals): string {
  const parts: string[] = [];
  if (entry.protein > 0) parts.push(`${formatGrams(entry.protein)} g protein`);
  if (entry.carbs > 0) parts.push(`${formatGrams(entry.carbs)} g carbs`);
  if (entry.fat > 0) parts.push(`${formatGrams(entry.fat)} g fat`);
  if (entry.alcohol > 0) parts.push(`${formatGrams(entry.alcohol)} g alcohol`);
  return `Added ${parts.join(", ")}. Today ${calories(day)} kcal.`;
}
```

The existing `adjustedText` function is kept for other uses (the Foods add button still uses it,
via `addedFoodText`). The old `applyStep` function and all 8 `+/-` button listeners are removed.

---

## 4. State migration plan

### Key changes

| Key | Before | After |
|-----|--------|-------|
| `macro-tracker:entries:v1` | read-only backup | unchanged (never touched) |
| `macro-tracker:state:v2` | live state | becomes read-only backup after v3 migration |
| `macro-tracker:state:v3` | does not exist | new live state |
| `macro-tracker:state:v3:corrupt` | does not exist | parking for unreadable v3 |

### Schema change

**Before (v2):**
```json
{
  "version": 2,
  "days": {
    "2026-12-06": { "protein": 112, "carbs": 180, "fat": 61, "alcohol": 0 }
  },
  "saved": [...],
  "goals": { "protein": 150, "carbs": 200, "fat": 55 }
}
```

**After (v3):**
```json
{
  "version": 3,
  "days": {
    "2026-12-06": {
      "log": [
        {
          "id": "earlier-2026-12-06",
          "time": "2026-12-06T00:00:00",
          "label": "Earlier",
          "protein": 112, "carbs": 180, "fat": 61, "alcohol": 0
        },
        {
          "id": "550e8400-...",
          "time": "2026-12-06T18:30:00",
          "label": "Chicken bowl",
          "protein": 40, "carbs": 55, "fat": 12, "alcohol": 0
        }
      ]
    }
  },
  "saved": [...],
  "goals": { "protein": 150, "carbs": 200, "fat": 55 }
}
```

### `loadState` pseudocode (new)

```
function loadState(store = localStorage): AppState
  try:
    raw = store.getItem("macro-tracker:state:v3")
    if raw is not null:
      parsed = JSON.parse(raw)
      if isRecord(parsed):
        return coerceStateV3(parsed)
      else:
        store.setItem("macro-tracker:state:v3:corrupt", raw)
        // fall through to v2 migration
    
    rawV2 = store.getItem("macro-tracker:state:v2")
    if rawV2 is not null:
      parsedV2 = JSON.parse(rawV2)  // may throw → catch returns emptyState
      migrated = migrateV2(parsedV2)
      saveState(migrated, store)  // writes v3 key
      return migrated
    
    rawV1 = store.getItem("macro-tracker:entries:v1")
    if rawV1 is not null:
      migrated = migrateV1(JSON.parse(rawV1))  // existing function, returns v2 shape
      // then lift that to v3 via migrateV2
      migratedV3 = migrateV2(migrated)
      saveState(migratedV3, store)
      return migratedV3
    
    return emptyState()
  catch:
    return emptyState()
```

### `coerceStateV3(raw: unknown): AppState`

Validates and sanitises the new shape. Never throws.

```typescript
export function coerceStateV3(value: unknown): AppState {
  if (typeof value !== "object" || value === null) return emptyState();
  const src = value as Record<string, unknown>;
  const state = emptyState();

  const days = src["days"];
  if (typeof days === "object" && days !== null) {
    for (const [date, dayRaw] of Object.entries(days as Record<string, unknown>)) {
      if (!isDayKey(date)) continue;
      if (typeof dayRaw !== "object" || dayRaw === null) continue;
      const daySrc = dayRaw as Record<string, unknown>;
      const rawLog = daySrc["log"];
      const entries: LogEntry[] = [];
      if (Array.isArray(rawLog)) {
        rawLog.forEach((item) => {
          const e = sanitizeLogEntry(item);
          if (e) entries.push(e);
        });
      }
      state.days[date] = { log: entries };
    }
  }

  // saved and goals — same as coerceState
  // ...
  return state;
}

function sanitizeLogEntry(raw: unknown): LogEntry | null {
  if (typeof raw !== "object" || raw === null) return null;
  const src = raw as Record<string, unknown>;
  const id = typeof src["id"] === "string" && src["id"] !== "" ? src["id"] : null;
  if (id === null) return null;
  const time = typeof src["time"] === "string" ? src["time"] : "";
  const label = sanitizeName(src["label"]) || "Unknown";
  return {
    id,
    time: time || "1970-01-01T00:00:00",
    label,
    protein: sanitizeGrams(src["protein"]),
    carbs: sanitizeGrams(src["carbs"]),
    fat: sanitizeGrams(src["fat"]),
    alcohol: sanitizeGrams(src["alcohol"]),
  };
}
```

### Storage key constants in `src/storage.ts`

```typescript
export const V1_KEY = "macro-tracker:entries:v1";       // unchanged
export const V2_KEY = "macro-tracker:state:v2";          // was STATE_KEY — rename
export const STATE_KEY = "macro-tracker:state:v3";       // new
export const CORRUPT_KEY = "macro-tracker:state:v3:corrupt";  // was v2:corrupt
```

**Breaking change**: `STATE_KEY` is re-exported as `"macro-tracker:state:v3"`. The storage
test currently asserts `STATE_KEY === "macro-tracker:state:v2"`. That test must be updated.

---

## 5. Full element-id contract (new and changed elements)

### Added IDs

| ID | Element | Content / role |
|----|---------|---------------|
| `goal-kcal-slider` | `<input type="range" min="0" max="5000" step="50">` | Calorie goal slider |
| `goal-protein-slider` | `<input type="range" min="0" max="500" step="5">` | Protein goal slider |
| `goal-carbs-slider` | `<input type="range" min="0" max="500" step="5">` | Carbs goal slider |
| `goal-fat-slider` | `<input type="range" min="0" max="250" step="5">` | Fat goal slider |
| `add-form` | `<form novalidate>` | Unified Add form |
| `drink-fill` | `<button type="button">` | Pre-fills alcohol field with 14 |
| `today-log` | `<ul>` | Today's log entries, newest first |
| `today-log-empty` | `<p>` | Shown when log is empty |
| `today-log-section` | `<section>` | Wraps log heading + list |
| `today-status` | `<p aria-live="polite">` | Confirmation/status for Today page |

### Removed IDs

| ID | Reason |
|----|--------|
| `protein-add`, `carbs-add`, `fat-add`, `alcohol-add` | Task 5: replaced by unified form |
| `protein-sub`, `carbs-sub`, `fat-sub`, `alcohol-sub` | Task 5: subtract by removing log entries |
| `drink-add` | Task 5: replaced by `drink-fill` hint + unified form |
| `goal-kcal-add`, `goal-kcal-sub` | Task 2: replaced by slider |
| `goal-protein-add`, `goal-protein-sub` | Task 2: replaced by slider |
| `goal-carbs-add`, `goal-carbs-sub` | Task 2: replaced by slider |
| `goal-fat-add`, `goal-fat-sub` | Task 2: replaced by slider |

### Unchanged IDs (kept, potentially different surrounding HTML)

`kcal`, `kcal-bar`, `kcal-goal`, `kcal-note`, `protein-value`, `carbs-value`, `fat-value`,
`alcohol-value`, `protein-bar`, `carbs-bar`, `fat-bar`, `protein-goal`, `carbs-goal`,
`fat-goal`, `protein-note`, `carbs-note`, `fat-note`, `protein-amount`, `carbs-amount`,
`fat-amount`, `alcohol-amount`, `adjust-error`, `add-status`, `goal-kcal`, `goal-protein`,
`goal-carbs`, `goal-fat`, `goals-error`, `goals-status`, `goals-hint`, `goals-form`,
`saved-list`, `saved-empty`, `saved-form`, `saved-error`, `saved-heading`, `saved-new`,
`foods-status`, `tabbar`, `tab-today`, `tab-add`, `tab-foods`, `tab-goals`,
`page-today`, `page-add`, `page-foods`, `page-goals`, `today-heading`, `add-heading`,
`goals-heading`.

### Log entry list items

Each `<li>` in `#today-log` has:
- `<span class="log-time">` — formatted time, e.g. "6:30 PM"
- `<span class="log-label">` — entry label
- `<span class="log-macros">` — compact macro summary + kcal
- `<button class="remove" type="button" aria-label="Remove ${label} at ${time}">` — remove button

No fixed `id` on individual list items (they are created dynamically).

---

## 6. File-by-file implementation plan

### `src/macros.ts`

**Changes:**
1. Bump `STATE_VERSION` from `2` to `3`.
2. Add `LogEntry` interface.
3. Add `DayData` interface.
4. Update `AppState.days` type from `Record<string, DayTotals>` to `Record<string, DayData>`.
5. Add `emptyDayData()`.
6. Add `sumLog(entries: LogEntry[]): DayTotals`.
7. Add `dayDataFor(state, date): DayData` (replacement for `dayFor`).
8. Add `dayTotalsFor(state, date): DayTotals` (derived from sumLog).
9. Add `setDayData(state, date, data): AppState` (replacement for `setDay`).
10. Add `addLogEntry(state, date, entry): AppState`.
11. Add `removeLogEntry(state, date, id): AppState`.
12. Add `localISOTime(now?): string`.
13. Add `formatLogTime(isoLocal): string`.
14. Add `setMacroGoalAnchored(goals, key, grams): Goals` — the new macro-anchored rebalancing.
15. Add `migrateV2(raw: unknown): AppState` — v2 DayTotals map to v3 DayData map.
16. Update `coerceState` → rename to `coerceStateV3`, validate new shape.
17. Update `emptyState()` to return `version: 3`.
18. Keep `sanitizeDay` (used by migrateV2 and coerceStateV3).
19. Add `sanitizeLogEntry(raw): LogEntry | null`.
20. Add `addedAmountsText(entry, day): string` — confirmation for unified form.
21. Add `removedEntryText(label, day): string` — confirmation for log remove.
22. Keep `dayFor` and `setDay` for now? **Decision: remove them**, update tests. They are
    only used in `main.ts` and tests. The function names `dayFor`/`setDay` will be replaced
    by `dayTotalsFor`/`setDayData` in all callers.

**Keep (unchanged):** all existing constants, `round1`, `localDay`, `isDayKey`, `emptyDay`,
`emptyGoals`, `sanitizeGrams`, `calories`, `adjust`, `addItem`, `progressFor`, `macroProgress`,
`parseGrams`, `stepCommand`, `formatGrams`, `goalText`, `remainderText`, `barLabel`,
`amountsText`, `addedFoodText`, `savedFoodText`, `deletedFoodText`, `adjustedText`,
`goalsSavedText`, `goalCalories`, `normalizeGoals`, `goalShares`, `splitCalories`,
`setMacroGoal`, `setCalorieGoal`, `stepMacroGoal`, `stepCalorieGoal`, `parseCalories`,
`calorieProgress`, `migrateV1`, `AMOUNT_KEYS`, `MACRO_KEYS`.

### `src/storage.ts`

**Changes:**
1. Rename `STATE_KEY` from `"macro-tracker:state:v2"` to `"macro-tracker:state:v3"`.
2. Add `V2_KEY = "macro-tracker:state:v2"` (read-only backup).
3. Update `CORRUPT_KEY` to `"macro-tracker:state:v3:corrupt"`.
4. Update `loadState` to try v3 → v2 → v1 migration chain.
5. Update import: `coerceState` → `coerceStateV3`, `migrateV1` kept, add `migrateV2`.

### `src/main.ts`

**Changes (by task):**

**Task 1 (macro-anchored rebalancing):**
- In the macro goal `change` event handler, replace `setMacroGoal(state.goals, key, grams)`
  with `setMacroGoalAnchored(state.goals, key, grams)`.
- Import `setMacroGoalAnchored`.
- Remove import of `setMacroGoal` (no longer needed in main.ts, still in macros.ts).

**Task 2 (sliders):**
- Remove all `goal-${k}-add`/`goal-${k}-sub` and `goal-kcal-add`/`goal-kcal-sub` lookups and listeners.
- Remove import of `stepMacroGoal`, `stepCalorieGoal`.
- Add slider element lookups: `goal-kcal-slider`, `goal-protein-slider`, `goal-carbs-slider`, `goal-fat-slider`.
- Add slider `input` event listeners: kcal slider → `setCalorieGoal`; macro sliders → `setMacroGoalAnchored`.
- Update `renderGoals()` to also write slider values.
- Update `writeGoalField` to also cover sliders (or add a separate `writeGoalSlider` helper).

**Task 3 (calorie display in foods):**
- In `savedRow()`, add a `<span class="item-kcal">` with `calories(item)` kcal.
- Import `calories` is already imported.

**Task 4 (log):**
- Remove `commit(change)` function.
- Add `commitAdd(entry)` and `commitRemove(id)` functions.
- Update all callers (Foods add button, drink button, Add form).
- Add `renderLog()` function.
- Add `logRow(entry)` function.
- Add `today-status` element lookup and use it for remove confirmations.
- Add `today-log`, `today-log-empty` element lookups.
- Update `renderTotals()`: use `dayTotalsFor(state, today)` instead of `dayFor(state, today)`.
- Remove `dayFor`, `setDay` imports; add `dayDataFor`, `dayTotalsFor`, `addLogEntry`, `removeLogEntry`, `localISOTime`, `formatLogTime`.
- Add `removedEntryText` import.
- Update `checkDayRollover()` and `showRoute()` to also call `renderLog()`.
- Update `commitGoals` — still uses `dayTotalsFor` for the bar rendering.

**Task 5 (unified Add form):**
- Remove `applyStep` function.
- Remove all 8 `${k}-add`/`${k}-sub` button event listeners.
- Remove `drink-add` button listener.
- Remove imports: `stepCommand`, `STANDARD_DRINK_GRAMS`, `adjust`.
- Add `add-form` and `drink-fill` element lookups.
- Add `add-form` submit handler.
- Add `drink-fill` click handler (fills alcohol field).
- Import `addedAmountsText`, `localISOTime`, `LogEntry`.
- Update status message: use `addedAmountsText` or compose from `amountsText`.

**Still banned in `main.ts`**: `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `history`, `chart`, `calendar`.

### `index.html`

**Changes:**
1. **Add page**: Replace four `.adjust-row` divs + `#drink-add` button with single `<form id="add-form">` containing four labelled inputs (`id="${k}-amount"`) + submit button + `#drink-fill` button + `#adjust-error` + `#add-status`.
2. **Foods page**: No HTML change (calorie is added in JS via `savedRow()`).
3. **Goals page**: 
   - Remove `goal-{key}-sub` and `goal-{key}-add` buttons from each `.goal-row`.
   - Change `.goal-row` grid to 3 columns.
   - Add slider `<input type="range" id="goal-{key}-slider">` after each goal-row.
4. **Today page**: Add `#today-log-section` with `#today-log` and `#today-log-empty` below `.bars`. Remove `aria-live="polite"` from `.bars` div. Add `<p class="status" id="today-status" aria-live="polite">` as the Today page's single live region.
5. Remove the `<!-- Plain links, not role="tablist" -->` comment? No — the comment doesn't contain `role="tablist"`, it says `not the ARIA tabs pattern` or similar. Check: current HTML has `<!-- Plain links, not the ARIA tabs pattern: the hash is the state... -->`. The markup test checks `not.toContain('role="tablist"')`. The comment text does not contain `role="tablist"` — it's safe.

**`inputmode="decimal"` count**: Current is 11 (4 amount inputs + 4 saved-form inputs + 3 goal macro inputs). After task 5: Add page keeps 4 inputs with `inputmode="decimal"` = same. Count stays 11. ✓

### `src/style.css`

**New rules needed:**

```css
/* Goal page sliders */
.goal-slider {
  grid-column: 1 / -1;
  width: 100%;
  height: 2.75rem;
  cursor: pointer;
  accent-color: var(--accent);
}

/* Log section on Today page */
.log-heading {
  font-size: 1rem;
  font-weight: 600;
  margin: 1rem 0 0.5rem;
  color: var(--muted);
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.log-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 0.3rem;
}

.log-entry {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem;
  background: var(--card);
  border-radius: 0.6rem;
  padding: 0.4rem 0.5rem 0.4rem 0.75rem;
  font-size: 0.85rem;
}

.log-time {
  color: var(--muted);
  font-variant-numeric: tabular-nums;
  flex: 0 0 auto;
}

.log-label {
  font-weight: 600;
  flex: 1 1 auto;
  min-width: 0;
  overflow-wrap: anywhere;
}

.log-macros {
  color: var(--muted);
  font-variant-numeric: tabular-nums;
  flex: 0 1 auto;
}

/* Calorie display in saved food rows */
.saved .item-kcal {
  flex: 0 0 auto;
  font-size: 0.85rem;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}
```

**Updated goal-row rule** (3 columns instead of 5):
```css
.goal-row {
  display: grid;
  grid-template-columns: 4.5rem 1fr auto;
  align-items: center;
  gap: 0.4rem;
}
```

**Drink hint style** (small inline hint):
```css
.drink-hint {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  font-size: 0.8rem;
  color: var(--muted);
  margin-top: 0.25rem;
}

.hint-btn {
  font-size: 0.8rem;
  padding: 0.2rem 0.5rem;
  min-height: 1.75rem;
}
```

**Vertical budget re-check for Today page** (Safari tab, 375×667, ≈568px, 53px tab bar → 515px):
- h1: ~36px
- .bars (4 bar-rows): each ~86px → 4 × 86 = 344px + gap 4 × 9.6 = 38px = 382px total
- alcohol-line: ~20px
- today-status: 0px (empty)
- Log section heading: ~32px
- Log list (empty): 0px + empty message ~20px
- With a few entries: each log-entry ~44px
- Total without entries: 36 + 382 + 20 + 32 + 20 = 490px < 515px ✓
- With 3 log entries: 490 - 20 + 3×44 = 602px → scrollable. That is acceptable per spec
  ("each section fits a 375x667 viewport...in the common case").

**Vertical budget re-check for Goals page** (3-column grid + sliders):
- h1: ~36px + 12px margin = 48px
- 4 goal rows: each = number-row (~44px) + slider (~44px) + gap = ~97px
- 4 × 97px = 388px
- error: 0px; goals-status: 0px (empty); hint: ~40px
- Total: 48 + 388 + 40 = 476px < 515px ✓

### `tests/macros.test.ts`

**Tests to REMOVE:**
- All `setMacroGoal` tests that test the old "set one macro, leave others alone" behaviour
  when that behaviour changes. Actually, `setMacroGoal` itself is NOT removed — it still
  exists and is used internally. Its tests stay. Only `setMacroGoalAnchored` is new.

- Tests for `dayFor` and `setDay` ("daily rollover" suite): these must be rewritten to use
  `dayTotalsFor`, `setDayData`, and LogEntry creation. The logic being tested (new day = zeros,
  old day unchanged, day key set at write time) is the same — just the API changes.

- The test `"reads back the number that an Add-page tap changed"` for `adjustedText` with a
  "per-key" argument may still apply — `adjustedText` is not removed.

**Tests to ADD:**
- `sumLog`: empty → emptyDay; one entry; multiple entries; floor at 0
- `dayDataFor`: unknown date → emptyDayData; known date → returns data
- `dayTotalsFor`: delegates to sumLog correctly
- `addLogEntry`: immutable; appends to log; correct date bucket
- `removeLogEntry`: immutable; removes by id; non-existent id is no-op
- `localISOTime(new Date(2026, 11, 6, 18, 30, 0))` → `"2026-12-06T18:30:00"`
- `formatLogTime("2026-12-06T18:30:00")` → `"6:30 PM"`
- `setMacroGoalAnchored`: main scenarios (see section 3), edge cases (both others at 0, target=0, edited > calorie goal), immutability
- `migrateV2`: v2 day → single "Earlier" entry; empty v2 day skipped; goals/saved copied; non-array/non-object input → emptyState
- `coerceStateV3`: valid v3 round-trips; drops bad log entries; missing time defaults; version field irrelevant (coerce is total)
- `addedAmountsText`: shows only non-zero macros; always shows kcal
- `removedEntryText`: format correct

**Tests to UPDATE:**
- "daily rollover" suite: rewrite using `setDayData`/`dayTotalsFor`/`dayDataFor` instead of `setDay`/`dayFor`
- `coerceState` tests: rename to `coerceStateV3`, update expected shape
- `migrateV1` tests: result is now v3 shape (days contain DayData, not DayTotals). Specifically:
  `state.days["2026-12-06"]` is now `{ log: [{ id: "earlier-...", label: "Earlier", ... }] }`
  not `{ protein: 16, carbs: 46, fat: 11, alcohol: 0 }`.
  Actually — `migrateV1` is called then its result passed to `migrateV2`. So the migration
  chain `migrateV1 → migrateV2` produces the v3 shape. OR: `migrateV1` is updated to directly
  produce v3 shape.

  **Simpler option**: Update `migrateV1` to output v3 shape directly (DayData with log entries).
  This avoids a two-step migration. The "Earlier" entry for a v1-migrated day would have
  `id: "earlier-${date}"`, `time: "${date}T00:00:00"`, `label: "Earlier"`.

  **Alternative**: Keep `migrateV1` returning v2 shape (DayTotals), then `loadState` calls
  `migrateV2` on the result to get v3. This is cleaner separation.

  **Decision**: Keep `migrateV1` returning the existing shape but update it to return a v3-shaped
  AppState. The simplest: make `migrateV1` produce v3 by using `DayData`. Update all callers.
  The existing test assertions like `state.days["2026-12-06"]` will need to access
  `state.days["2026-12-06"].log` or use `sumLog`.

  The existing 7 `migrateV1` tests in `macros.test.ts` check day totals by accessing
  `state.days["2026-12-06"]` as a `DayTotals`. These need to be updated to call
  `sumLog(state.days["2026-12-06"].log)` or `dayTotalsFor(state, "2026-12-06")`.

### `tests/storage.test.ts`

**Tests to UPDATE:**
- `STATE_KEY === "macro-tracker:state:v2"` → `STATE_KEY === "macro-tracker:state:v3"`
- v1 migration tests: `state.days["2026-12-06"]` now contains `{ log: [...] }` not plain DayTotals;
  update assertions to use `dayTotalsFor` or `sumLog`.
- "persists the migrated state under the v2 key" → "persists the migrated state under the v3 key"

**Tests to ADD:**
- v2 migration: v2 key present → migrated to v3, v2 key kept as backup (not deleted)
- v2 + v1 both present: v2 takes priority, no double-counting
- v3 + v2 + v1: v3 wins, nothing doubled
- corrupt v3: → parked under `macro-tracker:state:v3:corrupt`, v2 migration runs

### `tests/markup.test.ts`

**REQUIRED_IDS changes:**
- Remove: `drink-add`, `protein-add`, `carbs-add`, `fat-add`, `alcohol-add`, `protein-sub`, `carbs-sub`, `fat-sub`, `alcohol-sub`, `goal-kcal-add`, `goal-kcal-sub`, `goal-protein-add`, `goal-protein-sub`, `goal-carbs-add`, `goal-carbs-sub`, `goal-fat-add`, `goal-fat-sub` (17 ids removed)
- Add: `add-form`, `drink-fill`, `goal-kcal-slider`, `goal-protein-slider`, `goal-carbs-slider`, `goal-fat-slider`, `today-log`, `today-log-empty`, `today-status` (9 ids added)

**Tests to REMOVE:**
- "has no alcohol goal input" test checks `goals-form` for no `alcohol` — keep this.
- "offers a +/- pair for all four values" — replace with slider test.
- "names the step size in each button's label" — replace with slider aria-label test.
- Markup test for `goal-${k}-add` etc. in REQUIRED_IDS handles this.

**Tests to ADD:**
- Assert four sliders are present with correct `type="range"` and correct `min`/`max`/`step` values.
- Assert `add-form` exists and has `novalidate`.
- Assert `drink-fill` button exists.
- Assert `today-log` and `today-log-empty` exist.
- Assert `today-status` has `aria-live="polite"`.
- Assert exactly one `aria-live="polite"` per page section (update count from 4 to 5 — Today now has `today-status`; the bars div loses its `aria-live`). **Wait**: the total live region count test: `count(html, "aria-live=") === 4`. With `today-status` added and `aria-live` removed from `.bars`, it stays at 4. ✓

**Tests to UPDATE:**
- "applies no hidden default step to an empty amount field": asserts `mainSrc` contains `"Enter grams first."`. With the unified form, the behaviour changes: empty fields count as 0, and "at least one > 0" is required. The new error is "Enter at least one value greater than 0." The old `stepCommand` path (empty → "Enter grams first.") no longer exists in Add page. The test must be updated or removed.
- `count(html, 'inputmode="decimal"')` test: currently asserts 11. The Add page has 4 inputs (unchanged), saved-form has 4 (unchanged), goals has 3 (unchanged) = 11. ✓ No change needed.
- `mainSrc` test "writes a confirmation from every successful action": needs to include `addedAmountsText` or similar; remove assertion about `addStatus.textContent = adjustedText(`.

### `tests/pwa.test.ts`

**Tests to UPDATE:**
- `count(html, 'inputmode="decimal"')`: stays 11 ✓
- The CSS `goal-row` grid test: `grid-template-columns: 4.5rem 1fr auto auto auto` → `4.5rem 1fr auto` after removing +/- buttons.

---

## 7. Test plan summary

### New test cases to add

**`tests/macros.test.ts`** — new `describe` blocks:

```
describe("sumLog")
  - empty array → emptyDay
  - single entry → that entry's values as DayTotals
  - multiple entries → sum, floor at 0
  - non-finite values in entries → sanitized

describe("LogEntry CRUD")
  - dayDataFor: unknown date → emptyDayData
  - dayTotalsFor: delegates to sumLog
  - addLogEntry: immutable; appends; correct date
  - removeLogEntry: immutable; removes; noop for missing id

describe("localISOTime and formatLogTime")
  - localISOTime(new Date(2026, 11, 6, 18, 30, 0)) → "2026-12-06T18:30:00"
  - formatLogTime("2026-12-06T18:30:00") → "6:30 PM"
  - formatLogTime("2026-12-06T00:00:00") → "12:00 AM"
  - formatLogTime("2026-12-06T12:00:00") → "12:00 PM"
  - formatLogTime("2026-12-06T23:59:00") → "11:59 PM"

describe("setMacroGoalAnchored")
  - basic rebalancing: edit protein up, calorie goal fixed, others rebalanced proportionally
  - other two at 0, calorie goal > 0: edited macro capped at floor(goal/kcal)
  - both others at 0, edited at 0: returns all zeros (calorie goal was 0)
  - targetKcal === 0: behaves like setMacroGoal (no rebalancing)
  - edited macro set to 0: others absorb the full calorie target proportionally
  - immutability: input not mutated
  - rounding: goalCalories(result) within reasonable tolerance of goalCalories(input)
  - all values are non-negative whole grams

describe("migrateV2")
  - v2 day with nonzero totals → DayData with one "Earlier" LogEntry
  - v2 day with all-zero totals → skipped (empty days)
  - goals and saved carry over
  - non-object input → emptyState()
  - bad day keys dropped

describe("coerceStateV3")
  - valid v3 round-trips
  - drops bad log entries (missing id, etc.)
  - bad day keys dropped
  - saved and goals coerced same as before

describe("addedAmountsText")
  - only non-zero macros listed
  - always shows today's kcal

describe("removedEntryText")
  - correct format
```

**`tests/storage.test.ts`** — new cases:

```
describe("loadState v2 migration")
  - v2 key present, no v3 → migrated to v3, v2 key untouched
  - v2 + v1 both present → v2 wins, v1 untouched
  - v3 + v2: v3 wins

describe("corrupt v3")
  - corrupt v3 → parked under v3:corrupt key, v2 fallback runs
```

**`tests/markup.test.ts`** — new cases:

```
describe("Goals page sliders")
  - four sliders present with correct type/min/max/step

describe("unified Add form")
  - add-form with novalidate
  - drink-fill button
  - no -add/-sub buttons on Add page

describe("Today log section")
  - today-log, today-log-empty, today-status present
```

### Tests to remove or update

| Test | Action |
|------|--------|
| `markup.test.ts`: `REQUIRED_IDS` includes `protein-add` etc. | Remove 17 old ids, add 9 new ids |
| `markup.test.ts`: "applies no hidden default step" / "Enter grams first." | Update: new Add form has different validation |
| `markup.test.ts`: "offers a +/- pair for all four values" | Replace with slider check |
| `markup.test.ts`: "names the step size in each button's label" | Replace with slider label check |
| `markup.test.ts`: confirmation "addStatus.textContent = adjustedText(" | Update to `addedAmountsText` or new function name |
| `markup.test.ts`: goal-row CSS grid test | Update from 5-column to 3-column |
| `macros.test.ts`: "daily rollover" suite | Rewrite using new API (`setDayData`/`dayTotalsFor`) |
| `macros.test.ts`: `migrateV1` assertions on `state.days["date"]` | Update to use `sumLog(state.days["date"].log)` |
| `macros.test.ts`: `coerceState` suite | Rename to `coerceStateV3`, update shape |
| `storage.test.ts`: `STATE_KEY === "macro-tracker:state:v2"` | Update to v3 |
| `storage.test.ts`: v1 migration day assertions | Update to use `dayTotalsFor` |

---

## 8. Acceptance criteria

### AC1 — Macro-anchored rebalancing
With goals protein 150, carbs 200, fat 67 (calorie goal = 2003 kcal): change protein goal to 200.
The calorie goal displayed stays at or very near 2003 kcal (within ±11 kcal due to rounding).
Carbs and fat decrease to absorb the freed 200 kcal, proportionally. All three macro goals are
whole positive numbers. No macro goes negative.

### AC2 — Rebalancing cap (both others at 0)
With goals protein 150, carbs 0, fat 0 (calorie goal = 600 kcal): change protein goal to 300.
Since no other macros exist to give up calories, protein is capped at floor(600/4) = 150.
No error shown; goal silently stays at 150.

### AC3 — Calorie goal unchanged on macro edit
Confirm AC1: after editing one macro, the calorie goal field shows the same number (or within
±11 kcal) as before the edit. The calorie goal field updates to reflect `goalCalories(result)`.

### AC4 — Sliders present and functional
On the Goals page: four sliders visible. Dragging the protein slider to 100 g updates the
protein number field to "100" live. Typing 200 in the protein field (and blurring/Enter)
moves the protein slider to 200. Calorie slider range is 0–5000, protein/carbs 0–500, fat 0–250.

### AC5 — Foods page calorie display
Save a food "Test" with P=40, C=55, F=12, alcohol=0. Its row shows "488 kcal" (40×4+55×4+12×9).
Save another with P=0, C=0, F=0, alcohol=14. Its row shows "98 kcal".

### AC6 — Today's log: entries recorded
Add a "Manual" entry with P=30, C=50, F=10 on the Add page. The Today page log section shows
one entry labelled "Manual" with the time, macro summary, and kcal. The Today numbers reflect
the entry (protein-value = 30, etc.).

### AC7 — Today's log: remove entry
With two log entries on Today, click Remove on the first one. The entry disappears from the
log. The Today numbers decrease by that entry's amounts (floored at 0). A confirmation is shown.

### AC8 — Today's log: totals = sum of log
With three entries {P10,C20,F5}, {P15,C30,F8}, {P5,C10,F2}: protein-value shows 30, carbs-value 60, fat-value 15. Remove the second entry: protein-value shows 15, carbs-value 30, fat-value 7.

### AC9 — Migration: v2 state has an "Earlier" entry
With `macro-tracker:state:v2` set to a day with P=112, C=180, F=61 and no v3 key, reload:
`macro-tracker:state:v3` is written with that day having one log entry labelled "Earlier"
with those gram values. `macro-tracker:state:v2` is still present and unmodified.
Reloading again does not add a second "Earlier" entry.

### AC10 — Migration: v1 entries become "Earlier"
With only `macro-tracker:entries:v1` (two entries today, one yesterday), reload: today's
log has one "Earlier" entry with summed macros; yesterday has one "Earlier" entry.
The v1 key is untouched.

### AC11 — Unified Add form: at least one value
On the Add page form with all fields empty, clicking Add shows an error. With only alcohol=14
filled, clicking Add succeeds, creates a log entry "Manual", and updates totals.

### AC12 — Drink hint: quick-fill
Clicking the "Fill" button next to Alcohol sets the alcohol field to "14". Clicking Add then
creates a log entry with alcohol=14.

### AC13 — No subtract buttons
The Add page has no Subtract buttons, no "−" button for any macro. Decreasing is done by removing log entries.

### AC14 — `npm run build` and `npm test` both pass
All tests (updated suite) pass. Build is clean.

---

## 9. Risks

### Data risks
- **Double-counting via migration re-run**: mitigated by "v3 exists → never migrate". The
  "Earlier" entry has a deterministic id (`earlier-${date}`), so even if `migrateV2` ran twice
  on the same day bucket, the coerce function would see duplicate ids — but `addLogEntry` appends,
  it does not deduplicate. Guard: `loadState` only calls migration when v3 is absent.
- **v2 key read but not written**: the v2 key must be left in place after migration (same contract
  as v1 key). `saveState` only writes v3 key. `loadState` only reads v2 key (never writes or removes).
- **Large log lists**: an unbounded log means days with many entries grow in storage. At ~100 bytes/entry,
  1000 entries is 100KB — well within the 5MB localStorage quota. No pruning needed.
- **Corrupt state loses log entries**: mitigated by `coerceStateV3` being total (bad entries dropped
  individually, not all-or-nothing) and by the `v3:corrupt` parking.

### Security
- Log entry labels come from user input (food names from Foods page, "Manual" for Add page).
  All rendering uses `textContent`, never `innerHTML`. The `sanitizeLogEntry` function trims
  the label via `sanitizeName` (max 80 chars). ✓
- No new network calls, no new secrets.

### UX / accessibility
- **Today page length**: with many log entries, Today page will scroll. This is acceptable per
  spec ("Foods list may scroll when long"). The bars section is above the fold, so today's numbers
  are always immediately visible. Consider a `max-height` on the log section with `overflow-y: auto`
  to keep bars visible — but this may trap keyboard users. Leave it scrollable naturally.
- **Focus after log entry remove**: after removing a log entry, focus falls to `<body>` unless
  we move it. Use same `focusAfterDelete` pattern: move to next Remove button or to log heading.
- **Slider accessibility**: range inputs must have visible labels. `aria-label` on the slider is
  sufficient; the number field it controls provides additional context.
- **Slider dragging updates live**: `input` event fires on every step, calling `commitGoals`
  each time. This writes to localStorage on each drag step — typically tens of writes per drag.
  This is fine at this scale but worth noting. Use `input` for live sync, not `change`.
- **Goals page with sliders — keyboard**: range inputs support arrow keys natively. The number
  field and slider together give two ways to edit each goal. Removing +/- buttons is intentional
  (task 2 says "Remove separate +/- step buttons if present so page still fits").
- **New Add form vs. old per-row**: the old layout showed "X g today" next to each field via
  `.adjust-now` spans. These informed the user of the current total while typing. Without them,
  the user must navigate to Today to see current totals. The `.adjust-now` spans can be retained
  in the new form by keeping the data-key pattern — `renderTotals()` already updates them.
- **Rebalancing surprise**: editing one macro changes two others. Users who set goals independently
  will find their carb/fat goals changed when they edit protein. This is the specified behaviour
  but should be communicated via the existing hint text. Consider updating `goals-hint` to mention
  the rebalancing. Keep hint under 200 chars (pwa.test.ts assertion).

### Test risks
- The `markup.test.ts` banned-string checks (`history`, `chart`, `calendar`) apply to `src/main.ts`
  as raw text. Comments mentioning these strings would fail. Do not describe the new log section
  as a "history" in comments.
- The `"repaints only the numbers on a write, so saved-row buttons keep focus"` test checks that
  `commit()`'s body calls `renderTotals()` but NOT `renderSaved()`. After the refactor, `commitAdd`
  calls `renderTotals()` and `renderLog()`. The test must be updated to check `commitAdd` instead.
- The `"reads the local day inside commit instead of a cached value"` test must be updated to find
  `localDay()` inside `commitAdd` rather than `commit`.

### Build / SW risk
- The service worker precache list is auto-generated from `vite.config.ts`'s `generateBundle`.
  No new asset files are added by these changes (no new images, no new CSS files). The existing
  `index.html` and the two hashed assets will update their content hashes, bumping the cache
  version automatically. No manual SW edit needed.

---

## 10. Open questions and defaults chosen

1. **Should `setMacroGoalAnchored` or `setMacroGoal` be called by the slider?** `setMacroGoalAnchored`. The slider changes one macro; the calorie goal should stay fixed.

2. **What label for unified Add entries?** `"Manual"`. Simple, honest, distinguishable from food names.

3. **Should drink-fill submit the form or just fill the field?** Fill only. The user confirms with the Add button, consistent with other fields.

4. **Should `migrateV1` produce v3 shape directly or v2 then migrateV2?** Two-step: `migrateV1` produces v2-compatible `days: Record<string, DayTotals>`, then `loadState` calls `migrateV2` on that result. This keeps `migrateV1` testable in isolation with its current v2-ish shape, and `migrateV2` is separately testable. The slight duplication is worth the simpler test surface.

5. **Should past days' "Earlier" entries show the actual date in their label?** No — the label "Earlier" is intentional. The `time` field encodes the date for any programmatic use. The UI shows no history, so the date is redundant.

6. **What if the Today page log becomes very long?** Natural scroll is fine. No max-height or pagination needed at this scale.

7. **Should the foods page calorie display use `calories(item)` from `src/macros.ts`?** Yes — `calories` accepts any object with `protein/carbs/fat/alcohol` fields. `SavedItem` has all four. No new function needed.

8. **Should `today-status` use the existing `.bars` live region, or be separate?** Separate `<p id="today-status" aria-live="polite">` with `.bars` losing its `aria-live`. The bars are visual; the status paragraph gives screen readers the confirmation text. This keeps the total live-region count at 4 (one per page).

9. **Should the log section heading be `<h2>` or visually styled as a label?** `<h2>` for semantics, styled with small uppercase text (`.log-heading` class). The page heading `today-heading` is already `h1`.

10. **Can `coerceStateV3` reuse `coerceState` logic for saved/goals?** Yes — extract the saved/goals coercion into private helpers shared by both coerce functions, or just duplicate the small sections. Duplication is simpler since the functions are private and short.
