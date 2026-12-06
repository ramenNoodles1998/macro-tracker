# Coder — round 1: iPhone / Home Screen web app

Branch `agent/iphone-pwa`, diffed against `agent/simple-macro-counter` (`fc74a69`). Input:
`.agent-pipeline/research-iphone.md`. No push, no PR, `main` untouched. No dependency added:
`package.json` and `package-lock.json` are unchanged.

## What landed

| file | change |
| --- | --- |
| `vite.config.ts` | **new.** `base` from `VITE_BASE` (default `/`, normalised to leading+trailing `/`) and the `macros-service-worker` plugin that emits `dist/sw.js` |
| `src/sw.js` | **new.** The hand-written worker template, 63 lines including comments |
| `src/vite-env.d.ts` | **new**, one line, so `import.meta.env` typechecks |
| `public/manifest.webmanifest` | **new.** `name: "Macros"`, `display: standalone`, theme colour, all URLs relative |
| `public/apple-touch-icon-180.png` | **new**, 462 bytes, generated |
| `scripts/make-icon.mjs` | **new.** Regenerates the icon with only `node:zlib`, so the committed binary is reproducible |
| `scripts/check-sw.mjs` | **new.** Drives `dist/sw.js` against a running server to prove the offline flow (see below) |
| `index.html` | `<head>` only: `viewport-fit=cover`, `color-scheme`, two `theme-color`, three apple metas, manifest + apple-touch-icon links |
| `src/style.css` | safe-area padding on `main`, 16px/44px fields, scheme tokens + a light palette |
| `src/main.ts` | 15 appended lines: the registration block |
| `vitest.config.ts` | `css: true` — see **Deviations** |
| `tests/pwa.test.ts` | **new**, 32 tests |
| `README.md` | `## Use it on your iPhone` plus the `VITE_BASE` and `Cache-Control: no-cache` notes |
| `AGENTS.md` | research's 5 dated bullets, committed as part of this change |

`src/macros.ts`, `src/storage.ts`, `tests/macros.test.ts`, `tests/storage.test.ts`,
`tests/markup.test.ts`, `tests/raw.d.ts`, `tsconfig.json`, `package.json` and
`package-lock.json` are untouched. `git diff` on the `<body>` of `index.html` is empty, so there is
no new screen and no markup change (AC7).

## Gate: tests and build

```
$ npm test
 ✓ tests/storage.test.ts (20 tests) 11ms
 ✓ tests/pwa.test.ts (32 tests) 13ms
 ✓ tests/macros.test.ts (63 tests) 28ms

 Test Files  4 passed (4)
      Tests  161 passed (161)
   Duration  207ms

$ npm run build          # tsc --noEmit && vite build
vite v8.4.1 building client environment for production...
✓ 7 modules transformed.
dist/sw.js                      2.67 kB
dist/index.html                 6.85 kB │ gzip: 1.74 kB
dist/assets/index-umTJOFOu.css  3.50 kB │ gzip: 1.29 kB
dist/assets/index-z4jwjucn.js   7.24 kB │ gzip: 2.93 kB
✓ built in 65ms
```

129 baseline tests + 32 new = 161, all green. `tsc --noEmit` is clean (it is the first half of
`npm run build`, which exited 0).

Each new test fails without its change. Measured, not assumed — I swapped each file for its
`agent/simple-macro-counter` version and reran `npx vitest run tests/pwa.test.ts`:

```
old src/style.css + old index.html  -> Tests  14 failed | 18 passed (32)
      (the 4 env(safe-area-inset-*) cases, the 16px field case, the colour-scheme case,
       the viewport case, the 5 head-tag cases and the theme-color pair case)
old src/main.ts                     -> Tests   1 failed | 31 passed (32)
      (the registration case)
src/sw.js and vite.config.ts absent -> Error: ENOENT ... '../src/sw.js'; Test Files 1 failed
```

The two CSS regression guards (`--field-border: #6b7686`, `.saved li { flex-wrap: wrap }`) pin the
previous round's accessibility fixes rather than new behaviour.

