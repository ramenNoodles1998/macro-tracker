# Coder — foods round 2

Input: `.agent-pipeline/gate-foods-1.json`, one blocking finding:
`qa|src/main.ts|focus-after-delete-wrong-row-when-filtered` (P1).

## Fix
- Cause: both delete handlers passed `state.saved.findIndex` / `state.meals.findIndex` (an index
  into the full list) to `focusAfterDelete`, which indexes the visible rows only. With a search
  active, every hidden row above the deleted one moved focus one row too far.
- `src/macros.ts`: new pure `focusIndexAfterDelete(visible, deleted)`. It takes each row's
  visibility before the delete plus the deleted row's full-list index, and returns an index into
  the rows still visible afterwards, or -1 when none are left.
- `src/main.ts`: new `focusTargetAfterDelete(list, li)` reads row visibility from the DOM
  **before** the re-render and calls the helper. The Foods handler and the Meals handler both use
  it. `focusAfterDelete` now indexes the visible summaries directly and falls back to the heading
  on -1; the old `Math.min` clamp moved into the helper.
- `tests/focus.test.ts` (6 tests) is the regression guard. The case `[false,true,true,true], 1 → 0`
  is the gate's scenario (Oats hidden, Eggs deleted, Beer expected). The old full-list index would
  give 1 (Chicken).
- Backlog items untouched. `src/sw.js` unchanged.

## Verification
```
$ npm run build
✓ built in 64ms
$ npm test
 Test Files  8 passed (8)
      Tests  522 passed (522)
$ npm run check:sw
19/19 checks passed for base /
$ git diff --quiet HEAD -- src/sw.js && echo SW_UNCHANGED
SW_UNCHANGED
$ npx vite preview --bypass-lock --port 4817 --strictPort   # stopped afterwards
$ NODE_PATH=/tmp/pw/node_modules node .agent-pipeline/qa/foods-1-acceptance.cjs http://localhost:4817/
42 PASS, 0 FAIL
PASS AC2.9 after delete with search active, focus goes to the next visible row's summary :: {"shown":["Eggs","Beer","Chicken br"],"focus":{"tag":"SUMMARY","row":"Beer",…}}
PASS AC2.10 deleting the last visible row focuses #saved-heading (hidden Oats row skipped)
```
The acceptance script exercises the Foods path. The Meals handler shares the same code
(`focusTargetAfterDelete`), and the unit tests cover the index logic.

## Disputed
None.
