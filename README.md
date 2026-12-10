# Macro Counter

Personal, single-user macro counter. Deliberately tiny: five short pages behind a bottom tab
bar, no framework, no accounts, no server.

**Today** shows protein, carbs, fat and calories as a bar graph against their goals, plus
alcohol as a number. **Add** has +/- buttons for all four numbers (a number never drops below 0)
and a one-tap standard drink (14 g of alcohol). **Foods** holds saved foods you can add to today
with one tap, and **Meals** holds named groups of those foods, added as one entry. Each has its
own search, and each row keeps its less common actions (Edit and Delete for a food, Delete for a
meal) behind a tap on the row. Editing a saved food changes only that food: meals already built
and entries already in a day's log keep the numbers they were made with. **Goals** holds four linked values: calories, protein,
carbs and fat.

Calories are always derived from grams — 4 kcal/g for protein and carbs, 9 for fat, 7 for
alcohol. There is no calorie field anywhere, for today or for a goal's total. The calorie *goal*
is always `4 × protein + 4 × carbs + 9 × fat`, so editing a macro goal moves it immediately.
Editing the calorie goal works the other way: the new total is split across the three macros in
proportion to their current share of goal calories, which preserves your ratio, and each macro is
rounded to whole grams. Because of that rounding the total can settle a few kcal from the number
you typed; all four numbers still agree with each other exactly. A goal of 0 means "no goal".
Alcohol counts toward calories but never has a goal.

Each page is one URL hash — `#today`, `#add`, `#foods`, `#meals`, `#goals` — so reload, the back gesture
and a bookmark all work, and the installed app opens on Today.

The numbers reset at local midnight. Previous days stay in localStorage, and the Today page can
show any of them: the ‹ and › buttons beside the heading step one day at a time, and the date
button opens the phone's own date picker. A past day shows its bars and its log, measured against
your *current* goals (goals are not stored per day), and you can remove a wrong entry from it.
Adding food always goes to today, and tapping the Today tab always comes back to today.

**Scan nutrition label**, at the top of the New food form on Foods, fills in protein, carbs and
fat from a photo of a Nutrition Facts label (take one or pick one from the library). The text is
read on the phone by [Tesseract.js](https://github.com/naptha/tesseract.js) in a Web Worker; the
photo is never uploaded, and scanning works offline. Nothing is saved until you check the numbers,
type a name and tap Save food. When the label's calorie line was read too, the status line
compares it with the calories the scanned grams make, so a misread digit shows up. A flat, square,
well-lit photo reads best; a tilted one is retried at a few angles, and a curved or glare-covered
label may only give some of the numbers. The reader adds about 7 MB to the offline cache
(`public/eng.traineddata.gz` is the English `4.0.0_best_int` model from
`@tesseract.js-data/eng@1.0.0`, sha256 `45b4cb34…fcff91`).

The tabs run in order of use: Today and Foods get used at every meal, Add now and then for a
one-off number, and Goals is set once and rarely touched.

When the phone loses its connection, a notice appears above whichever page you are on: entries
still save on this phone, and a **Reconnect** button re-checks the network on demand and says
whether it came back. Nothing polls in the background, and the notice hides itself as soon as the
connection returns.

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