## Requirement 1 — installable, and the icon

```
$ node scripts/make-icon.mjs
wrote 462 bytes
$ file public/apple-touch-icon-180.png
public/apple-touch-icon-180.png: PNG image data, 180 x 180, 8-bit/color RGB, non-interlaced
```

`file(1)` is third-party confirmation, and "8-bit/color RGB" means colour type 2, so the file has
no alpha channel at all — iOS composites icon transparency onto black, so an opaque source is the
only safe one. Re-running the script produces the same 462 bytes, so the committed binary is
reproducible from the committed script. Independent re-parse of the bytes:

```
$ node -e '...'   # signature + IHDR
sig ok: true
IHDR w/h: 180 180 depth 8 colourType 2
```

Status bar: `apple-mobile-web-app-status-bar-style` is `default`. The deprecated translucent value
is absent from `index.html`, and `tests/pwa.test.ts` asserts that it stays absent — it would force
light status-bar glyphs over the page, which cannot be legible in light mode. Dark mode is declared
with `<meta name="color-scheme" content="light dark">`, `:root { color-scheme: light dark }` and a
`theme-color` pair keyed on `prefers-color-scheme`.

## Requirement 2 — offline, and how it was verified

There is no browser in this toolchain and installing one would be a new dependency, so I verified
the worker two ways.

1. **Every precache URL really resolves**, under both bases, against `vite preview` (which serves
   the production build). This is the `cache.addAll` all-or-nothing failure mode:

```
$ VITE_BASE=/macros/ npx vite preview --port 4174
/macros/                        200 text/html
/macros/sw.js                   200 text/javascript
/macros/manifest.webmanifest    200 application/manifest+json
/macros/apple-touch-icon-180.png 200 image/png
$ curl -sSI http://localhost:4173/sw.js | grep -i cache-control
Cache-Control: no-cache
```

2. **`scripts/check-sw.mjs` executes the emitted `dist/sw.js`** with stubbed Service Worker globals
   (a Map-backed Cache Storage and a `fetch` that can be switched off) against the running preview
   server, and drives install → activate → offline fetch → online fetch:

```
$ npm run build && npx vite preview --port 4173 &
$ node scripts/check-sw.mjs http://localhost:4173/
ok   cache name is versioned (macros-v1-a2a8591d)
ok   install precached the shell (5 entries)
ok   install precached the hashed assets
ok   install precached the manifest and icon
ok   install calls skipWaiting
ok   activate deleted the stale macros cache
ok   activate kept the current cache
ok   activate left another origin tenant's cache alone
ok   activate calls clients.claim
ok   offline navigation serves the cached shell (6845 bytes)
ok   offline asset served from cache
ok   ignores non-GET
ok   ignores cross-origin
ok   online navigation hits the network

14/14 checks passed for base /

$ VITE_BASE=/macros/ npm run build && VITE_BASE=/macros/ npx vite preview --port 4174 &
$ node scripts/check-sw.mjs http://localhost:4174/macros/
ok   cache name is versioned (macros-v1-479b66fd)
... (same 14)
14/14 checks passed for base /macros/
```

The "offline navigation" check switches the stub `fetch` to throw, exactly as a dropped connection
does, and asserts the response body is the cached `index.html` (`<title>Macro Counter`). The
"another origin tenant's cache" check is the one that proves `activate` deletes only `macros-`
prefixed caches: Cache Storage is per origin, not per scope, so under a sub-path base an unrelated
app could share it.

Cache name carries a version: `macros-v1-<sha256-8 of the precache list>`. The two builds above got
different names (`a2a8591d` vs `479b66fd`) because the list differs, so any content change yields a
fresh cache and `activate` removes the old one.

Strategy, and why: navigations are network-first with a cached-shell fallback, so an online launch
always picks up the newest `index.html` and can never be pinned to an old build by its own cache;
hashed assets are cache-first, which is safe because a changed file gets a changed name.
`skipWaiting` + `clients.claim()` are safe here because the build has exactly one eagerly loaded JS
chunk and one CSS file — no dynamic `import()`, so there is no lazily fetched chunk to mismatch.

