# Pipeline summary — extremely simple personal macro counter

Branch: `agent/simple-macro-counter` (base `main`). Not pushed, no PR opened, nothing merged.
Rounds run: **2 of a 3-round budget.** Final decision: **PASS** (`.agent-pipeline/gate-2.json`).

Gates verified by the orchestrator after the final round: `npm test` 129 tests in 3 files passed,
`npm run build` clean (tsc --noEmit + vite build).

## Commits

| Commit | What |
| --- | --- |
| `8c10785` | feat: rework into an extremely simple one-screen macro counter |
| `7a1cf2b` | fix: keep an unreadable v2 record instead of silently zeroing today |
| `df51b4d` | fix: restore saved-list focus, field contrast and 320px reflow |

## Round 1 — decision FIX

Stages: research, code, then review / security / ux-qa in parallel. 24 findings total, 0 P0, 4 P1.
All nine acceptance criteria in `research.md` already passed functionally; the blockers were
accessibility and layout.

Blocking findings resolved in round 2:

- `saved-list-focus-loss` + `focus-lost-on-saved-list-rerender` (src/main.ts, P1, reported
  independently by review and ux-qa) — `render()` rebuilt every saved-item row on each commit, so
  activating Add or Delete from the keyboard destroyed the focused button and dropped
  `document.activeElement` to `<body>` (WCAG 2.4.3). Fixed by splitting `render()` into
  `renderTotals()` and `renderSaved()`: a one-tap Add now repaints only the numbers, and Delete
  calls `focusAfterDelete(row)`, which lands on the row that took the deleted index, the new last
  row, or the `#saved-heading` (`tabindex="-1"`) when the list empties.
- `input-boundary-contrast` (src/style.css, P1) — field borders measured 1.30:1 against the card,
  below the 3:1 non-text minimum (WCAG 1.4.11), and the four adjust fields have visually hidden
  labels, so the border was the only cue the field existed. Fixed with `--field-border: #6b7686`,
  re-measured at 3.57:1 on the card and 4.03:1 on the page across all nine fields.
- `saved-row-overflow-320` (src/style.css, P1) — at 320px a realistic 28-char food name clipped
  the Add and Delete labels and forced horizontal scrolling; a 200-char name stretched the document
  to 2749px (WCAG 1.4.10). Fixed with `flex-wrap: wrap`, `min-width: 0`,
  `overflow-wrap: anywhere` and `flex: 0 0 auto` on the buttons; re-measured
  `scrollWidth == clientWidth == 320`.

Three P2s were additionally authorized in round 2 because each was a correctness bug already
settled in `research.md`, and each was a one-line change:

- `implicit-default-step` — a blank adjust field silently added a hidden 5 g default while the
  alcohol field's placeholder advertised 14 g. Now a no-op with the hint `Enter grams first.`;
  `parseStep` was replaced by the pure `stepCommand`.
- `stale-today-on-rollover` — `commit()` wrote to a day string refreshed only every 30 s, so a
  press within 30 s of local midnight landed in yesterday's bucket, which has no UI. `commit()`
  now reads `localDay()` at write time.
- `agents-md-wrong-correction` — a Learned bullet described storage behaviour the code does not
  have (a `:v1:backup` key and a `removeItem` call, neither of which exists). Corrected by
  appending one dated bullet; AGENTS.md is additions-only across the whole task (48 added, 0
  removed).

## Round 2 — decision PASS

- review: empty findings array. Verified each fix against `HEAD~1` and confirmed no repaint path
  was lost, no test assertion weakened, and the AGENTS.md bullet matches `src/storage.ts`.
- security: empty findings array. semgrep (110 rules, 5 files), `npm audit` with and without dev
  deps, and a secret/entropy scan of the diff and tree all returned 0. No new dependencies
  (`package.json` and the lockfile are untouched), no HTML sink in the new focus code, and
  localStorage parsing is still total and prototype-pollution safe under hostile payloads.
- ux-qa: 27 scripted checks pass, axe-core reports 0 violations at 900px and 320px, and the three
  round 1 blockers are confirmed fixed with measurements and screenshots. 1 P2 and 1 P3, both
  non-blocking.

## Requirement coverage

