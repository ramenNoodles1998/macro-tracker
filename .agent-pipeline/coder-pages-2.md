# Coder handoff — round 2, pages + tabs

Branch `agent/pages-tabs`, parent `56d7c6e`. Input: `.agent-pipeline/gate-pages-1.json` (one
blocking finding) plus the five P2 items named in the round-2 brief. Never switched branches,
never pushed, no PR. `src/storage.ts`, `src/sw.js`, `vite.config.ts`, `public/*`, `package.json`
and `package-lock.json` have a **zero diff** again, so the v1→v2 migration, the corrupt
quarantine and the dependency set are provably untouched.

## 1. Gate

```
$ npm test
 ✓ tests/storage.test.ts (20 tests)
 ✓ tests/markup.test.ts  (114 tests)
 ✓ tests/pwa.test.ts     (46 tests)
 ✓ tests/macros.test.ts  (146 tests)
 Test Files  4 passed (4)
      Tests  326 passed (326)

$ npm run build
tsc --noEmit -> clean
dist/sw.js 3.91 kB · dist/index.html 13.23 kB
dist/assets/index-C0cwQ39P.css 5.23 kB · dist/assets/index-BcF2fjKD.js 11.59 kB
✓ built in 72ms

$ npm run check:sw
19/19 checks passed for base /
```

Test counts **296 → 326** (+30: macros 133→146, markup 101→114, pwa 42→46, storage 20→20).
`git diff --numstat` on the three test files is `113 0`, `70 0`, `41 0` — **additions only, no
existing assertion was edited, weakened, inverted or skipped.**

The cache name moved on its own, as designed (`src/style.css` and `src/main.ts` both changed, so
both content hashes moved and `vite.config.ts` re-derived the cache version). No asset was added or
renamed, so the precache list is still the same five entries.

## 2. The P1: `foods-add-no-visible-feedback`

Root cause confirmed exactly as the finding describes: `commit()` repaints only nodes that live
inside `#page-today` and `#page-add`, and `showRoute` sets `hidden` on every page but the active
one with `.page[hidden] { display: none }`. An Add tap on Foods therefore changed nothing on
screen and announced nothing.

Fix: **one status line per page**, each its own `aria-live="polite"` region.

| page | node | written by |
| --- | --- | --- |
| Add | `#add-status` | every successful +/- tap and the standard-drink button |
| Foods | `#foods-status` | the one-tap Add, a newly saved food, a delete |
| Goals | `#goals-status` | `commitGoals`, the single goals writer |
| Today | none added | `.bars` already carries the only live region it needs |

`count(html, 'aria-live=')` is now **4**, exactly one per page section, asserted by a test. That is
safe for the reason the finding gives: an inactive page carries the `hidden` attribute, so three of
the four are out of the accessibility tree at any moment and cannot compete. **No second live
region is ever visible at the same time as Today's.**

Copy, written on the Foods page after one tap on a saved food's Add button:

```
Added Chicken bowl: 40 g protein, 55 g carbs, 12 g fat. Today 488 kcal.
```

It names the food (so a double tap is obvious), the grams that went in, and today's new kcal — the
one number the user cannot otherwise see from Foods. The Add page gets
`Protein 25 g today. 100 kcal.` and Goals gets
`Goals saved: 2003 kcal, 150 g protein, 200 g carbs, 67 g fat.`

All five sentences are pure functions in `src/macros.ts` (`amountsText`, `addedFoodText`,
`savedFoodText`, `deletedFoodText`, `adjustedText`, `goalsSavedText`), following the existing
`goalText` / `remainderText` / `barLabel` convention, so the copy is unit tested in node with no
DOM. Food names are user data and go in through `textContent` only; nothing was added that could
reach `innerHTML`.

Two further rules: a status is cleared by `clearStatuses()` on every route change (a confirmation
belongs to the tap that earned it, not to the next visit), and a page's own error path clears its
status first, so an error and a success sentence can never contradict each other.

## 3. The five P2 items

1. **`status-not-announced-off-today`** — closed by the same three status lines. Add, Foods and
   Goals each announce their own successes now; before, the only live region in the document was
   `.bars` on Today.

2. **`goal-step-above-cap`** (`src/macros.ts`) — `stepCalorieGoal` now reads the derived total
   first:
   ```ts
   const current = goalCalories(goals);
   if (sign === 1 && current >= MAX_GOAL_CALORIES) return goals;
   const next = setCalorieGoal(goals, Math.min(current, MAX_GOAL_CALORIES) + sign * GOAL_CALORIE_STEP);
   return sign === 1 && goalCalories(next) < current ? goals : next;
   ```
   Above the cap "+" is a true no-op returning the same object; "-" steps down from the capped
   total, so it still subtracts (8700 → 7950) instead of snapping sideways. The trailing guard
   covers the near-cap case where whole-gram rounding could otherwise land a few kcal below the
   starting total. Five new cases cover the region, including the reviewer's exact state
   `g(300, 1200, 300)` = 8700 kcal and a nine-state sweep asserting **"+" never lowers the goal and
   "-" never raises it**. Existing `stepCalorieGoal` tests (E7, step-from-zero, cannot-go-below-
   zero) pass unchanged.

