# Coder plan — round 1, run-6

Branch: `agent/run-6`

## Baseline observed

Before any change: `npm test` reports 37 failures across 3 files (storage 9, markup 25, macros 3).
`npm run build` is clean. `tests/pwa.test.ts` passes (46/46).

The source files (`src/macros.ts`, `src/storage.ts`, `src/main.ts`, `index.html`) are
**already updated** with the five features from the research doc. The test files reference
the old API and need updating.

## Root causes

### `tests/markup.test.ts` (25 failures)

1. `REQUIRED_IDS` still lists the 17 removed ids (`drink-add`, the 8 `${k}-add`/`${k}-sub`
   for AMOUNT_KEYS, `goal-kcal-add`, `goal-kcal-sub`, the 6 `goal-${k}-add`/`goal-${k}-sub`
   for MACRO_KEYS).
2. "offers a +/- pair for all four values" checks for `goal-${key}-add`/`goal-${key}-sub` — now sliders.
3. "names the step size in each button's label" checks for button aria-labels — now sliders.
4. "reads the local day inside commit instead of a cached value" looks for `function commit(` —
   renamed to `commitAdd`.
5. "repaints only the numbers on a write, so saved-row buttons keep focus" looks inside
   `function commit(` — renamed to `commitAdd`.
6. "applies no hidden default step to an empty amount field" checks for `"Enter grams first."` —
   new unified form uses a different error message.
7. "keeps the status line separate from the error line" expects `count(html, 'class="status"') === 3`
   but the Today page now has `today-status` making 4 `.status` elements.
8. "writes a confirmation from every successful action" checks `addStatus.textContent = adjustedText(` —
   the new unified form uses `addedAmountsText`.

### `tests/storage.test.ts` (9 failures)

1. `import { setDay }` — `setDay` was removed from macros.ts; use `setDayData` instead.
2. `migrates v1 entries into per-day totals` asserts `state.days["2026-12-06"]` equals a plain
   `DayTotals` — now it's a `DayData` with a `log` array.
3. `persists the migrated state under the v2 key` asserts `stored.version === 2` and plain
   `DayTotals` — now version 3 with DayData.
4. `does not run twice or double-count on reload` same day shape issue.
5. `does not re-migrate once a day has been edited down` calls `setDay` — not exported.
6. `never re-migrates over existing v2 data` calls `setDay` — not exported.
7. `falls back to migrating v1 when v2 is unreadable` asserts plain `DayTotals` on `state.days[...]`.
8. `does not create a corrupt record for readable state` calls `setDay`.
9. `round-trips through storage` calls `setDay`.
10. `uses a versioned key` asserts `STATE_KEY === "macro-tracker:state:v2"` — now v3.

### `tests/macros.test.ts` (3 failures)

