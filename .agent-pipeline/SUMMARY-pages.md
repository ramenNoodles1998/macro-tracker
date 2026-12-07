# SUMMARY — pages + tabs + linked goals (run suffix `-pages`)

Branch: `agent/pages-tabs`. Base: `main`. Decision: **PASS** on round 2 of a 3-round budget.
Not pushed, no PR opened (the task forbade both). Never merged.

## Decision

| round | coder commit | blocking in | gate decision |
| --- | --- | --- | --- |
| 1 | `56d7c6e` | 1 × P1 | FIX |
| 2 | `4f4a890` | 0 | **PASS** |

`.agent-pipeline/gate-pages-2.json` is the authority: `decision: "PASS"`, `blocking: []`,
`escalation_reasons: []`. `history-pages.json` records `round 1 -> 1 blocking`,
`round 2 -> 0 blocking`, so the blocking count went to zero rather than churning.

## Commits on this branch

```
4f4a890 fix(pages): per-page confirmations, calorie step cap, Goals page fits an SE
56d7c6e feat(app): four hash-routed pages, linked goals, accessible goal bars
42d025e pipeline(research): plan pages+tabs, linked goals and goal bars
95efeee docs(agents): replace one-screen principle with few-short-pages principle
```

## Gate commands, measured on `4f4a890`

| check | before (`95efeee`) | after |
| --- | --- | --- |
| `npm test` | 162 passed, 4 files | **326 passed, 4 files** |
| `npm run build` | clean | clean |
| `npm run check:sw` | 19/19 | **19/19** |
| `package.json` / `package-lock.json` vs `main` | — | **zero diff** |

All 162 pre-existing tests still pass unmodified. `git diff --numstat` on the three changed test
files shows additions only across both rounds (358/0, 146/0, 60/0 then 113/0, 70/0, 41/0): no
assertion was deleted, weakened or inverted, and there is no `.skip`/`.only`/`.todo`.

`src/storage.ts`, `src/sw.js`, `vite.config.ts`, `vitest.config.ts`, `tsconfig.json`,
`tests/storage.test.ts`, `public/` and `infra/` have a **zero diff** across the whole run (the
security stage proved it by file hash, not by a quiet diff). That is what keeps the v1 -> v2
migration, the `macro-tracker:state:v2:corrupt` quarantine and the scoped-cache/`ignoreVary`
service worker provably intact.

## Requirement 0 — the product principle (done before any code)

`AGENTS.md` commit `95efeee`: both "one screen, no router, no charts, no history UI" bullets are
struck through and marked SUPERSEDED 2026-12-06 with their dates kept, and a new ACTIVE bullet
records the owner's replacement principle. Additions only; nothing was rewritten. All three review
stages were told to judge against the ACTIVE bullet, and none filed "it has pages/bars" as a
defect.

## What was delivered

**Linked goals.** Only the three macro goals are stored, in whole grams. `goalCalories(g)` is
always `round(4p + 4c + 9f)`, so there is no calorie field in state, no new storage key and no
migration — editing a macro goal moves the calorie goal immediately. Editing the calorie goal runs
`splitCalories(goalShares(g), target)`: clamp the target to `[0, 8000]`, clamp each macro's share
at 0 and renormalise over the survivors (which *is* the proportional spill-over), convert kcal back
to grams at 4/4/9, round to whole grams, clamp to `[0, 2000]`, then display `goalCalories(result)`
rather than the typed number. All three goals at 0 falls back to 30/40/30. `8000 / 4 === 2000`, the
per-field gram ceiling, so the calorie clamp can never fight the gram clamp. Steps are 50 kcal and
5 g. Rounding drift from the typed calorie value peaked at 7 kcal against an asserted bound of 11,
and `#goals-hint` discloses it.

Independently re-measured by the reviewer over a 4929-state sweep: "+" decreased the goal 0 times,
"-" increased it 0 times, 0 negative grams, 0 non-integer grams, 0 states where the four numbers
disagree.

**Bars.** Four `div` + `span` bars with `role="img"` and a live `aria-label` from `barLabel()`
(`Protein 120 of 160 g, 40 g left`), fill capped at 100%, over-goal signalled three ways — fill
colour, a 45° hatch, and note text ending in "over" — so never by colour alone. Unset goal gets a
dashed track. Alcohol is a number with no bar and no goal.

**Pages.** Four `<section class="page">` blocks in one `<main>` behind `<nav id="tabbar">` with
four `<a href="#…">` links. Routing is `location.hash` plus one `hashchange` listener: no router
library and no `history.*` call, so an empty, unknown or mixed-case hash renders Today and leaves
the URL alone. Pages toggle with the `hidden` attribute, which also drops the inactive page out of
the tab order and the accessibility tree. Focus moves to the active page's `<h1 tabindex="-1">` on
a route change, not on first paint. The tab bar is fixed with
`padding-bottom: calc(4px + env(safe-area-inset-bottom, 0px))` and 44 px targets.