## Requirement 3 — phone layout

- `viewport-fit=cover`, and no `user-scalable`/`maximum-scale`, so pinch zoom still works
  (WCAG 1.4.4). Asserted in `tests/pwa.test.ts`.
- `main` uses `padding-*: max(1rem, env(safe-area-inset-*, 0px))` with
  `max(3rem, calc(env(safe-area-inset-bottom, 0px) + 2rem))` at the bottom. `max()` is what keeps
  375px portrait byte-identical to before: the portrait left/right insets are 0, so the computed
  padding stays 1rem and only the notch (landscape) and the home indicator ever win.
- Inputs: `font-size: 1rem` replaces `font: inherit`. That was the real iOS bug — 8 of the 12
  fields sit inside a `label { font-size: 0.85rem }` and computed to 13.6px, under the 16px
  threshold, so Safari zoomed the page on focus. `min-height: 2.75rem` (44px) brings fields up to
  the same tap target the buttons already had.
- `inputmode="decimal"` was already on all 11 numeric fields; a test now pins the count at 11 and
  asserts the `name` field does not have it, so it cannot silently regress.
- `prefers-color-scheme`: dark stays the default (zero visual change for current users) and a
  `@media (prefers-color-scheme: light)` block re-declares the tokens. The hard-coded `#0d0f15`
  field fill, `#2a3240`/`#36404f` button fills and `#06130f` accent ink became
  `--field-bg`/`--button-bg`/`--button-bg-hover`/`--accent-ink` so the light block has something to
  override. Measured with the WCAG 2 relative-luminance formula, light palette: `--text` 16.55 on
  `--bg` / 17.92 on `--card`, `--muted` 6.76 / 7.31, `--over` 5.90 / 6.39, `--danger` 5.98 / 6.47,
  `--text` on the button fill 14.45, white on `--accent` 5.25, `--field-border` 3.74 on the field
  fill. Every text pair clears 4.5:1 and every boundary clears 3:1.
- 375px / 430px: no layout rule changed except padding and field height, and both bases render the
  same one-column `.numbers` grid as before (`minmax(14rem, 1fr)` needs 448px for two columns).
  I could not measure this in a real viewport — no browser is installed — so the 375/430px and
  light/dark visual passes are left to ux-qa.

## Requirement 4 — VITE_BASE

```
$ npm run build && grep -E 'manifest|apple-touch-icon|crossorigin|stylesheet' dist/index.html
    <link rel="manifest" href="/manifest.webmanifest" />
    <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon-180.png" />
    <script type="module" crossorigin src="/assets/index-z4jwjucn.js"></script>
    <link rel="stylesheet" crossorigin href="/assets/index-umTJOFOu.css">

$ sed -n '/const CACHE/,/\];/p' dist/sw.js
const CACHE = "macros-v1-a2a8591d";
const PRECACHE = [
  "/",
  "/assets/index-umTJOFOu.css",
  "/assets/index-z4jwjucn.js",
  "/apple-touch-icon-180.png",
  "/manifest.webmanifest"
];

$ VITE_BASE=/macros/ npm run build && grep -E 'manifest|apple-touch-icon|crossorigin|stylesheet' dist/index.html
    <link rel="manifest" href="/macros/manifest.webmanifest" />
    <link rel="apple-touch-icon" sizes="180x180" href="/macros/apple-touch-icon-180.png" />
    <script type="module" crossorigin src="/macros/assets/index-CN4CszMr.js"></script>
    <link rel="stylesheet" crossorigin href="/macros/assets/index-umTJOFOu.css">

$ grep -o 'serviceWorker.register([^)]*)' dist/assets/*.js
serviceWorker.register(`/macros/sw.js`)

$ sed -n '/const CACHE/,/\];/p' dist/sw.js
const CACHE = "macros-v1-479b66fd";
const PRECACHE = [
  "/macros/",
  "/macros/assets/index-CN4CszMr.js",
  "/macros/assets/index-umTJOFOu.css",
  "/macros/apple-touch-icon-180.png",
  "/macros/manifest.webmanifest"
];

$ echo "macros-prefixed: $(grep -c '"/macros/' dist/sw.js)  bare /assets: $(grep -c '"/assets' dist/sw.js)"
macros-prefixed: 5  bare /assets: 0
$ grep -c '__PRECACHE__\|__CACHE_VERSION__' dist/sw.js
0
```