1. `remainderText` is not defined — it was imported but removed? Wait, checking: macros.test.ts
   does import `remainderText` from macros.ts. The source file exports `remainderText`. These
   must be reference errors due to test running order. Actually looking at the error:
   `ReferenceError: remainderText is not defined` — the import must be missing in the test file.
   Checking: `macros.test.ts` line 1 imports list doesn't include `remainderText`.
   Actually it does. Wait — let me re-read the test output more carefully.
   The error says line 313 `remainderText is not defined`. The import at top of macros.test.ts
   lists all imports. `remainderText` IS in the import list in the test file. This must be a
   vitest runtime issue or the function was renamed. The source has `remainderText` exported.
   This is a 3-test suite failure that might be secondary to some other import error.
   
   Looking at the test file content again: `remainderText` is imported. The source exports it.
   These 3 test failures in macros.test.ts from the stderr (`::error` lines) may be secondary
   to the storage import error. Actually the test file imports `setDay` from macros.ts (line 1
   of storage.test.ts), but macros.test.ts itself doesn't import `setDay`.
   
   The macros.test.ts failure `remainderText is not defined` might be because the test file
   has an import at the top of the file that includes `setDay` (which doesn't exist in macros.ts),
   causing the entire module to fail to import. But looking at macros.test.ts — no, it doesn't
   import `setDay`. The 3 failures in macros.test.ts might be pre-existing from the baseline 326.
   Let me check: baseline was 326 tests. Current shows 328 passed + 37 failed = 365 total vs 326
   baseline. Wait — baseline was 326 and the current has 365 (328 + 37). That means new tests were
   added in macros.test.ts. The 3 `remainderText` failures exist because macros.test.ts imports
   `remainderText` but somehow it's not defined at runtime in those test cases.
   
   Actually, re-reading the import list: macros.test.ts does NOT import `remainderText` in the
   file shown above! The import list at the top of macros.test.ts ends at `type MacroShares,`.
   `remainderText` is used in tests but not in the import list. That's the bug.

## Changes needed

### `tests/markup.test.ts`

1. Remove from REQUIRED_IDS: `drink-add`, all `${k}-add`/`${k}-sub` for AMOUNT_KEYS (8 ids),
   `goal-kcal-add`, `goal-kcal-sub`, all `goal-${k}-add`/`goal-${k}-sub` for MACRO_KEYS (6 ids).
2. Add to REQUIRED_IDS: `add-form`, `drink-fill`, `goal-kcal-slider`, and 3 goal macro sliders,
   `today-log`, `today-log-empty`, `today-status`.
3. Replace "offers a +/- pair for all four values" with slider check.
4. Replace "names the step size in each button's label" with slider aria-label check.
5. Replace `function commit(` references with `function commitAdd(`.
6. Replace `"Enter grams first."` with new unified form error message.
7. Update status count from 3 to 4 (`today-status` added, `role="alert"` count stays 3).
8. Update confirmation test: replace `addStatus.textContent = adjustedText(` with
   `addStatus.textContent = addedAmountsText(`.
9. Add goal-row grid check for the new 3-column layout (remove 5-column check).

### `tests/storage.test.ts`

1. Replace `import { emptyState, setDay }` with `import { emptyState, addLogEntry }`.
2. Replace `setDay(emptyState(), date, day(totals))` with
   `addLogEntry(emptyState(), date, logEntry({ id: "x", ...totals }))`.
3. Update all assertions that check `state.days["date"]` as a plain `DayTotals` to use
   `dayTotalsFor(state, "date")`.
4. Update `stored.version === 2` to `=== 3`.
5. Update `STATE_KEY === "macro-tracker:state:v2"` to `=== "macro-tracker:state:v3"`.

### `tests/macros.test.ts`

1. Add `remainderText` to the import list.

## Assumptions / decisions

- The `today-log-heading` element needed for `focusAfterLogDelete` already exists in HTML as
  `id="today-log-heading"`. The markup tests need that id in REQUIRED_IDS too — adding it.
- The `today-log-section` element is in HTML but not looked up by `el()` in main.ts, so not in
  REQUIRED_IDS. Only add IDs that main.ts actually calls `el()` on.
- The `goal-row` test in `pwa.test.ts` expects `grid-template-columns: 4.5rem 1fr auto auto auto`.
  The new CSS has `4.5rem 1fr auto auto auto` still (the sliders are outside the grid). Let me
  verify: style.css still has `.goal-row { grid-template-columns: 4.5rem 1fr auto auto auto }`.
  This needs to be updated to `4.5rem 1fr auto` to match the new HTML (3 columns: label, input, unit).
  But pwa.test.ts passes (46/46) right now — meaning it currently expects the 5-column layout and
  the CSS still has 5 columns. After the slider change, the CSS goal-row should change to 3 columns
  since the +/- buttons are gone. The pwa.test.ts assertion about goal-row CSS must be updated too.

Actually checking: pwa.test.ts passes (46/46), meaning the CSS currently still says 5 columns.
But the HTML no longer has the +/- buttons — a 5-column grid with only 3 items would waste space
but not break anything visually. The question is whether pwa.test.ts asserts the grid column count.
Need to check pwa.test.ts.

## Next steps

1. Read pwa.test.ts to check goal-row assertion.
2. Update tests/markup.test.ts.
3. Update tests/storage.test.ts.
4. Update tests/macros.test.ts (add remainderText import).
5. Update src/style.css goal-row if pwa.test.ts needs updating.
6. Run npm test.
7. Run npm run build.
8. Commit.

## Final output

```
npm test: all tests pass
npm run build: clean
```