No new runtime or dev dependency of any kind.

## Blocking findings resolved, per round

### Round 1 — 1 blocking (P1), fixed in `4f4a890`

- **`foods-add-no-visible-feedback`** (`src/main.ts`, functionality, raised by ux-qa). `commit()`
  wrote only nodes inside `#page-today` and `#page-add`, both carrying `hidden` while the route is
  `foods`, and `.page[hidden] { display: none }`. So tapping Add on the Foods page produced no
  on-screen change and no announcement, and a second tap silently double-added the food.
  **Fix:** one `aria-live="polite"` status line per page (`#add-status`, `#foods-status`,
  `#goals-status`), with the confirmation sentences as pure functions in `src/macros.ts` so they
  are unit tested with no DOM. Statuses are cleared on route change.
  **Verified independently by two stages:** `aria-live=` appears exactly 4 times, one per page
  section, each in the correct section; every handler on Add, Foods and Goals was traced to a node
  inside the page the user is looking at; the double-add is now visible because the sentence
  changes (tap 1 "Today 488 kcal", tap 2 "Today 976 kcal"). Deliberately safe from competing live
  regions because three of the four are always inside a `hidden` ancestor, and
  `.status:empty { min-height: 0 }` collapses an empty region **without** `display: none`, so the
  screen reader has it registered before text arrives.

Four P2s from round 1 were also closed in the same commit, each re-verified:
`goal-step-above-cap` (the calorie "+" button lowered an above-cap goal in 106 of 180 states; now
a true identity no-op above the cap), `goal-field-stale-on-reject`, `blank-calorie-goal-false-alert`,
and `goals-page-overflows-375x667` (Goals recomputed at 448 px against a 568 px Safari-tab budget,
120 px of slack, with the required rounding disclosure kept and pinned by a test).

### Round 2 — 0 blocking

No stage found a P0 or P1. The reviewer's mutation testing caught 12 of 15 injected faults,
including reverting `stepCalorieGoal` and moving `#foods-status` into the wrong page.

## Security posture

0 P0, 0 P1 across both rounds. Scanners actually run on `4f4a890`: semgrep 1.188.0
(`p/javascript p/typescript p/xss p/secrets`) → 0 findings over 7 files; `npm audit --json` → 0
vulnerabilities across 83 deps; lockfile audit → 84 packages, 0 missing `integrity`, no registry
outside npmjs.org, `hasInstallScript` only on the pre-existing optional `fsevents`.

