# Pipeline summary — run `foods`: Foods and Meals tabs, editable saved foods

Branch: `agent/foods-redesign` (worktree `/home/roman/work/macro-tracker-foods`), base `12f8b66`
(option A from `research-foods.md` §0). Tab order per the task: Today, Add, Foods, Meals, Goals.

- Rounds run: **2** (max 3). Research was done before the run and skipped.
- Final decision: **PASS** (`gate-foods-2.json`).
- Not pushed, no PR or issue opened, main untouched.

## Rounds

| Round | Code commit | Gate | Blocking findings |
| --- | --- | --- | --- |
| 1 | `33d2252` feat(foods): split Meals into its own tab, compact disclosure rows, editable saved foods | FIX | 1 |
| 2 | `1b24874` fix(foods): focus the next visible row after delete with a search active | PASS | 0 |

### Blocking findings resolved

- Round 1 → fixed in round 2: **P1 `qa|src/main.ts|focus-after-delete-wrong-row-when-filtered`**.
  With a search active, the Foods and Meals delete handlers passed the row's index in the full list,
  but `focusAfterDelete` indexed visible rows only, so focus skipped one row too far. Fixed with the
  pure helper `focusIndexAfterDelete` (`src/macros.ts`) and `focusTargetAfterDelete` (`src/main.ts`),
  unit tested in `tests/focus.test.ts`. The browser check passed 43/43, and a negative control
  against 4885a22 shows the check catches the bug.

## Final verification (at 1b24874)

- `npm run build`: clean.
- `npm test`: 522 passed in 8 files (463 baseline + 59 new).
- `npm run check:sw`: 19/19.
- `src/sw.js`, `package.json`, `package-lock.json` unchanged from 12f8b66.

## Backlog (P2/P3, for one follow-up issue)

- [ ] P3 review `edit-draft-dropped-by-rerender` (src/main.ts): saving a new food while an edit is
      open silently discards the typed edit.
- [ ] P3 review `edit-open-across-route-change` (src/main.ts): an open edit survives a tab change
      and collapsing its row.
- [ ] P3 ux-qa `edit-survives-row-collapse` (src/main.ts): collapsing a row mid-edit hides the form
      but leaves the edit open (same root cause as the item above).
- [ ] P3 review `agents-md-extra-bullet` (AGENTS.md): two Learned bullets appended where the spec
      asked for one (the second is the researcher's held-back §12 bullet, as the orchestrator
      instructed; both accurate).
- [ ] P3 review `readme-unwrapped-line` (README.md:12, 23): two lines run to ~150 columns.
- [ ] P3 security `mutable-action-tag` (.github/workflows/deploy.yml): actions pinned to tags, not
      SHAs (existed before this branch).
- [ ] P3 security `no-content-security-policy` (index.html): no CSP declared (existed before this branch).

## Escalation

None.

## Merge note

`feat/past-days` (9f8caf8) pins the tab order Today, Foods, Add, Goals. This branch pins Today, Add,
Foods, Meals, Goals per the task. Merging both will conflict in `index.html` and
`tests/markup.test.ts`, so the owner has to choose the final order first.