| # | Requirement | Verified by |
| --- | --- | --- |
| 1 | Today's P/C/F big and readable, kcal at 4/4/9/7 | 10/10/10/10 renders `240 kcal`; macro numbers computed at 41.6px |
| 2 | Type an amount, add or subtract, never below 0 | +25/−25 correct on all four counters; subtracting past zero floors at exactly 0, never negative or NaN |
| 3 | Saved items: one-tap add, delete, persist | Save adds one row; one tap applies P40/C55/F12 leaving alcohol alone; Delete leaves totals alone; survives reload |
| 4 | Alcohol in grams, one-tap 14 g standard drink, no goal | `#drink-add` adds exactly 14 g and 98 kcal; no alcohol goal element and no alcohol field in the goals form |
| 5 | Goals with consumed/goal plus remaining or over | `112 / 150 g` + `38 g left`, `61 / 55 g` + `6 g over`, `goal met` on an exact match, `no goal set` at 0 |
| 6 | Local-day reset, past days kept, no history UI | Fake clock across midnight rolls to the new day and keeps the old bucket; no date picker, list, chart, canvas or svg in the DOM |
| 7 | Versioned localStorage, v1 migrated not dropped | v1 `[P5/C27/F3, P20/C0/F10, older]` migrates to P25/C27/F13; the v1 key stays byte-identical as the backup; a second load does not double; an unreadable v2 payload is parked at `macro-tracker:state:v2:corrupt` |
| 8 | "Extremely simple" principle in AGENTS.md | Dated bullet appended under `## Learned`, additions only |

## Backlog — one follow-up issue, not one per nit

Nothing below blocks this branch. Shippable as is.

P2

- [ ] `corrupt-v2-partial-no-backup` (src/storage.ts) — a v2 record that parses but is
      structurally wrong is reduced to empty state and then overwritten, with no `:corrupt` copy.
      Only reachable through external tampering, since `saveState` always emits well-formed JSON.
- [ ] `adjust-error-offscreen` (index.html) — the rejected-input message renders far below the
      control, off screen on a phone.
- [ ] `enter-key-no-op-in-adjust` (index.html) — pressing Enter in an adjust field does nothing;
      the user must reach for the + button.
- [ ] `saved-name-length-unbounded` (src/main.ts, same root cause as the `unbounded-name-input`
      security nit) — the name is capped at 80 chars on read but not on write, so a long name
      changes after a reload. Add `maxlength` and cap on save.
- [ ] `css-fix-untested` (tests/markup.test.ts) — the two CSS fixes that unblocked round 2 have no
      regression guard, which is exactly how they shipped broken in round 1. `tests/raw.d.ts`
      already declares `*?raw`, so two text assertions would pin them with no new dependency.

P3

- [ ] `progress-bar-scope-creep` / `added-complexity-vs-principle` — the `<progress>` bars,
      `window.confirm` and the 30 s interval exceed the simplicity budget in `research.md` §10,
      which excluded progress bars explicitly. First things to cut if anything is cut.
- [ ] `parse-step-zero-message` / `zero-rejected-message` — typing `0` is rejected with a message
      stating that 0 is allowed.
- [ ] `duplicate-live-region` / `overlapping-live-regions` — two polite live regions announce the
      same update twice, and one of them wraps all 13 adjust controls.
- [ ] `plus-minus-label-in-name` — the +/− glyph is not part of the buttons' accessible name.
- [ ] `stale-step-placeholder` — the adjust fields still show a greyed `5` / `14` placeholder now
      that an empty field is a no-op.
- [ ] `stale-goals-error` — the goals error stays on screen after the user moves on.
- [ ] `saved-id-collision` (src/macros.ts) — the positional `saved-${index}` id fallback can
      collide with a stored literal id, so one Delete removes two rows. Needs hand-edited
      localStorage; the normal path uses `crypto.randomUUID()`.
- [ ] `unused-v1entry-export` (src/macros.ts) — the exported `V1Entry` interface has no consumer.
- [ ] `missing-csp` (index.html) — no CSP meta tag. Defence in depth only; pre-existing, and
      nothing in the current code needs it.

## Escalations

None. No finding recurred across rounds, the blocking count went 4 → 0, and the round budget was
not exhausted.

## Note for the next run

`.agent-pipeline/research.md` §4 specifies an element-id contract that the landed code does not
use; §11 of the same file records the real ids and should be treated as authoritative. §11 also
claims the v1 key is removed after migration and a `:v1:backup` key is written — that is wrong.
`src/storage.ts` only ever reads the v1 key, as the last AGENTS.md bullet and
`tests/storage.test.ts` both record.