3. **`goal-field-stale-on-reject`** (`src/main.ts`) — both reject branches now restore the field
   from state (`input.value = formatGrams(state.goals[key])` and
   `kcalGoalInput.value = String(goalCalories(state.goals))`), and `showRoute` ends with
   `renderGoals()`, so leaving the page and coming back always repaints from state. `renderGoals`
   still skips `document.activeElement`, so a repaint cannot clobber a half-typed number.

4. **`blank-calorie-goal-false-alert`** (`src/main.ts`) — the `input` handler now mirrors the macro
   fields: `blank || parseCalories(...) !== null ? "" : CALORIE_GOAL_ERROR`, so clearing the field
   to retype fires no `role="alert"`. On `change` a blank field is neither an error nor a commit:
   the stored goal is written back into the box. **Deliberate scope decision:** blank does *not*
   commit 0 for calories, because the P3 `blank-goal-inconsistent` (blank should clear every goal)
   is on this round's do-not-fix list and that is the half of the inconsistency it owns. What is
   fixed here is the false alert and the empty box; the blank-means-zero question is left to the
   follow-up issue.

5. **`goals-page-overflows-375x667`** (`src/style.css`, `index.html`) — fixed three ways, see the
   arithmetic below.

## 4. Arithmetic at 375×667 (calculated from the CSS box model, not rendered)

No browser or headless browser is installed on this machine, so this is the same method ux-qa used.
Visible height in a Safari tab ≈ **568px**; the fixed `#tabbar` costs `4 + 44 + 4 + 1 = 53px`.

What changed:

| change | saving |
| --- | --- |
| `main` `padding-bottom` `3.5rem + 1rem` (72px) → `3.5rem + 0.5rem` (64px); 56px already clears the 53px bar by 3px, and 8px more is the gap | **8px on every page** |
| `.goal-row` label moved onto the control line (`grid-template-columns: 4.5rem 1fr auto auto auto`), so a row is one 44px line instead of `19.72 + 6.4 + 44` | **26.1px × 4 rows = 104px** |
| `#goals-hint` cut from 234 to **175** characters (4 lines instead of 5+), keeping the required disclosure verbatim | **19.7px** |

Goals page now, at content width 343px and ~50 characters per 0.85rem line:

```
h1 .page-title      24px × 1.45 + 12 margin          =  46.80
#goals-form         12 margin + 4×44 rows + 4×9.6 gap + 8 empty error = 234.40
#goals-hint         4 margin + 4 lines × 19.72       =  82.88
#goals-status empty 4 margin + 0 height              =   4.00
                                               content = 368.08
scrollHeight = 368.08 + 16 (padding-top) + 64 (padding-bottom) = 448.1  vs 568  -> 120px slack
  worst case, a 2-line "Goals saved: …" status:                   487.5  ->  80px slack
  worst case, a 1-line #goals-error:                              467.8  -> 100px slack
```

