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

To serve the app from a sub-path, set the base at build time:

    VITE_BASE=/macros/ npm run build

`VITE_BASE` is an absolute path and defaults to `/`. It drives the asset URLs, the manifest
and icon links, the service worker registration URL and the worker's precache list. Serve
`sw.js` with `Cache-Control: no-cache` so a new build is picked up.

## Use it on your iPhone

Open the URL in Safari, tap the Share button, then **Add to Home Screen**. The icon launches
the counter full screen with no browser chrome, and it keeps working with no signal: the first
load caches the app, and every later load works offline.

Installing it also protects the numbers. All of your data lives in this phone's browser
storage: there is no account, no server and nothing syncing anywhere, so deleting the app's
data loses the log. Safari clears script-writable storage, localStorage included, after seven
days of Safari use without visiting the site, and a plain tab or bookmark is subject to that.
A web app on the Home Screen counts its own days of use instead, so adding it is what keeps
your history from being evicted.
