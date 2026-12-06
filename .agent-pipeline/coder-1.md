# Coder — round 1

Branch: `agent/simple-macro-counter`. No pushes, no PR, no work on main.

## Input note

`.agent-pipeline/research.md` does not exist and `.agent-pipeline/findings/` is empty
(`.agent-pipeline/round` = 1). I read every file I changed and worked from the task requirements
plus `AGENTS.md`. Where the two could conflict, `AGENTS.md` won — see "Decisions" below.

## What changed

| File | Change |
| --- | --- |
| `src/macros.ts` | Rewritten. All pure logic: kcal factors, `adjust` (the single clamp-at-0 point), `addItem`, `progressFor`/`macroProgress`, `localDay`/`dayFor`/`setDay`, `parseGrams`/`parseStep`, display formatters, `coerceState`, `migrateV1`. No DOM, no storage, no implicit `new Date()` in logic paths that tests need to pin. |
| `src/storage.ts` | Rewritten. Versioned keys `macro-tracker:entries:v1` (read-only) and `macro-tracker:state:v2`. `loadState` migrates v1 once, guarded by the presence of v2. Keeps the injectable `store: Storage` parameter. |
| `src/main.ts` | Rewritten as thin wiring: lookups by id, one `state`, `commit()`, `render()`, handlers for the 8 +/- buttons, the drink button, both forms and per-row add/delete. `createElement`/`textContent` only. |
| `index.html` | Rewritten as the one screen: four number cards, saved foods, goals. Static structure so `main.ts` stays thin. |
| `src/style.css` | New. Linked from `index.html` (see "Decisions"). |
| `tests/macros.test.ts` | Rewritten for the new API, 62 cases. |
| `tests/storage.test.ts` | New, 17 cases. |
| `tests/markup.test.ts` | New, 40 cases: the `index.html` element-id contract plus an `innerHTML` guard. |
| `tests/raw.d.ts` | New. Types `*?raw` imports locally so no dependency is added. |
| `AGENTS.md` | Appended to `## Learned` only. Nothing above it touched. |
| `README.md` | Description now matches the app. Commands unchanged. |

## Requirement coverage

1. Today's numbers — `#protein-value`/`#carbs-value`/`#fat-value` at 2.6rem, `#kcal` from
   `calories()` with 4/4/9/7. Tests: `calories` (5 cases).
2. Manual adjust — typed amount plus `+`/`−` per number; empty field uses a 5 g step
   (`parseStep`). `adjust()` clamps at 0. Tests: `adjust` (9 cases, including subtract-past-empty
   for all four numbers and no-mutation).
3. Saved foods — name + P/C/F + optional alcohol, one-tap `Add`, `Delete` behind a confirm,
   persisted in `state.saved`. Tests: `addItem`, `coerceState` saved-item sanitising.
4. Alcohol — its own number at 7 kcal/g, `#drink-add` adds `STANDARD_DRINK_GRAMS` (14). It appears
   in no goal. Tests: alcohol kcal, standard drink, `macroProgress` key set, markup test asserts
   `#goals-form` contains no alcohol field.
5. Goals — three gram goals, `goalText` renders `120 / 150 g`, `remainderText` renders
   `30 g left` / `20 g over` / `goal met`; a 0 goal reads `no goal set`. Tests: `progressFor`
   (5 cases), label tests.
6. Days — keyed by local date; an unseen day reads as zeros, so the reset needs no scheduler. Past
   days stay in `state.days` and nothing renders them. `checkDayRollover` handles a page left open.
   Tests: `localDay`, "daily rollover" (3 cases).
7. Storage — v1 flat array folds into per-day totals, migration runs only when v2 is absent, v1 is
   never written or removed. Tests: `migrateV1` (8 cases incl. malformed/empty) and the whole
   `storage.test.ts` (fresh install, migration, no double-count, unparsable v1/v2, throwing store).
8. Principle recorded in `AGENTS.md` under `## Learned`, appended.

## Decisions

- **The v1 key is left in place instead of being backed up and deleted.** I first wrote
  backup-to-`:v1:backup`-then-`removeItem`. The pre-existing `## Learned` entry in `AGENTS.md`
  states the opposite rule: "an old key is a backup, not garbage. The v1 key stays in place after
  migration; nothing ever writes or deletes it." Leaving v1 untouched satisfies "preserved as
  backup" more strongly (the original bytes are never rewritten), is less code, and one fewer key
  can disagree. Followed the repo memory.
- **CSS via `<link rel="stylesheet" href="/src/style.css">`**, not `import "./style.css"`:
  `tsconfig.json` sets `types: ["vitest/globals"]`, which excludes `vite/client`, so a side-effect
  CSS import fails `tsc --noEmit` with TS2882.
- **No DOM test environment added.** Neither jsdom nor happy-dom is installed and adding one is a
  new dependency. `tests/markup.test.ts` reads `index.html` and `src/main.ts` as text to guard the
  element-id contract. I mutation-checked it: renaming `id="fat-bar"` fails 2 of its cases.
- **`<progress>` bars for goals** are native elements, no dependency, and hidden when no goal is
  set. If a reviewer reads them as a "chart", they are the cheapest thing to delete.
- Kept the simplicity budget: no history view, no editing a saved item, no undo, no export, no
  alcohol goal, no calorie goal, no new dependencies.

## Verification

```
$ npm run build
> tsc --noEmit && vite build
vite v8.4.1 building client environment for production...
✓ 7 modules transformed.
dist/index.html                 5.60 kB │ gzip: 1.22 kB
dist/assets/index-D_-vUzrW.css  2.65 kB │ gzip: 1.03 kB
dist/assets/index-Ck6ytcDj.js   6.65 kB │ gzip: 2.70 kB
✓ built in 63ms

$ npm test
> vitest run
 ✓ tests/storage.test.ts (17 tests) 12ms
 ✓ tests/markup.test.ts (40 tests) 10ms
 ✓ tests/macros.test.ts (62 tests) 25ms
 Test Files  3 passed (3)
      Tests  119 passed (119)
```

No linter is configured in `package.json` beyond `tsc`, which the build runs.

## Not verified

The app was not opened in a browser this round; there is no DOM runtime available to the pipeline.
Behavioural checks on the live page (tap targets, focus handling after a delete, the rollover
interval) are left to ux-qa.

## Disputed

Nothing. There were no incoming findings this round.
