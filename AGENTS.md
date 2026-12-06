# AGENTS.md

Long-lived memory for agents working in this repo. Read it first. Append to "Learned"; never rewrite.

## What this is
Personal single-user macro tracker. Vite + TypeScript (strict), no framework, Vitest for units.
Data lives in localStorage under a versioned key (`macro-tracker:entries:v1`); changing the shape
needs a migration, never a silent reset.

## Conventions
- Pure logic in `src/macros.ts` with unit tests; DOM code in `src/main.ts` stays thin.
- Build DOM with `textContent` / `createElement`, never `innerHTML` with user data.
- Dates are local `yyyy-mm-dd` strings (`toLocaleDateString("en-CA")`).
- Done means `npm run build` and `npm test` both pass.

## Pipeline
This repo runs the Kiro agent pipeline: see `.kiro/agents/pipeline-*.json` and `scripts/gate.py`.

## Learned
