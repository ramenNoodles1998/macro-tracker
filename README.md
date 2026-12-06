# Macro Counter

Personal, single-user macro counter. Deliberately tiny: one screen, no framework, no accounts,
no server, no history UI.

Today's protein, carbs, fat and alcohol are four running numbers in grams. Adjust each one with
+/- (a number never drops below 0), add a saved food or meal with one tap, or add a standard drink
(14 g of alcohol). Total kcal uses 4/4/9/7 kcal per gram. Set a daily gram goal for the three
macros to see "consumed / goal" with how much is left or how far over. Alcohol counts toward kcal
but has no goal.

The numbers reset at local midnight. Previous days stay in localStorage, but nothing in the UI
shows them.

Data lives in the browser under versioned keys. The old `macro-tracker:entries:v1` log is migrated
into `macro-tracker:state:v2` on first load and then left untouched as a backup.

    npm install
    npm run dev        # http://localhost:5173
    npm test           # unit tests (vitest)
    npm run build      # typecheck + production build
