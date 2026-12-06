# Coder — round 2

Branch `agent/simple-macro-counter`. Input: `.agent-pipeline/gate-1.json` (decision FIX, four
blocking P1 findings) plus the evidence in `findings/review-1.json`, `security-1.json`,
`ux-qa-1.json`. No dependency was added; no framework, chart or history UI.

## Blocking findings fixed

### 1. `saved-list-focus-loss` + `focus-lost-on-saved-list-rerender` (src/main.ts)

Same root cause, reported by review and by ux-qa. Took the cheaper of the two suggested fixes and
added the delete half that the cheap fix does not cover.

- `render()` split into `renderTotals()` (numbers, goal lines, bars) and `renderSaved()` (the
  `<ul>` rebuild). `commit()` now calls `renderTotals()` only, so a one-tap **Add** no longer
  destroys the row it was pressed from: the button keeps focus because it is never replaced.
- Delete still has to rebuild the list, so focus is placed explicitly afterwards by
  `focusAfterDelete(row)`: the Delete button of the row that took the deleted row's index, the last
  remaining row when the deleted one was last, and `#saved-heading` (now `tabindex="-1"`) when the
  list is empty.
- The saved-food form now calls `renderSaved()` and the goals form `renderTotals()`, so neither
  touches the other's nodes. `render()` remains for the initial paint.

### 2. `input-boundary-contrast` (src/style.css)

Added `--field-border: #6b7686` and used it for the `input` border, replacing `#2c3340`. Measured
with the WCAG relative-luminance formula:

| pair | ratio |
| --- | --- |
| old `#2c3340` on card `#1b1f2a` | 1.30:1 (failing) |
| new `#6b7686` on card `#1b1f2a` | **3.57:1** |
| new `#6b7686` on page `#11131a` | **4.03:1** |

Both surfaces clear the 3:1 minimum for SC 1.4.11, and the token covers the adjust, saved-food and
goals fields in one place.

### 3. `saved-row-overflow-320` (src/style.css)

`.saved li` gets `flex-wrap: wrap`, `.saved .name` gets `min-width: 0; overflow-wrap: anywhere`,
and `.saved li button` gets `flex: 0 0 auto`. A long name now wraps inside the row instead of
pushing the buttons past the card edge, and the buttons drop onto a second line at their full
content width rather than being squeezed below it, so the Add/Delete labels are no longer clipped.
At 320px the content box is 288px wide and the widest unbreakable item is the button pair
(~127px including the gap), so no line can exceed the viewport. Playwright is not installed in this
repo (adding it would be a new dependency), so ux-qa should re-measure `scrollWidth` vs
`clientWidth` at 320px and re-shoot `saved-row-320-clipped.png`.

## Authorized small corrections

- `implicit-default-step` (src/main.ts, src/macros.ts): `DEFAULT_STEP = 5` and `parseStep()` are
  gone. `stepCommand(raw)` returns `{kind:"empty"}`, `{kind:"invalid"}` or `{kind:"ok", grams}`;
  `applyStep` turns `empty` into a no-op with the hint `Enter grams first.` in `#adjust-error`, as
  settled in research.md §9.4. Nothing now changes a number the user did not type, so the alcohol
  placeholder of 14 no longer contradicts the applied amount. The `parseStep` tests were replaced
  by `stepCommand` tests; the explicit-zero rejection and the existing invalid-range message are
  unchanged (those wordings are P3 backlog, not this round).
- `stale-today-on-rollover` (src/main.ts): `commit()` now starts with `today = localDay()` and
  applies a change function to `dayFor(state, today)`, so the day key is read at write time. A press
  seconds after local midnight lands in the new day's bucket. The interval and `visibilitychange`
  listener still repaint an idle tab.
- `agents-md-wrong-correction` (AGENTS.md): verified against the code first —
  `src/storage.ts` only reads `V1_KEY`, and `grep -rn "removeItem|v1:backup" src/` returns nothing.
  Appended exactly one dated bullet recording the real behaviour (v1 left byte-for-byte intact, no
  `:v1:backup` key, v2 presence is what blocks a second migration, unreadable v2 parked at
  `macro-tracker:state:v2:corrupt`) and noting that the product-principle bullet already appears
  twice. `git diff AGENTS.md` is additions only.

Backlog P2/P3 items were left alone, including the `<progress>` bars, `confirm()` on delete, the
shared off-screen adjust error, the name-length cap and the partial-v2 backup gap.

## Verification

```
$ npm run typecheck
> tsc --noEmit
(no output)

$ npm run build
dist/index.html                 5.62 kB │ gzip: 1.23 kB
dist/assets/index-2xnW9kRR.css  2.77 kB │ gzip: 1.08 kB
dist/assets/index-CXzxKwlt.js   7.12 kB │ gzip: 2.88 kB
✓ built in 83ms

$ npm test
 ✓ tests/markup.test.ts (46 tests) 11ms
 ✓ tests/storage.test.ts (20 tests) 11ms
 ✓ tests/macros.test.ts (63 tests) 29ms
 Test Files  3 passed (3)
      Tests  129 passed (129)
```

129 tests, up from 120. No pre-existing test expectation was weakened; the only removed test block
is the `parseStep` default-step contract, which the `implicit-default-step` fix deliberately
reverses.

New tests, all of which fail against `HEAD` (checked by extracting `git show HEAD:src/main.ts`,
`HEAD:index.html` and `HEAD:src/macros.ts` and re-running the assertions against them — every one
reported false):

- `tests/macros.test.ts` — `stepCommand`: blank and whitespace-only input report `empty` (the
  no-op), typed amounts report `ok`, junk/negative/over-2000/explicit-zero report `invalid`.
- `tests/macros.test.ts` — "puts a write on the day key read at write time, leaving the old day
  intact": the pure `setDay(state, after, adjust(dayFor(state, after), …))` sequence `commit()` now
  performs, across a 23:59:59 → 00:00:01 boundary.
- `tests/markup.test.ts` — `commit()`'s body contains `localDay()`, contains `renderTotals()` and
  does not contain `renderSaved()`; `main.ts` contains `focusAfterDelete` and `.focus()`; `main.ts`
  has no `DEFAULT_STEP` and does contain the blank-field hint; `index.html` has
  `id="saved-heading" tabindex="-1"`; `saved-heading` joined the required-id contract.

DOM-level focus behaviour is not unit-testable here (vitest runs in node, no jsdom/happy-dom, and
installing one would add a dependency), so the source-level guards above stand in for it and ux-qa
should re-run the keyboard checks `KB-focus-after-add` and `KB-focus-after-delete`.

## Disputed

Nothing. All four blocking findings were accepted and fixed.