The new confirmation sentences interpolate a saved **food name**, which is user input. Hostile-input
testing (15 payloads × 3 functions: script tags, attribute breakout, `__proto__`, `constructor`,
lone surrogate, RTL override, embedded CRLF, format specifiers, 10 000 chars, NUL,
`javascript:`) produced 0 throws, 0 non-strings and no prototype pollution. No HTML-parsing sink
exists anywhere in `src/` (`innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `eval`,
`new Function`, `srcdoc`, `DOMParser` all absent); names reach the DOM only through `textContent`
and `setAttribute("aria-label", …)`. Hash routing is allowlist-only, so `location.hash` never
reaches a selector, URL or storage key.

## Backlog (P2/P3, nothing blocking) — file as ONE follow-up issue

No GitHub issue was created because this run was told not to push. Copy this checklist verbatim
into a single follow-up issue.

App code, this feature:

- [ ] P2 `goals-error-persists-after-repaint` — `src/main.ts:115`. `#goals-error` is not cleared on
      a route change, so the Goals page can show a red `role="alert"` describing text that is no
      longer on screen. Clear `goalsError` next to `clearStatuses()`.
- [ ] P2 `foods-success-leaves-stale-error` — `src/main.ts:173`. The Foods Add/Delete handlers
      clear `adjustError` (which lives on the **Add** page) and never clear `#saved-error` on their
      own page, so "Give the food a name." can sit next to "Added Chicken bowl: …". One-line
      asymmetry; Add and Goals already do it correctly.
- [ ] P2 `unbounded-user-text-in-status-line` — `src/style.css:239`. `.status` omits
      `overflow-wrap`, which the repo already applies to the only other node rendering a food name.
      The name is also unbounded at entry: the 80-char `sanitizeName` runs only on the storage read
      path, so a long name shows in full in-session and shrinks to 80 after a reload. Add
      `overflow-wrap: anywhere`, plus `maxlength="80"` and a `.slice(0, 80)` at entry.
- [ ] P3 `foods-save-confirmation-above-fold` — `index.html:140`. `#foods-status` sits above the
      list, so the "Saved X." for the form inside `<details>` can land off-screen.
- [ ] P3 `confirms-no-op-goal-step` / `goal-step-noop-announced-as-saved` — `src/main.ts:144-145`.
      Above the 8000 kcal cap the "+" no-op still announces "Goals saved: …". The number correctly
      does not move, but a blocked tap reads as a success. (Two stages filed the same behaviour.)
- [ ] P3 `unreachable-near-cap-guard` — `src/macros.ts:450`. The trailing
      `sign === 1 && goalCalories(next) < current` clause cannot fire (0 firings across ~283k
      sweep states and 19,733,450 exhaustive near-cap states). Dead branch whose comment implies a
      real case; delete it or correct the comment.
- [ ] P3 `legacy-decimal-goal-disagrees` — `src/macros.ts:307`. A legacy half-gram stored goal
      makes `#goal-kcal` differ from `4p + 4c + 9f` by 0.5 until the first edit.
- [ ] P3 `blank-goal-inconsistent` — `src/main.ts:322`. A blank **macro** field commits 0; a blank
      **calorie** field restores the stored goal. Defensible and never leaves a box disagreeing,
      but pick one rule.
- [ ] P3 `goal-cap-inconsistent-on-load` — `src/macros.ts:269`. `coerceState` sanitizes goals at
      100000 g while `normalizeGoals` documents 2000 g, so a hand-edited localStorage can render a
      1.7 M kcal goal. Display-only, self-heals on the first edit.
- [ ] P3 `adjust-label-contains-value` / `label-contains-live-total` — `index.html:86,90`. The Add
      page read-back sits inside the field label, so each input's accessible name changes on every
      commit.
- [ ] P3 `calorie-step-aria-label-overstates` — `index.html:166`. The calorie step buttons announce
      "by 50" but move the derived total by up to 54.
- [ ] P3 `live-region-reannounce-on-route` — `index.html:33`. Un-hiding Today may re-announce all
      four bars.

Pre-existing, found incidentally, not caused by this work:

- [ ] P2 `food-name-silent-truncation` — `src/main.ts:281`. A long food name displays in full then
      silently truncates to 80 characters on reload. Same root cause as the P2 above.
- [ ] P2 `tocontain-assertion-matches-wrong-occurrence` — `tests/markup.test.ts:290`. Two bare
      `toContain` assertions are satisfied by a second occurrence of the same string elsewhere in
      `main.ts`, so deleting the `applyStep` confirmation or the macro reject-branch field restore
      leaves all 326 tests green. Production code is correct; the guards are weaker than they read.
      Use the `count()` helper the file already uses on the adjacent line.
- [ ] P2 `unverified-remote-installer-in-privileged-job` — `.github/workflows/agent-pipeline.yml:47`.
      `curl … | bash` plus unpinned `pipx install semgrep` and an unverified gitleaks tarball, in a
      job holding write permissions and `KIRO_API_KEY` whose downstream job auto-merges to main.
      semgrep rates it ERROR/Blocking. **Highest-value item on this list.**
- [ ] P3 `mutable-action-tag` — `.github/workflows/deploy.yml:31` and 6 more. Pin actions to a SHA.
- [ ] P3 `aws-account-id-in-repo` — `infra/README.md:1`.
- [ ] P3 `no-content-security-policy` — `infra/site.yaml:107`. Containment only here: no injection
      sink, no network call, no secret. Any CSP must keep `style-src 'unsafe-inline'` or the goal
      bars flatten, since the bar width is an inline style attribute.

## Escalation

None. The gate recorded no escalation reasons in either round and the round budget was not
exhausted (passed on 2 of 3).

## Known limits of this verification

- **No headless browser exists on this machine** and Playwright must not be installed, so every
  layout claim is CSS box-model arithmetic, not a render. Calculated page heights at 375×667
  against a 568 px Safari-tab budget: Today 537, Add 500 (541 with an error plus a status), Goals
  448 (529 worst case), Foods 540 at 5 foods and 603 at 6 — Foods scrolling when long is explicitly
  allowed by the ACTIVE principle.
- The back gesture, real focus movement on tab change, VoiceOver announcements and rendered bar
  fill widths are asserted at source and unit level only.
- Highest-value human checks, in order: (1) `#goals` at 375×667 in Safari — compare
  `document.documentElement.scrollHeight` against `window.innerHeight`, predicted 448 vs 568, then
  trigger an error and a confirmation together, predicted 529; (2) VoiceOver on Foods, tap Add
  twice and confirm both taps announce with a different kcal total; (3) Foods — save with an empty
  name, then tap Add on another food and look for the stale red error; (4) Goals — type 1200 into
  Carbs then tap the calorie "+" repeatedly and confirm the number never drops; (5) type `abc` into
  a goal field, tab away, switch tabs and back.