Other pages with the new padding (ux-qa's measured content heights, plus 4px for an empty status):
Today `457.1 + 16 + 64 = 537.1` (31px slack, was 545.1); Add `420.1 + 80 = 500.1`, and 519.8 while
a one-line confirmation is showing (48px slack). Foods may still scroll with a long list, which the
product principle allows.

The status lines are collapsed while empty with `.status:empty { min-height: 0 }` — **never
`display: none`**, which would take the live region out of the accessibility tree and stop it being
announced when the text arrives. An empty element with a zero-height box is still in the tree; this
is the same mechanism the existing `.error:empty` rule already relies on for `role="alert"`.

Still calculated, not rendered. ux-qa should read `document.documentElement.scrollHeight` against
`window.innerHeight` on `#goals` in Safari at 375×667, and watch the Foods confirmation (71
characters, so 2 lines) for wrapping.

## 5. Per-file changes

**`src/macros.ts`** (+73 / −2). Additive except `stepCalorieGoal`. New: `AMOUNT_LABELS` (frozen),
`amountsText`, `addedFoodText`, `savedFoodText`, `deletedFoodText`, `adjustedText`,
`goalsSavedText`, and the rewritten `stepCalorieGoal`. `adjust()` is byte-identical, so the 0-floor
on grams still lives in exactly one place. `splitCalories`, `setCalorieGoal`, `normalizeGoals`,
`goalShares`, `coerceState`, `migrateV1` and every constant are untouched.

**`index.html`** (+12 / −3). Three `<p class="status" … aria-live="polite">` nodes, one per page
(`#add-status` after `#adjust-error`, `#foods-status` directly under the Foods heading so a long
list cannot push it off screen, `#goals-status` between the form and the hint), and the shorter
`#goals-hint`. `<head>` is still byte-identical. No comment in the file names a string that a
`not.toContain` assertion forbids.

**`src/main.ts`** (+54 / −2). Three status element lookups plus `clearStatuses()`; `showRoute` now
clears statuses and calls `renderGoals()`; `commitGoals` writes its own confirmation; the Foods
Add/Delete handlers, the saved-food form, `applyStep` and `#drink-add` write or clear theirs; the
two goal reject branches restore the field; the calorie `input`/`change` handlers handle a blank.
`commit()` itself is unchanged — it still calls only `renderTotals()`, so the existing
"repaints only the numbers on a write" and "keeps the goals repaint out of commit" assertions still
mean what they meant. Verified `grep -ic -e history -e chart -e calendar src/main.ts` → **0**.

**`src/style.css`** (+24 / −4). New `.status` / `.status:empty`; `main` padding-bottom 1rem → 0.5rem;
`.goal-row` gets a fixed 4.5rem label column and `.goal-label` loses `grid-column: 1 / -1`. No
`transition`, no `@keyframes` (both are asserted absent). No input font-size below 1rem.

**`tests/macros.test.ts`** (+113): `stepCalorieGoal above the calorie cap` (5 cases) and
`confirmation copy` (8 cases). **`tests/markup.test.ts`** (+70): three new ids in the required-id
contract, `per-page confirmations` (6 cases incl. the one-live-region-per-page count) and
`the goals page never shows a number state does not hold` (3 cases).
**`tests/pwa.test.ts`** (+41): the iPhone SE CSS contract — padding-bottom, one-line goal row, hint
length ≤ 200 characters with the disclosure phrase still present, and `.status` collapsing without
`display: none`.

**`AGENTS.md`**: four dated bullets appended to `## Learned`, additions only, no copy of the product
principle. **`README.md`**: no change needed — it already documents the few-kcal rounding and says
nothing about the hint copy or the goal-row layout.

## 6. Deliberately left in the backlog

Untouched, exactly as the brief instructs: `food-name-silent-truncation`,
`unverified-remote-installer-in-privileged-job`, `mutable-action-tag`, `aws-account-id-in-repo`,
`no-content-security-policy`, `goal-cap-inconsistent-on-load`, `legacy-decimal-goal-disagrees`,
`blank-goal-inconsistent`, `live-region-reannounce-on-route`, `adjust-label-contains-value`,
`label-contains-live-total`, `calorie-step-aria-label-overstates`.

Two of those sit next to code I changed, so to be explicit about what I did *not* do:
`adjust-label-contains-value` / `label-contains-live-total` would move `.adjust-now` out of the
`<label>`, which the new `#add-status` line makes easy later but which is not in this round's scope;
and `calorie-step-aria-label-overstates` still says "by 50" on the two calorie step buttons even
though "+" is now a no-op above the cap — the aria-label wording is its own backlog item.

## 7. Deviations

1. **`.goal-row` layout change, not named in the gate's suggested fix.** The gate offered two
   one-line options (padding and hint copy) worth 8px and ~20px. Both together left the page within
   ~1.5px of overflowing once an error line or a two-line confirmation showed, and the new status
   line spends height of its own, so a copy-only fix would have been a fix on paper. Moving the goal
   label onto its control line buys 104px and takes the page to 120px of slack, which survives
   future copy edits. Cost: the label sits left of the field instead of above it. The fixed 4.5rem
   column keeps the four fields aligned; the longest label, "Calories", is ~54px at 0.85rem, and at
   320px the field still has 67px, enough for "8000".
2. **The hint kept "A goal of 0 is off."** The gate suggested folding it into the calorie label or a
   `title`. At 175 characters the hint is already inside four lines with the sentence kept, and a
   `title` is not reachable by touch.
3. **A blank calorie field restores the stored goal rather than committing 0.** Reason in §3.4.
4. **Delete on Foods also announces** (`Deleted Oats. Today's numbers are unchanged.`). The list
   rebuild is already visible, but the second clause answers the question a delete raises on that
   page, and it closed the Foods half of `status-not-announced-off-today` with no extra machinery.

## 8. Disputed

Nothing. The blocking finding reproduced from source exactly as written.
