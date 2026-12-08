# Research — run `foods`, round 1: Foods and Meals tabs, editable saved foods

Spec: `.agent-pipeline/task-foods.md` (read in full). This file is the plan; no application code
was written.

## 0. BLOCKER: the checkout is no longer on `agent/foods-redesign`

Measured during this research, 2026-12-08 10:36–10:38 PST:

- At the start the working tree matched `12f8b66` (`main`). Between 10:34 and 10:36 someone
  else edited `index.html`, `src/main.ts`, `src/macros.ts`, `src/style.css`,
  `tests/markup.test.ts`, added `tests/days.test.ts`, switched the checkout to a new branch
  **`feat/past-days`**, and committed **`9f8caf8`** at 10:36:42. The author is the owner, Roman
  Meredith: *"feat(today): view past days with prev/next and a native date picker; order tabs by
  use"*.
- `git branch --show-current` now prints `feat/past-days`. `agent/foods-redesign` still points
  at `12f8b66`. `git status` shows only `.agent-pipeline/round` modified and
  `.agent-pipeline/task-foods.md` untracked.
- That commit appends three AGENTS.md bullets dated 2026-12-08. Two of them conflict with this
  spec:
  1. **Tab order.** The owner's usage ranking puts the tabs in the order Today, **Foods, Add**,
     Goals, and a new test pins that order (`tests/markup.test.ts` on 9f8caf8, "orders the tabs
     by how often each page is used"). This spec asks for Today, **Add, Foods**, Meals, Goals.
     The owner's commit is about 4 minutes newer than `task-foods.md` (10:32:53).
  2. **History UI.** The "no history UI" clause is lifted for a past-day view on Today. That has
     no effect on this task, but it changes line numbers and counts throughout.
- The owner's bullet calls `agent/foods-redesign` "stale" and says it "holds nothing".

I did not switch branches, revert anything, or touch either branch. **For the same reason I did
not append to AGENTS.md**: an append now would land on the owner's `feat/past-days` branch. The
bullet I would have added is in §12 for the orchestrator to apply once the base is settled.

**The orchestrator must choose the base before the coder starts:**

- **(A) `agent/foods-redesign` @ 12f8b66.** This is what the spec says. Every file:line
  reference below is against 12f8b66. I verified that baseline in a `git archive` copy at
  `/tmp/foods-base` with `node_modules` symlinked: **463 tests in 6 files, `npm run build`
  clean**, which matches the spec. Use the spec's tab order.
- **(B) on top of `feat/past-days` @ 9f8caf8.** Baseline measured in the live checkout:
  **481 tests in 7 files** (days 13, markup 154, macros 214, pwa 56, storage 25, meals 10,
  split 9), build clean. Line numbers shift by roughly +13 in `index.html` and +16 to +60 in
  `src/main.ts`. Three things change for the coder:
  - The tab order follows the owner's newer ranking with Meals next to Foods: **Today, Foods,
    Meals, Add, Goals**. Extend the existing order test rather than deleting it.
  - `REQUIRED_IDS` already contains `day-prev`, `day-next` and `day-picker`.
  - The `history`/`chart`/`calendar` test is renamed but still enforced.

  Every count delta in §6 still holds on (B) because the owner's commit adds no `<section`,
  live region, status or alert.

## 1. Task restated

1. Split the current Foods page (index.html:135-177) into two hash-routed pages: **Foods**
   (`#foods`, saved foods only) and a new **Meals** page (`#meals`, meals and the meal builder
   only). Each page gets its own search, list, empty state and collapsed "new" form. The tab bar
   grows to five anchors.
2. Make every Foods row and Meals row compact. A collapsed row shows the name, kcal and a
   P/C/F summary, with A only when alcohol is above 0. It has one visible primary **Add** button
   and puts its secondary actions behind a per-row disclosure: Edit and Delete for a food,
   Delete for a meal.
3. Make a saved food editable. Add a pure `updateSavedItem` in `src/macros.ts` that runs the
   same validation as the create path through one shared helper. The UI is an inline,
   prefilled form with Save and Cancel and one note saying that existing meals and log entries
   keep the old numbers. No storage or `STATE_VERSION` change.
4. Give Meals its own live status region, update every pinned count deliberately, and break
   nothing: build, tests, `check:sw`, the offline worker, and the comment-sensitive string bans.

## 2. Acceptance checklist

Routing and tabs
- [ ] `ROUTES` (main.ts:117) is `["today","add","foods","meals","goals"]`, or the (B) order. `HEADING_OF`
      (main.ts:120-125) gains `meals: "meals-heading"`.
- [ ] `<nav id="tabbar">` has 5 `<a class="tab">`, each with a `class="tab-icon" viewBox="0 0 24 24"
      aria-hidden="true"` svg and a `.tab-label`. `#tabbar` uses `repeat(5, 1fr)`, giving 75px tabs at
      375px and 64px at 320px. Pinned `.tab { min-height: 44px }` and the `#tabbar` position,
      inset and padding lines are unchanged.
- [ ] `<section id="page-meals" class="page" hidden aria-labelledby="meals-heading">` contains
      `<h1 class="page-title" id="meals-heading" tabindex="-1">Meals</h1>`. Focus moves there on
      `hashchange`.
- [ ] An unknown hash still renders Today (`routeFrom`, main.ts:130-133, unchanged). No navigation-entry API calls.

Foods page
- [ ] Contents are only `#saved-heading`, `#foods-status`, `#food-search` (placeholder and
      aria-label "Search foods"), `#saved-list`, `#saved-empty`, `<details id="saved-new">`
      (no `open`) and the parked, hidden `#edit-form`.
- [ ] `#food-search` filters only `#saved-list`. `#saved-empty` reads "Nothing saved yet."
      when the list is empty and "No foods match." when a search hides every row.
- [ ] Each row shows the name, `P · C · F g` (with `A` when alcohol > 0) and kcal. Two
      controls are visible when collapsed: the disclosure `<summary>` and Add. Edit and Delete
      sit inside the disclosure. Every target is ≥44px and nothing depends on hover.
- [ ] Delete still calls `confirm()`. Focus then goes to the visible `<summary>` of the row now
      at that index, or to `#saved-heading` when no visible row is left. Hidden rows are
      skipped.

Meals page
- [ ] Contents are only `#meals-heading`, `#meals-status`, `#meal-search` (placeholder and
      aria-label "Search meals"), `#meal-list`, `#meals-empty`, and `<details id="meal-new">`
      (no `open`) holding `#meal-form`, `#meal-builder`, `#meal-builder-empty`, `#meal-total`
      and `#meal-error`.
- [ ] `#meal-search` filters `#meal-list` and `#meal-builder`. `#mealBuilderEmpty` shows
      `builderEmptyText(state.saved.length, mealQuery)`. `#meals-empty` reads "No meals yet."
      or "No meals match.".
- [ ] Adding a meal writes ONE log entry labelled with the meal name (unchanged,
      main.ts:519-522), and `addedMealText` is written to `#meals-status`.
- [ ] Deleting a meal confirms, writes `deletedFoodText(meal.name)` to `#meals-status`, and
      moves focus to the next visible row's `<summary>` or to `#meals-heading`.

Edit
- [ ] `parseFoodDraft` and `updateSavedItem` exist in `src/macros.ts`, and the create path in
      main.ts uses `parseFoodDraft`. No validation copy is left in main.ts.
- [ ] Edit opens `#edit-form` inside that row, prefilled with the food's values and showing
      Save, Cancel and the `#edit-note` line.
- [ ] Save success sets `#foods-status` to `editedFoodText(name)`, and focus lands on that
      row's `<summary>`. If the search now hides the row, focus goes to `#saved-heading`.
- [ ] Cancel discards the input and returns focus the same way.
- [ ] A rejected field writes to `#edit-error` (`role="alert"`) and clears `#foods-status`.
      The stored food is unchanged.
- [ ] Every edit number field has `inputmode="decimal"`, and the `input` rule's
      `font-size: 1rem` applies to it.
- [ ] No change to storage keys, `STATE_VERSION`, `coerceState` or the `SavedItem` shape.

Regions, counts, gates
- [ ] Each `section.page` has exactly one `aria-live="polite"`. `#meals-status` has class
      `status`, and `clearStatuses()` (main.ts:101-103) includes it.
- [ ] The §6 count table is applied with a comment naming what was added. "adds no fifth page,
      route or tab" is rewritten, not deleted.
- [ ] `npm run build`, `npm test` (all baseline tests plus new ones) and `npm run check:sw`
      (no failures) all pass.
- [ ] `src/sw.js` is unchanged, there is still one `index.html`, and no dependency is added.
- [ ] `src/main.ts` has no `innerHTML`, `outerHTML` or `insertAdjacentHTML`, and no
      `history`, `chart` or `calendar`, comments included.
- [ ] README says five pages. AGENTS.md gets one appended Learned bullet covering the five
      pages, the row disclosure pattern and the edit semantics.

## 3. Existing patterns to follow (12f8b66 line numbers)

| Pattern | Where | Use it for |
| --- | --- | --- |
| Value-or-error-string return | `buildMeal` macros.ts:939-959 returns `Meal \| string` | `parseFoodDraft`, `updateSavedItem` |
| Name rule | `sanitizeName` macros.ts:672-674 (`trim().slice(0, 80)`, private, hoisted) | name check in `parseFoodDraft` |
| Gram rule | `parseGrams` macros.ts:316-321 (null for blank/neg/>2000, round1) | each amount; blank = 0 is decided by the caller, as at main.ts:459 |
| Field error copy | `amountFieldError(key)` macros.ts:475-477 | edit rejection |
| Create path to replace | `savedForm` submit main.ts:450-475; name check 452-457 holds the literal "Give the food a name." | swap for `parseFoodDraft(readDraft(savedForm))` |
| Copy functions | `savedFoodText`/`deletedFoodText` macros.ts:400-407; `savedMealText`/`addedMealText` 972-979 | add `editedFoodText` next to `savedFoodText` |
| Row builder | `savedRow` main.ts:191-257, `mealRow` 496-547, `savedSummary` 185-189 | restructure, keep `data-search`, `item-kcal`, `calories(item)` (pinned by markup "Foods page calorie display") |
| Focus after delete | `focusAfterDelete` main.ts:264-269 (already skips hidden rows); meal delete inline at 536-539 (**does not** skip hidden rows) | generalise to one function for both lists |
| Search | `applySearch` main.ts:621-644, listener 646 | keep ONE `applySearch()` reading two inputs (markup test slices this function's body for `mealBuilderEmpty` + `builderEmptyText(`) |
| Builder | `renderMealBuilder` main.ts:610-619, `builderRow` 561-608 | unchanged; still called from `renderSaved` (375-379) so an edit refreshes builder names/kcal |
| Status lines | `clearStatuses` main.ts:101-103, statuses declared 96-99 | add `mealsStatus` |
| Routing | `ROUTES`/`HEADING_OF` main.ts:117-125, `showRoute` 139-152 | add `meals` |
| Hidden + display trap | `.saved li[hidden], .builder li[hidden]` style.css:693-696; `#offline-notice[hidden]` 118-120; `form { display: grid }` 420-424 | `#edit-form[hidden] { display: none; }` is **mandatory** |
| Disclosure styling | `#saved-new summary, #meal-new summary` style.css:363-369 | per-row summary |
| Row layout | `.saved li,` style.css:450-459 (pinned `grid-template-columns: minmax(0, 1fr) auto`), `.row-text` 461-465, `.row-actions` 467-471 | keep the pinned text; add overrides in new rules |

## 4. File-by-file plan

### `src/macros.ts`

Add the following after `deletedFoodText` (macros.ts:405-407), or next to `buildMeal`. Both
spots are fine because `sanitizeName` is a hoisted function declaration.

```ts
/** The five fields of a food form (new or edit), exactly as typed. */
export interface FoodDraft {
  name: string;
  protein: string;
  carbs: string;
  fat: string;
  alcohol: string;
}

export const FOOD_NAME_ERROR = "Give the food a name.";

/**
 * The one validation rule for a saved food, shared by create and edit. Name: trimmed,
 * capped at 80 like sanitizeName, empty -> FOOD_NAME_ERROR. Each amount: blank -> 0,
 * otherwise parseGrams, null -> amountFieldError(key). The first failure wins, checked in the
 * order name, then AMOUNT_KEYS (protein, carbs, fat, alcohol), the same order as today.
 */
export function parseFoodDraft(draft: FoodDraft): Omit<SavedItem, "id"> | string;

/**
 * Replaces the food with this id, keeping its id and its position. Unknown id -> returns
 * `saved` itself (same reference, a no-op, checked BEFORE validation). Invalid draft -> the
 * error string, and `saved` is untouched. Never mutates `saved` or any item in it. Only the
 * first item with the id is replaced (ids are not deduplicated by coerceState).
 */
export function updateSavedItem(saved: SavedItem[], id: string, draft: FoodDraft): SavedItem[] | string;

/** Foods page: an edited food was stored. */
export function editedFoodText(name: string): string; // `Updated ${name}.`
```

Implementation notes:
- Use `findIndex`, then `saved.map((s, i) => (i === at ? { id, ...parsed } : s))`, so every
  other item keeps its object identity.
- Behaviour change, intended by the spec: the create path now caps names at 80 characters at
  save time. Before, main.ts:452 only trimmed, and the cap applied silently on the next load in
  `sanitizeSaved` (macros.ts:676-683).
- No `createSavedItem` wrapper is needed. main.ts does `{ id: crypto.randomUUID(), ...parsed }`,
  which keeps `macros.ts` deterministic.

### `src/main.ts`

1. **Routing**:
   - `ROUTES` adds `"meals"`.
   - `HEADING_OF` adds `meals: "meals-heading"`.
   - Fix the comments "Four pages" (line 111) and "all four pages" (line 869) so they say five.
2. **Status**:
   - Add `const mealsStatus = el("meals-status");` and include it in `clearStatuses()`.
   - Meal add (line 523), save (line 666) and delete (line 535) write to `mealsStatus`.
   - The meal-form error branch (lines 651-653) clears `mealsStatus`, not `foodsStatus`.
   - Food actions keep `foodsStatus`, so the pinned
     `foodsStatus.textContent = deletedFoodText(` stays.
3. **`readDraft(form): FoodDraft`**: five `field(form, k)` calls (main.ts:105-108).
4. **Create**: the `savedForm` submit handler calls `parseFoodDraft(readDraft(savedForm))`.
   - When it returns a string, set `foodsStatus.textContent = ""` and
     `savedError.textContent = result`, then return.
   - Otherwise keep the existing success path (main.ts:468-474).
5. **`savedRow(item)`** builds the structure in §5. It sets `li.dataset["id"] = item.id`, keeps
   `li.dataset["search"] = item.name`, and keeps the `item-kcal` span with
   `calories(item)`. Add keeps its handler (main.ts:211-224). Delete keeps its handler
   (230-240) and calls `focusAfterDelete(savedList, row, savedHeading)`. Edit calls
   `openEdit(item, details, menu)`.
6. **`mealRow(meal)`** uses the same structure. Its panel holds the parts line
   (`mealSummary(meal)`, now inside the disclosure) and Delete. Delete calls
   `focusAfterDelete(mealList, row, mealsHeading)`, which replaces the inline query at
   main.ts:536-539 that sent focus to hidden rows and, after this change, into closed
   `<details>`.
7. **`focusAfterDelete(list, row, fallback)`**:
   - Select `:scope > li:not([hidden]) > details > summary`.
   - Focus `targets[Math.min(row, len - 1)]`, or `fallback` when there is none.
   - Keep the name and the `:not([hidden])` text, because two markup tests pin both.
8. **Edit controller**: three functions and one variable, roughly 40 lines.
   - `let editing: { id: string; details: HTMLDetailsElement; menu: HTMLElement } | null`.
   - `openEdit(item, details, menu)`:
     1. If an edit is already open, `closeEdit()` first.
     2. Prefill the fields: name = `item.name`, each amount = `formatGrams(item[k])`. Set
        `editError.textContent = ""` and `foodsStatus.textContent = ""`.
     3. `editForm.setAttribute("aria-label", \`Edit ${item.name}\`)`.
     4. Set `menu.hidden = true`, then `details.append(editForm)` and `editForm.hidden = false`.
     5. Focus the name input. The focus scrolls the form into view.
   - `closeEdit()`:
     1. `editForm.hidden = true`, `editForm.reset()`, `editError.textContent = ""`.
     2. Restore `menu.hidden = false` and set `details.open = false`.
     3. Park the form with `foodsPage.append(editForm)` and set `editing = null`.
   - Submit handler:
     1. `preventDefault()`. Return early if `editing` is null.
     2. `const r = updateSavedItem(state.saved, id, readDraft(editForm))`.
     3. If `r` is a string, set `editError = r` and `foodsStatus = ""`, then return. Focus
        stays where it is, the same as the create path.
     4. If `r === state.saved` (the id is gone), `closeEdit(); renderSaved(); savedHeading.focus()`.
     5. Otherwise:
        - `state = { ...state, saved: r }; saveState(state);`
        - `closeEdit(); renderSaved();`
        - `foodsStatus.textContent = editedFoodText(<new name>)`
        - `focusRow(savedList, id, savedHeading)`
   - Cancel (`#edit-cancel`, `type="button"`): read `id`, then
     `closeEdit(); focusRow(savedList, id, savedHeading)`.
   - `focusRow(list, id, fallback)`: loop over `list.children` and compare `li.dataset["id"]`.
     **Never build a CSS selector from an id**, because ids from storage are arbitrary strings
     (`coerceState` accepts any non-empty string). Focus that li's summary if the li is not
     hidden, otherwise `fallback`.
   - `renderSaved()` (main.ts:375-379) must call `if (editing) closeEdit();` **before**
     `replaceChildren`. Otherwise the form is detached along with the old `<li>`.
9. **Search**:
   - Add `const mealSearch = el<HTMLInputElement>("meal-search")`.
   - `applySearch()` stays one function. `foodSearch.value` filters `savedList` and drives
     `savedEmpty`. `mealSearch.value` filters `mealList` and `mealBuilder` and drives
     `mealsEmpty`, `mealBuilderEmpty` and `builderEmptyText(state.saved.length, mealQuery)`.
   - Both inputs get an `input` listener that calls `applySearch`.
10. Keep `commitAdd` (main.ts:159-166) free of `renderSaved()`/`renderGoals()`. Two pinned tests
    rely on that, and it is what keeps focus on a row's Add button after a tap.

### `index.html`

1. Delete lines 144-157 (the `<h2 id="meals-heading">`, `#meal-list`, `#meals-empty` and
   `#meal-new` block) and line 159 (`<h2 id="foods-heading">`). Change line 160 to
   `aria-labelledby="saved-heading"`.
2. Line 141-142: `placeholder="Search foods" aria-label="Search foods"`. Replace the comment at
   line 140 with one that says it filters only foods.
3. After `</details>` of `#saved-new` (line 176), still inside `#page-foods`, add the
   parked edit form:

```html
        <!-- One edit form for the whole list. It ships hidden here and main.ts moves it into
             the row being edited, then back here when the edit ends. -->
        <form id="edit-form" class="edit-form" hidden novalidate>
          <label>Name <input name="name" autocomplete="off" required /></label>
          <div class="grid4">
            <label>Protein <input name="protein" inputmode="decimal" placeholder="0" autocomplete="off" /></label>
            <label>Carbs <input name="carbs" inputmode="decimal" placeholder="0" autocomplete="off" /></label>
            <label>Fat <input name="fat" inputmode="decimal" placeholder="0" autocomplete="off" /></label>
            <label>Alcohol <input name="alcohol" inputmode="decimal" placeholder="0" autocomplete="off" /></label>
          </div>
          <p class="note" id="edit-note">Meals already built and past log entries keep the old numbers.</p>
          <div class="edit-actions">
            <button type="submit" class="add">Save</button>
            <button type="button" id="edit-cancel">Cancel</button>
          </div>
          <p class="error" id="edit-error" role="alert"></p>
        </form>
```

   The note must stay on ONE source line, because raw-text `toContain` is whitespace sensitive.
   The name `<input>` must not carry `inputmode`. pwa.test.ts:125 reads the *first*
   `<input name="name"`, which is still the one in `#saved-form` because it comes first in the
   document.
4. Add the new section between `#page-foods` (ends at line 177) and `#page-goals`:

```html
      <section id="page-meals" class="page" hidden aria-labelledby="meals-heading">
        <h1 class="page-title" id="meals-heading" tabindex="-1">Meals</h1>
        <p class="status" id="meals-status" aria-live="polite"></p>
        <input id="meal-search" class="search" type="search" placeholder="Search meals"
               aria-label="Search meals" autocomplete="off" enterkeyhint="search" />
        <ul id="meal-list" class="saved" aria-labelledby="meals-heading"></ul>
        <p class="note" id="meals-empty">No meals yet.</p>
        <details id="meal-new"> … existing #meal-form block from lines 148-156, unchanged … </details>
      </section>
```

5. Tab bar (lines 232-257): add `<a class="tab" id="tab-meals" href="#meals">` with an
   `svg.tab-icon` (same attribute string as the others, `focusable="false"`) and
   `<span class="tab-label">Meals</span>`. Order it per §0. A suitable glyph is three stacked
   rounded rects:
   `<rect x="3" y="4" width="18" height="4" rx="1.5" /><rect x="3" y="10" width="18" height="4" rx="1.5" /><rect x="3" y="16" width="18" height="4" rx="1.5" />`.
6. Comments at lines 29, 39 and 128-131 say "four"; make them five. **Do not write** any of
   these literals in a comment: `aria-live=`, `class="status"`, `role="alert"`,
   `role="status"`, `<section`, `class="tab"`, `class="page" hidden`, `inputmode="decimal"`,
   `href="#`. Each one is counted across the whole file.

### `src/style.css`

All new rules must start at column 0 as `selector {`, so the `rule()` helpers can find them.

- `#tabbar`: `repeat(4, 1fr)` → `repeat(5, 1fr)` (line 140). Nothing else in the rule changes.
- `#edit-form[hidden] { display: none; }`. Without it, `form { display: grid }` (line 420)
  beats the `hidden` attribute and the parked form shows at the bottom of Foods.
- `.saved > li { align-items: start; }`. This overrides `align-items: center` only for list
  rows, so Add stays on the top line when the panel opens. The pinned `.saved li,` rule stays
  textually intact, and `.log-entry` is unaffected.
- `.row-more > summary { cursor: pointer; min-height: 2.75rem; padding: 0.1rem 0; }`. Leave
  out `display: flex` and `display: grid`: Safari has a long record of ignoring them on
  `<summary>` ([SO 64126184](https://stackoverflow.com/questions/64126184/flexbox-not-working-on-summary-tags-safari-browser),
  [SO 60637407](https://stackoverflow.com/questions/60637407/safari-not-honoring-display-property-for-summary-element)).
  Keep the native disclosure marker. Inside the summary, the name `<span>` stays inline (so it
  shares line 1 with the marker) and the meta `<span>` gets `display: block`.
- `.row-menu { display: flex; flex-wrap: wrap; gap: 0.25rem; margin-top: 0.25rem; }` and
  `.row-menu[hidden] { display: none; }`. That is the same trap as above, and the menu is
  hidden while the edit form is open.
- `.edit-form { margin-top: 0.4rem; }`. It overrides the `form` rule's 0.75rem and saves 6px.
- `.edit-form .grid4 { grid-template-columns: repeat(2, minmax(0, 1fr)); }`. The panel column
  is about 257px, so this lays the four fields out as two rows of two.
- `.edit-actions { display: flex; gap: 0.4rem; }`.
- Optional: change `#meal-new` (line 359-361) from `margin-top: 0.25rem` to `1rem`, like
  `#saved-new`. Its comment ("so meals and foods share the first screen") is obsolete either
  way.
- Do not use `transition:` or `@keyframes`, and no `font-size` below 1rem on any input.

### Tests: see §6 for count changes and §9 for new cases. New unit file: `tests/foods.test.ts`.

### `README.md`

- "four short pages" (line 3) → five.
- Describe Foods and Meals as separate tabs, and say a food can be edited without changing
  meals already built or past log entries.
- Line 20 gains `#meals` in the hash list.

### `AGENTS.md`

The coder appends the one bullet the spec requires: the five pages, the row disclosure pattern
and the edit semantics. Plus §12 if the orchestrator wants it.

## 5. DOM structure for compact rows

I chose `<details>` as the row's **text column**, with the summary showing the name and
numbers, and Add as its own grid column. The obvious alternative, a "More" summary in the
button column, traps the open panel in a column about 60px wide. That is too narrow for the
meal parts line or the edit form. With the layout below, the panel gets about 257px at 375px.

```
li  [data-id][data-search]            grid: minmax(0,1fr) auto   (.saved li, — pinned)
├── details.row-more                  column 1
│   ├── summary                       ≥44px tall; the row's focus target ("row control")
│   │   ├── span.name                 inline, so the native ▸ marker sits beside it
│   │   └── span.meta (display:block) "P 40 · C 55 · F 12 g · 520 kcal"  (+ " · A 14" when alcohol > 0,
│   │                                  via savedSummary; kcal span keeps class item-kcal)
│   └── div.row-menu                  only rendered while open
│       ├── [meal only] p.meta        mealSummary(meal), e.g. "Eggs ×2 · Toast"
│       ├── button.edit  "Edit"       aria-label "Edit <name>"          (food only)
│       └── button.remove "Delete"    aria-label "Delete saved food <name>" / "Delete meal <name>"
│       (#edit-form is appended here, after .row-menu, while editing)
└── button.add "Add"                  column 2; aria-label unchanged
```

- Two controls are visible when collapsed (summary and Add). The summary exposes its
  expanded/collapsed state natively, and its accessible name is the name plus the numbers,
  which is what the user sees, so label-in-name holds. Do not put `aria-label` on the summary.
- Build everything with `createElement` and `textContent`. Do not use the `name` attribute
  (exclusive accordion) on these `<details>`; see §11.
- `.row-text` and `.row-actions` are no longer needed for these two lists. Leave their CSS,
  because builder and log rows still use `.row-text`.

## 6. Pinned counts: exact changes

Values are for base (A) and real for the markup in §4. Put a one-line comment beside each
change naming what was added.

| File:line (12f8b66) | Assertion | Now | New | Why |
| --- | --- | --- | --- | --- |
| markup.test.ts:6 | `ROUTES` | 4 entries | 5 (`"meals"` added) | drives page-/tab- ids, href counts, per-page polite loop, notice-outside loop |
| markup.test.ts:9-57 | `REQUIRED_IDS` | — | add `meals-heading` (already `el()`'d at main.ts:485 but missing), `meals-status`, `meal-search`, `meal-new`, `edit-form`, `edit-note`, `edit-error`, `edit-cancel` | element contract |
| markup.test.ts:135 | `class="page" hidden` | 3 | 4 | `#page-meals` |
| markup.test.ts:149 | `class="tab-label"` | 4 | 5 | Meals tab |
| markup.test.ts:150 | tab-icon string | 4 | 5 | Meals tab |
| markup.test.ts:153 | focusable headings | 4 ids | + `meals-heading` | |
| markup.test.ts:306-310 | per-page status table | 3 rows | + `["meals","meals-status"]` | |
| markup.test.ts:316 | `aria-live=` | 4 | 5 | `#meals-status` |
| markup.test.ts:321 | `class="status"` | 4 | 5 | `#meals-status` (update the comment's list) |
| markup.test.ts:323 | `role="alert"` | 4 | 5 | `#edit-error` (adjust, saved, meal, goals, edit) |
| markup.test.ts:400 | `role="status"` | 1 | **1 (unchanged)** | notice only |
| markup.test.ts:407-409 | notice "leaves the pinned per-page region counts" | 4/4/4 | 5/5/5 | same three counts |
| markup.test.ts:418-421 | "adds no fifth page, route or tab" | tab 4, `<section` 5 | rewrite as "has exactly five pages, routes and tabs": `class="tab"` 5, `<section` 6 (five pages + today-log), `class="page"` 5, `ROUTES.length` 5 | |
| pwa.test.ts:124 | `inputmode="decimal"` | 11 | 15 | 4 edit fields (4 add + 4 saved + 3 goals + 4 edit) |
| markup.test.ts:327-334 | confirmations | — | keep all; add `mealsStatus.textContent = addedMealText(`, `mealsStatus.textContent = savedMealText(`, `mealsStatus.textContent = deletedFoodText(`, `foodsStatus.textContent = editedFoodText(` | |

Unchanged and still must pass:
- `aria-current="page"` 1, `role="img"` 4, `bar-fill` 4.
- `kcalGoalInput…` 3 and `setInterval` 1.
- `.saved li,` `minmax(0, 1fr) auto`, and `.saved .name,` `overflow-wrap: anywhere`.
- `id="saved-heading" tabindex="-1"`.
- `focusAfterDelete` with `:not([hidden])`.
- `applySearch` body with `mealBuilderEmpty`/`builderEmptyText(`.
- `item-kcal`/`calories(item)` in main.ts.
- The `name` attributes test (markup.test.ts:70-72).

`class="tab"` does not match `class="tab-label"`, and `class="page"` does not match
`class="page-title"`, so these counts are exact.

## 7. Focus rules

| Action | Focus goes to |
| --- | --- |
| Tab change (hashchange) | the page `h1` (`HEADING_OF`), unchanged; not on first paint |
| Add on a food/meal row | stays on Add (no list rebuild) |
| Open/close a row disclosure | stays on the summary (native) |
| Edit | the edit form's Name input |
| Save, valid | that food's row `<summary>` after rebuild; `#saved-heading` if search now hides it |
| Save, rejected | unchanged (on Save); `#edit-error` announces via `role="alert"` |
| Cancel | that food's row `<summary>` (row not rebuilt; its disclosure closes) |
| Delete food / meal (after confirm) | visible `<summary>` now at the same index, else the last visible one, else `#saved-heading` / `#meals-heading` |
| Delete cancelled in confirm() | unchanged |

Content inside a closed `<details>` is not rendered, so it cannot take focus
([HTML spec, the details element](https://html.spec.whatwg.org/multipage/interactive-elements.html#the-details-element)).
That is why every "row control" target is the summary and never a button inside the panel.

## 8. Vertical budget at 375×667

These are CSS box-model sums from the 12f8b66 stylesheet. No browser was used for this
estimate. The Safari-tab content budget is 568 − 53 − 16 = **499px**; installed it is
647 − 53 − 16 = 578px.

- Row height, collapsed:
  - summary: 23.2px first line (marker + name at 16px × 1.45) + 19.7px meta + 3.2px padding
    = 46.1px, floored at 44px.
  - li padding: 12.8px.
  - Total ≈ **59px**, plus a 6.4px gap per row.
  - The text column is 343 − 20 (li padding) − 8 (gap) − about 58 (Add) ≈ 257px, minus about
    14px for the marker. The longest common meta line, "P 40 · C 55 · F 12 g · 520 kcal"
    (≈223px at 0.85rem), fits on one line. Today it wraps at about 187px when Delete shares the
    column, so rows get shorter.
- **Foods**:
  - Fixed parts: h1 46.8 + empty status 4 + search 56 + `#saved-new` (16 + 44) 60 = 166.8.
  - Each row costs 65.2. Five rows give 486px, which **fits**. Six rows give 551px, which
    scrolls, but the heading, search and first five rows stay visible, as the spec allows.
  - An empty list is about 190px. A visible status line adds 19.7px.
- **Meals**:
  - Fixed parts: h1 46.8 + status 4 + search 56 + `#meal-new` (4 + 44) 48 = 154.8.
  - Five rows give 475px, which fits. With the optional 1rem `#meal-new` margin it is 487px.
- **Open row**:
  - Edit/Delete panel: +48px.
  - Editing a food, in the 257px panel with a 2×2 grid: form margin 6.4 + name 67.7 + 9.6 +
    grid 143.4 + 9.6 + note 2 lines 39.4 + 9.6 + actions 44 + 9.6 + error margin 8 ≈ 347px,
    so the row is about 406px. Editing the first row puts Save and Cancel about 15px below the
    fold in a Safari tab; installed, it fits. Accepted: focus on Name scrolls the form into
    view, and the iOS keyboard covers half the screen during editing anyway.
- **Tab bar**: unchanged at 53px, with 5 × 75px targets.

## 9. Test plan

`tests/foods.test.ts` (new, node, no DOM):
- **`parseFoodDraft`, valid input**:
  - Trims the name.
  - An 81-character name is stored as 80.
  - Blank amounts become 0.
  - `"12.34"` becomes 12.3.
  - `"2000"` is accepted.
- **`parseFoodDraft`, rejections**:
  - `""` and `"   "` return `FOOD_NAME_ERROR`.
  - `"-1"` protein returns `amountFieldError("protein")`. Grams never go negative.
  - `"2000.1"` fat returns `amountFieldError("fat")`.
  - `"abc"` carbs returns `amountFieldError("carbs")`.
  - `"1e9"` alcohol returns `amountFieldError("alcohol")`.
  - Order: a blank name plus a bad protein gives the name error; a bad protein plus a bad
    alcohol gives the protein error.
- **`updateSavedItem`, success** on `[a, b, c]`, editing `b`:
  - Returns a new array (`not.toBe`).
  - `result[1].id === b.id`, so the position is kept.
  - `result[0]` is `a` and `result[2]` is `c` (`toBe`).
  - The input array and `b` deep-equal their `structuredClone` snapshots.
- **`updateSavedItem`, rejections**: each rejection from the list above returns the same
  string and leaves the input deep-equal to its snapshot.
- **`updateSavedItem`, edge cases**:
  - Unknown id returns `toBe(saved)`, even with an invalid draft.
  - Duplicate ids: only the first match is replaced.
  - The 0-floor and the 2000 g cap hold through edit.
- **Isolation**: build an `AppState` with a meal made from `b` (via `buildMeal`) and a day
  whose log has an entry labelled `b.name`. After
  `{ ...state, saved: updateSavedItem(state.saved, b.id, draft) }`, `meals` and `days`
  `toEqual` the snapshots, and the meal part keeps the old grams. `coerceState(JSON.parse(JSON.stringify(next)))`
  keeps the edited item, which shows the shape is unchanged.
- **Copy**: `editedFoodText("Oats") === "Updated Oats."`.

`tests/markup.test.ts` (new cases, beyond §6):
- **Sections**:
  - `#page-meals` has `class="page"`, `hidden` and `aria-labelledby="meals-heading"`.
  - `id="meals-heading" tabindex="-1"`.
  - `id="meals-status" aria-live="polite"` sits inside `#page-meals`.
  - `#meal-list`, `#meal-new`, `#meal-search` and `#meal-builder` are inside `#page-meals`
    and absent from `#page-foods`.
  - `#saved-list`, `#saved-new`, `#food-search` and `#edit-form` are inside `#page-foods`.
- **New-item forms**: the strings `<details id="saved-new">` and `<details id="meal-new">`
  appear exactly as written, with no `open`.
- **Search labels**: `#food-search` has placeholder and aria-label "Search foods";
  `#meal-search` has "Search meals".
- **Edit form**:
  - `<form id="edit-form"` with `hidden` and `novalidate`.
  - `id="edit-note"` contains `keep the old numbers` and mentions meals and log entries.
  - Contains one `type="submit"` and `id="edit-cancel"` with `type="button"`.
  - Holds 4 `inputmode="decimal"`.
- **Tab order**: tab ids appear in the chosen order (see §0).
- **main.ts**:
  - Contains `meals: "meals-heading"`.
  - The `clearStatuses` body contains `mealsStatus`.
  - Contains `parseFoodDraft(` and `updateSavedItem(`, and no longer contains
    `"Give the food a name."`.
  - Contains `createElement("details")` and `createElement("summary")`.
  - The `focusAfterDelete` body contains `summary`.
  - The `renderSaved` body calls `closeEdit()` before `replaceChildren`.

`tests/pwa.test.ts` (new cases):
- `rule("#edit-form[hidden]")` contains `display: none`.
- `rule(".row-menu[hidden]")` contains `display: none`.
- `rule("#tabbar")` contains `repeat(5, 1fr)`.
- `rule(".row-more > summary")` contains `min-height: 2.75rem` and no `display: flex` or
  `display: grid`.

Gates: `npm run build`, `npm test`, and `npm run check:sw`, which must report no failures. On
12f8b66 a healthy run reports 19/19.

Manual / ux-qa, with Playwright from `/tmp/pw` outside the repo as AGENTS.md records:
- At 375×568 and 320×568, check five 44px tabs and the reload/back behaviour of `#meals`.
- Check the focus path for each row in §7, with and without an active search.
- Edit a food used in a meal: Today's log and the meal's numbers do not change, and the
  builder shows the new kcal.
- Reload after an edit: the change persists and keeps its position.
- iOS input zoom: computed `font-size` is ≥16px on every edit field.

## 10. Risks

Data
- None to storage. The `SavedItem` shape, keys and `STATE_VERSION` are unchanged, and
  `saveState` writes the whole state as it does today.
- A rebuild of the list while editing discards the open edit (§4.8). That happens only after
  a create or delete elsewhere. It loses typing, never stored data. Documented and accepted.
- `builderServings` is keyed by id, so servings picked in the builder survive an edit and
  start using the new numbers. That is expected.
- Meal search hides builder rows without dropping their picked servings. The old shared search
  behaved the same way; keep it.

Security
- Every new string goes through `textContent` or `setAttribute`.
- Row lookup by id must iterate over the children, never call `querySelector(\`[data-id="${id}"]\`)`.
  Stored ids are untrusted, and a quote in one would throw or match the wrong row.

UX and accessibility
- The `hidden` attribute loses to author `display` on `form` and `.row-menu` (§4 CSS). Without
  the two `[hidden]` rules, the parked form or the menu shows on screen permanently.
- Focus can never land inside a closed `<details>` (§7).
- Safari ignores flex/grid on `<summary>` (§4 CSS).
- **Comment traps**:
  - Whole-file counts (§4 index.html item 6).
  - The `history`/`chart`/`calendar` ban in main.ts: for example, write "past log entries",
    never "log history".
  - The edit-note copy must stay on one source line.
- "One compact line" read literally would need single-line ellipsis truncation, which undoes
  the long-name wrapping fix (#12) and fails WCAG 1.4.10 at 320px. I read it as one compact row
  of at most two text lines, about 59px tall.
- If the coder lands on base (B), the spec's tab order fails the owner's pinned order test.

## 11. Open questions and the default chosen

1. **Which base and tab order?** (A) uses the spec order: Today, Add, Foods, Meals, Goals.
   (B) uses Today, Foods, Meals, Add, Goals. The orchestrator decides (§0).
2. **One static edit form or one per row?** One static `#edit-form` in `index.html`, moved
   into the row being edited. It keeps the markup testable and the counts deterministic, and
   reuses `field()`.
3. **Where is the disclosure?** The summary is the row's text column (§5), not a "More"
   button. It is native, needs no toggle script, and gives a full-width panel.
4. **Unknown id versus an invalid draft?** The id is checked first, so an unknown id is a
   no-op returning the same array.
5. **Status copy?** `editedFoodText(name)` returns `Updated ${name}.`. Meals keep the existing
   `addedMealText`, `savedMealText` and `deletedFoodText`, written to `#meals-status`.
6. **Leaving Foods while editing?** The edit is left open, and nothing is discarded on a tab
   change.
7. **Focus after a rejected edit?** It stays put, the same as the create form.
8. **Escape cancels the edit?** Not built (YAGNI).
9. **Exclusive accordion with `<details name>`?** Not used, because it was not asked for.
10. **Should search text be cleared on a tab change?** No, matching today's behaviour.
11. **`#meal-new` spacing?** Optional change to 1rem; either value fits the budget.

## 12. Durable facts for AGENTS.md (not appended: wrong branch, see §0)

Proposed bullet, for the orchestrator to append once the base is settled:

> 2026-12-08 — `form { display: grid }` (style.css) beats the `hidden` attribute exactly like
> the list rows do, so any form that ships or parks `hidden` needs its own
> `#id[hidden] { display: none; }`; same for any flex/grid panel toggled with `hidden`.
> Content inside a closed `<details>` is not rendered and cannot take focus, so a
> focus-restore target in a disclosure row must be the `<summary>`, not a button in the panel.
> Safari ignores `display: flex|grid` on `<summary>`; style it as a block. The 2026-12-07
> bullet about `applySearch`/`focusAfterDelete` is stale for those two functions: both were
> fixed by 12f8b66 (main.ts:264-269, 621-644). The meal-delete focus code at main.ts:536-539
> still did not skip hidden rows. `meals-heading` was `el()`'d in main.ts but missing from
> `REQUIRED_IDS`.