So all four base-sensitive URLs are right under both bases: the manifest link, the icon link, the
registration URL and every precache entry. The manifest itself uses only relative URLs (`"./"`),
because Vite copies `public/` files verbatim with no `%ENV%` substitution — a test asserts the
manifest contains no `%` and every URL member starts with `./`. The manifest spec resolves those
against the manifest's own URL, which is the base.

## Dev server not broken

```
$ npm run dev -- --port 5199
/                     -> 200
/manifest.webmanifest -> 200
/sw.js                -> 200 text/html      <- Vite's SPA fallback, not a worker
$ curl -sS http://localhost:5199/src/main.ts | grep -o 'if (import.meta.env.PROD[^{]*{'
if (import.meta.env.PROD && "serviceWorker" in navigator) {
```

Worth noting for the reviewer: in dev, `/sw.js` is **not** a 404 — the dev server's SPA fallback
answers it with `index.html` as `text/html`. An unguarded `register()` would therefore try to
install the HTML page as a worker and log a MIME-type error on every reload. The
`import.meta.env.PROD` guard (false in dev) is what prevents that, and the plugin is
`apply: "build"` so no worker is generated in dev at all. A developer who once loaded a preview
build keeps a worker registered for `localhost:4173`; `npm run dev` uses port 5173, a different
origin, and DevTools → Application → Service Workers → Unregister is the escape hatch.

## Deviations from the plan

**`vitest.config.ts` gained `css: true`.** §6 of the research file says not to touch
`vitest.config.ts`, and §8 says to guard `src/style.css` with `import css from "../src/style.css?raw"`.
Those two are incompatible: vitest does not process CSS by default, so a `?raw` import of a `.css`
file resolves to an **empty string** and every style assertion passes vacuously. Measured:

```
$ # probe test printing the imported length
raw len 0 inline len 0                        # default config
RAWLEN 5365 "/* Dark is the default palette, so the l"   # same import with css: true
```

`?inline` is empty too, and no query can dodge it (vite's CSS test matches on the path, before the
`?`). The alternatives were to drop the CSS guards entirely — leaving requirement 3's safe-area,
16px and `prefers-color-scheme` changes untested, which the brief forbids — or to read the file
with `node:fs`, which fails `tsc` with TS2591 for want of `@types/node`. One documented line in the
test config is the smallest option and it adds no dependency. The 129 existing tests are unaffected
(they pass unchanged).

**`scripts/check-sw.mjs` is a new file not in the research file's table.** The brief requires me to
state how I verified a first-load-then-offline flow under both bases. With no browser installed,
the only honest verification is to execute the emitted worker, and a committed script makes that
repeatable for the reviewer and ux-qa instead of being a claim in prose. It is a dev-only script,
has no dependency, and is not wired into `npm test` or the build.

Nothing in the plan is **Disputed**: both items above are additions the plan did not anticipate,
not disagreements with it.

## Known gaps for ux-qa

- Real-device checks are untested here: Home Screen install, the icon rendering after install (iOS
  caches it aggressively — re-add the app after an icon change), status-bar legibility in both
  appearances, 375px and 430px one-handed use, and a genuine airplane-mode reload in an installed
  web app.
- `theme_color`/`background_color` in the manifest are the dark values; a manifest has no
  media-query form, so a light-mode user gets a brief dark launch screen. Accepted (research §10.7).
- The `<progress>` goal bars and section order were left exactly as they were: no markup change.
