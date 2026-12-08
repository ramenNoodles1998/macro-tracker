# Coder — run `foods`, round 1

Base: `agent/foods-redesign` @ 12f8b66 (option A in research-foods.md §0), worktree
`/home/roman/work/macro-tracker-foods`. Tab order: Today, Add, Foods, Meals, Goals.

## What changed

- `src/macros.ts`: added `editedFoodText`, `FoodDraft`, `FOOD_NAME_ERROR`, `parseFoodDraft`
  (the one validation rule for create and edit) and `updateSavedItem` (in place, id and position
  kept, unknown id returns `saved` itself, first duplicate only, no mutation). No storage,
  `STATE_VERSION` or `coerceState` change.
- `index.html`: Foods page now holds only foods (search "Search foods", list, `#saved-new`, a
  parked hidden `#edit-form` with Save, Cancel, `#edit-note` and `#edit-error` `role="alert"`).
  New `#page-meals` with `#meals-heading`, `#meals-status`, `#meal-search`, `#meal-list`,
  `#meals-empty` and `#meal-new`. Meals tab added between Foods and Goals. "four" comments now
  say five.
- `src/main.ts`:
  - `ROUTES`/`HEADING_OF` include `meals`, and `mealsStatus` is in `clearStatuses()`.
  - `compactRow()` builds both lists as `<details class="row-more">` text columns plus an Add
    column.
  - `focusAfterDelete(list, row, fallback)` targets visible summaries, and `focusRow()` compares
    ids in a loop.
  - Edit controller: `openEdit`, `closeEdit`, the submit handler and Cancel. `renderSaved()`
    parks the form before it rebuilds the rows.
  - `readDraft()` feeds `parseFoodDraft` on create.
  - Separate food and meal searches, both in one `applySearch()`.
  - Meal actions write to `#meals-status`.
- `src/style.css`:
  - `#tabbar` uses `repeat(5, 1fr)`.
  - New rules: `.saved > li { align-items: start }`, `.row-more > summary` (44px, no flex or
    grid), `.row-menu`, `.row-menu[hidden]`, `#edit-form[hidden]`, `.edit-form`,
    `.edit-form .grid4` (2 columns) and `.edit-actions`.
  - `#meal-new` margin changed to 1rem; its old comment was obsolete.
- Tests:
  - New `tests/foods.test.ts` (27 tests).
  - `tests/markup.test.ts`: counts updated per §6, each with a comment. "adds no fifth page"
    is rewritten as "has exactly five pages, routes and tabs". New describe blocks cover the
    page split, the tab order, both searches, the disclosure, the id loop, `closeEdit` before
    `replaceChildren`, the shared validation, and the edit form and its note.
  - `tests/pwa.test.ts`: `inputmode="decimal"` count 11 → 15, plus rules for `repeat(5, 1fr)`,
    both `[hidden]` rules and the summary.
- README: five pages, the Foods/Meals split, edit semantics, and `#meals` in the hash list.
- AGENTS.md: appended two bullets at the end of Learned. One is the spec's bullet (five pages,
  row disclosure, edit semantics). The other is the §12 bullet, checked against `git show
  12f8b66:src/main.ts`: all of its claims held. I added the measured `checkVisibility` finding
  below, and reworded the Safari claim as "reported" (cited, not verified here).

## Gates

```
$ npm run build
✓ built in 65ms
$ npm test
 Test Files  7 passed (7)
      Tests  516 passed (516)        # 463 baseline + 53 new
$ npm run check:sw
19/19 checks passed for base /
$ git diff --quiet 12f8b66 -- src/sw.js package.json package-lock.json && echo unchanged
unchanged
```

`tsc --noEmit` is part of `npm run build`. The repo has no separate linter script.

## Browser check (Playwright from /tmp/pw, outside the repo; script /tmp/pw/foods-check.cjs)

At 375×568 against `vite preview`:
- All five tabs measure 75×44.
- Each collapsed row has a 46px summary and a 64×44 Add. Edit and Delete report
  `checkVisibility() === false` until the row is opened.
- Edit pre-fills the form and focuses Name. Edit inputs compute to 16px.
- A rejected value (`-3`) shows "Protein must be grams between 0 and 2000." in `#edit-error`.
- Save writes "Updated Eggs x3." and focuses that row's SUMMARY. The form is then parked back
  in `#page-foods` and hidden.
- Cancel restores the name and focuses the row's summary.
- With a search active, deleting focuses the next visible summary. A search with no match shows
  "No foods match.".
- `#meals` moves focus to `#meals-heading`.
- Meal save, add and delete write to `#meals-status`. A meal add writes one log entry labelled
  with the meal name. Deleting the last meal focuses `#meals-heading`.
- Meal search with no match shows "No meals match." and the builder shows "No foods match.".
- No page errors.
- At 320px there is no horizontal overflow with a long name and the edit form open.

Page heights at 375×568:
- An empty or short Foods page is 367px.
- With the first row in edit mode, Save and Cancel sit below the fold in a Safari tab, as §8
  predicted. Focusing Name scrolls the form into view.

## Deviations from the plan

- Rows are built by one shared `compactRow()` helper plus `actionButton()`, not inline twice.
  The DOM structure is §5 exactly. The helper just avoids two copies.
- Edit and Delete in the panel are plain-styled (transparent) buttons. They still get the
  `button` rule's 44px minimum.
- `updateSavedItem` takes `SavedItem[]`, not `readonly SavedItem[]`, so it can return the same
  reference for an unknown id without a cast.
- `.agent-pipeline/round` shows as modified in the worktree (a trailing newline). The
  orchestrator owns that file, so I left it as found and did not commit it.

## Disputed

None.
