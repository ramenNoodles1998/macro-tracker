# Research — iPhone / Home Screen web app (round 1)

Branch: `agent/iphone-pwa` (confirmed: `git branch --show-current` → `agent/iphone-pwa`). Base for
the diff: `agent/simple-macro-counter` (HEAD `fc74a69`). Never switch to `main`, never push, never
open a PR.

**This file is new. `.agent-pipeline/research.md` belongs to the previous task and must not be
touched.** Coder log for this round: `.agent-pipeline/coder-iphone-1.md`.

## 0. Baseline, re-verified by me at 14:12 PST 2026-12-06 before any change

```
npm test      -> 3 files, 129 tests passed (vitest 5.1.2, 214ms)
npm run build -> tsc --noEmit clean; vite v8.4.1 built in 64ms
                 dist/index.html 5.62 kB, dist/assets/index-2xnW9kRR.css 2.77 kB,
                 dist/assets/index-CXzxKwlt.js 7.12 kB
```

Matches the orchestrator's baseline. Both green, so any later failure belongs to this work.

Pinned (package.json + installed binaries): node v22.22.1, typescript 7.0.2, vite 8.4.1,
vitest 5.1.2. **`node_modules/@types` contains only `chai`, `deep-eql`, `estree` — there is no
`@types/node`.** That single fact drives several decisions below.

## 1. Task restated

Make the existing one-screen macro counter comfortable on an iPhone, in Safari and installed to the
Home Screen:

1. installable: web app manifest (`name: "Macros"`, `display: standalone`, theme colour), a real
   180x180 opaque PNG `apple-touch-icon` committed under `public/`, `apple-mobile-web-app-capable`
   and `apple-mobile-web-app-title` meta tags, and a status-bar style that is readable in light
   **and** dark mode;
2. offline after first load: one hand-written service worker that precaches the built shell, cache
   name carries a version, old caches deleted on `activate`. No Workbox, no vite-plugin-pwa, no new
   dependency;
3. phone layout: `viewport-fit=cover` + `env(safe-area-inset-*)`, every tap target ≥ 44x44 CSS px,
   every input ≥ 16px so iOS does not zoom on focus, `inputmode="decimal"` on numeric inputs,
   usable one-handed at 375px and 430px, respects `prefers-color-scheme`;
4. hosting-agnostic: Vite `base` from `VITE_BASE`, default `"/"`; manifest URLs, the SW
   registration URL and the precache list all respect it. There is no `vite.config.ts` yet;
5. README: a short "Use it on your iPhone" section, including that data lives only on the phone and
   that Safari evicts storage for sites that are not installed.

Constraints carried over from `AGENTS.md`: one screen, no router, no framework, no new runtime
dependency, `textContent`/`createElement` only, `npm run build` + `npm test` both green.

## 2. Current state (read, not inferred)

### `index.html` (108 lines)

- `<meta name="viewport" content="width=device-width, initial-scale=1.0" />` (line 5) — **no
  `viewport-fit=cover`**.
- `<link rel="stylesheet" href="/src/style.css" />` (line 7) and
  `<script type="module" src="/src/main.ts">` (line 106). `tests/markup.test.ts` asserts both of
  these literal strings, so **do not change those two attribute values**. Vite rewrites them to
  base-prefixed hashed assets at build time (verified, §4).
- No manifest link, no apple-touch-icon, no apple meta tags, no `theme-color`, no `color-scheme`
  meta.
- Four `article.num` cards (protein, carbs, fat, alcohol), each with `#<key>-value`, `#<key>-goal`,
  `#<key>-bar`, `#<key>-note` and a `.adjust` row of `#<key>-amount` + `#<key>-sub` + `#<key>-add`;
  then `#drink-add`, `#adjust-error`, the saved-foods section (`#saved-heading[tabindex="-1"]`,
  `#saved-list`, `#saved-empty`, `#saved-form`, `#saved-error`) and `#goals-form` / `#goals-error`.
- **`inputmode="decimal"` is already on all 11 numeric inputs** (4 adjust, 4 saved-food macro
  fields, 3 goal fields). The only input without it is `name="name"` at line 80, which is correct.
  Requirement 3's `inputmode` clause is already satisfied; the coder must not regress it.

### `src/style.css` (247 lines) — audit against requirement 3

| Requirement | Status today | Evidence |
| --- | --- | --- |
| base font 16px | **ok** | `body { font: 16px/1.45 system-ui, -apple-system, … }` line 22 |
| tap targets ≥ 44px (buttons) | **ok** | `button { min-width: 2.75rem; min-height: 2.75rem }` lines 140-141 = 44px at a 16px root |
| tap targets ≥ 44px (inputs) | **fails** | `input` (lines 122-130) has `padding: .55rem .6rem` and no `min-height` → ≈ 40.8px tall |
| inputs ≥ 16px | **fails for 8 of 12 inputs** | `input { font: inherit }` line 128. The 4 `.adjust` inputs inherit 16px from `body`, but the 5 `#saved-form` inputs and 3 `#goals-form` inputs sit inside `<label>` which sets `font-size: 0.85rem` (line 179) → computed **13.6px → iOS Safari zooms the page on focus** |
| safe-area insets | **fails** | `main { padding: 1rem 1rem 3rem }` line 28; no `env(` anywhere in the file |
| `prefers-color-scheme` | **fails** | `:root` is a hard-coded dark palette, `color-scheme: dark` line 11; the file contains **no `@media` rule at all** |
| 375px / 430px reflow | **ok** | `.numbers` is `repeat(auto-fit, minmax(14rem, 1fr))`; at 375px the content box is 343px so it is one column, same at 430px (two columns need ≥ 448px). `.grid4` is `minmax(6rem, 1fr)` → 3 columns at 343px, wraps the 4th |
| `.saved li` reflow | **ok — do not regress** | `flex-wrap: wrap` line 199 + `.saved li button { flex: 0 0 auto }` line 222 + `overflow-wrap: anywhere` line 211, all added by the previous round for WCAG 1.4.10 at 320px |
| field contrast | **ok — do not regress** | `--field-border: #6b7686` line 10. Measured: 3.57:1 on `--card`, 4.03:1 on `--bg`, 4.16:1 on the input fill `#0d0f15` |

Current dark-palette contrast, measured (my script, WCAG 2.x relative-luminance formula):
`--text`/`--bg` 16.85, `--text`/`--card` 14.95, `--muted`/`--card` 6.47, `--danger`/`--bg` 6.11,
`--over`/`--card` 7.63, `--accent`/`--card` 8.04, `#06130f` on `--accent` 9.26. All pass 4.5:1.
Note the existing design already has a low button-fill-to-background ratio (`#2a3240` vs `#11131a`
= 1.44:1); the control is identified by its 11.7:1 label text. That is pre-existing and accepted —
**not** a new regression, do not file it as one and do not "fix" it by redesigning the buttons.

### `src/main.ts` (238 lines)

Thin DOM layer. `el(id)` throws on a missing id (line 27-31). `window.setInterval(checkDayRollover,
30_000)` and `document.addEventListener("visibilitychange", checkDayRollover)` at lines 232-233,
then `fillGoalsForm(); render();`. No `import.meta` use anywhere today. The SW registration is the
only thing that needs adding here — append it at the end, after `render()`, and do not touch the
rest.

### `src/storage.ts`, `src/macros.ts`

Pure logic + localStorage only. **Nothing in this task needs to change in either file.**

### Tests (129 across 3 files)

- `tests/macros.test.ts` (63), `tests/storage.test.ts` (20) — untouched by this task.
- `tests/markup.test.ts` (46) reads `../index.html?raw` and `../src/main.ts?raw` as **text** and
  asserts the element-id contract, the two asset paths, `innerHTML` absence, and that
  `main.ts` contains none of the words `history`, `chart`, `calendar` (lower-cased comparison).
  **Trap: a comment or identifier containing "history" or "chart" in `src/main.ts` fails an
  existing test.** Keep SW code out of `main.ts` beyond the registration call, and don't write the
  word "chart"/"history" in it.
- `tests/raw.d.ts` declares `module "*?raw" { const content: string; export default content }`,
  with a comment explaining it exists because `types` excludes `vite/client`. `?raw` imports are
  therefore already available to new tests for **any** file extension, including `.css`, `.js`,
  `.webmanifest` and `.ts`.
- `vitest.config.ts`: `{ test: { globals: true, include: ["tests/**/*.test.ts"] } }`. No
  `environment` → tests run in **node**; jsdom and happy-dom are not installed. All new tests must
  be text-level or pure-function level.

### `tsconfig.json`

```json
{"compilerOptions":{"target":"ES2022","module":"ESNext","moduleResolution":"Bundler","strict":true,
"noUncheckedIndexedAccess":true,"lib":["ES2022","DOM"],"types":["vitest/globals"],
"skipLibCheck":true,"noEmit":true},"include":["src","tests"]}
```

`include` is `["src","tests"]`, so `vite.config.ts` and `vitest.config.ts` are **never
typechecked** — verified: the repo builds clean today and my probe added a deliberately broken
`src/sw-template.js` without `tsc` noticing (`allowJs` is false, so `.js` under `src/` is also
invisible to `tsc`).

## 3. iOS / Safari facts, with primary sources (December 2026)

Current shipping release is **Safari 27.2** (webkit.org/blog/18515, "WebKit Features for Safari
27.2"); 27.3 is in beta (webkit.org/blog/18541). So the install base spans iOS 27.x, iOS 26.x and a
tail of iOS 18.x and older.

### 3.1 Is `apple-mobile-web-app-capable` still needed? Yes, keep it.

- iOS 26 and later: *"Now, we are revising the behavior on iOS 26 and iPadOS 26. By default, every
  website added to the Home Screen opens as a web app. … Simply put, there are now zero
  requirements for 'installability' in Safari."* — WebKit, *WebKit Features in Safari 26.0*,
  <https://webkit.org/blog/17333/webkit-features-in-safari-26-0/#every-site-can-be-a-web-app-on-ios-and-ipados>.
  The same section confirms the manifest is still honoured: *"If you include a Web Application
  Manifest with your site, the benefits it provides will be part of the user's experience. If you
  define your icons in the manifest, they're used."*
- iOS 16.4 → 18.x: standalone mode requires **either** the meta tag **or** manifest
  `display: standalone`/`fullscreen`: *"any website with a Manifest file that sets the `display`
  member to `standalone` or `fullscreen` will open as a web app… If there is no manifest file
  configured to request web app behavior (and no `meta` tag marking the site as web app capable),
  then that website will be saved as a Home Screen bookmark."* — WebKit,
  <https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/>.
- Manifest `display` has been read since iOS 11.4; manifest `icons` since iOS 15.4 (same post);
  `apple-touch-icon` wins when both are present: *"If you do both, `apple-touch-icon` will take
  precedence over the Manifest-declared icons."*

**Decision:** ship both the manifest (`display: standalone`) and
`<meta name="apple-mobile-web-app-capable" content="yes">`. Requirement 1 asks for both, it costs
one line, and it is the only thing that gets standalone mode on iOS ≤ 18. Also add
`<meta name="mobile-web-app-capable" content="yes">`? **No** — it does nothing on iOS and nothing
in Chrome beyond the manifest. Skip it (simplicity budget).

### 3.2 Status bar: use `default`, never `black-translucent`

Apple's normative description of the three values (*Safari Web Content Guide → Configuring Web
Applications*,
<https://developer.apple.com/library/archive/documentation/AppleApplications/Reference/SafariWebContent/ConfiguringWebApplications/ConfiguringWebApplications.html>,
and *Supported Meta Tags*,
<https://developer.apple.com/library/archive/documentation/AppleApplications/Reference/SafariHTMLRef/Articles/MetaTags.html>):
*"If content is set to default, the status bar appears normal. If set to black, the status bar has
a black background. If set to black-translucent, the status bar is black and translucent. If set to
default or black, the web content is displayed below the status bar. If set to black-translucent,
the web content is displayed on the entire screen, partially obscured by the status bar. The
default value is default."*

Why not `black-translucent`:
- it forces light status-bar glyphs over your own content, so a light colour scheme gets white
  glyphs on a near-white background — unreadable, which is exactly what requirement 1 forbids;
- WebKit logs *"black-translucent is a deprecated apple-mobile-web-app-status-bar-style value.
  Support for this value will be removed in a future release."* (reported since iOS 13, e.g.
  <https://stackoverflow.com/questions/58171234>);
- since iOS 26.1 WebKit draws a system blur/scrim over the status-bar area for
  `black-translucent` Home Screen web apps and the page cannot turn it off (WebKit bugs 317153 and
  301994, as reproduced in <https://github.com/autobrr/qui/issues/2520> and
  <https://github.com/anomalyco/opencode/issues/56969>).

With `default`, iOS keeps the status bar out of the web content and picks its own glyph colour from
the system appearance, so it is legible in both schemes with no work from us. `apple-mobile-web-app-status-bar-style`
also has no effect at all unless standalone mode is active (Apple, same page), so it is harmless in
the browser.

Additionally declare dark-mode support properly, which is what actually makes the surrounding
browser/OS chrome match in 2026:
- `<meta name="color-scheme" content="light dark">` plus `:root { color-scheme: light dark }` —
  WebKit explicitly calls this the way to declare support and says not to inject it later via JS:
  *"Be sure to declare dark mode support using the `color-scheme` meta tag in your HTML head and/or
  by setting the `color-scheme` property on `:root` or `body` in your CSS. Don't wait to inject this
  information later via JavaScript."* — *Introducing Adaptive Dark Mode*,
  <https://webkit.org/blog/18541/introducing-adaptive-dark-mode/>. That post also notes that for
  pages which signal `light dark`, Safari 27.3's Adaptive Dark Mode *"does not change a thing"* —
  i.e. declaring it keeps our palette ours.
- a pair of `theme-color` metas with `media="(prefers-color-scheme: light|dark)"`. Note that on
  Safari 26+ the browser UI tint is sampled from the page's own background rather than from
  `theme-color`; keeping the metas is still correct for Safari 15–18 and non-Safari browsers and
  costs two lines.

### 3.3 Icons on iOS

- `<link rel="apple-touch-icon" sizes="180x180" href="…">` is the long-supported mechanism and
  takes precedence over manifest icons (WebKit 13878, quoted above). 180x180 is the iPhone @3x Home
  Screen size.
- iOS composites icon alpha onto black, and iOS 7+ applies its own rounded-rect mask, so the icon
  must be **fully opaque and square with no pre-rounded corners**. We guarantee opacity
  structurally by writing PNG colour type 2 (truecolour RGB) — the file has no alpha channel to get
  wrong.
- `purpose: "maskable"` is ignored by iOS (<https://progressier.com/ios-pwa-compatibility-audit>);
  Android is not a target here. Use a single `"purpose": "any"` entry. No SVG icon variant, no
  512x512, no `apple-touch-startup-image` (simplicity budget).

### 3.4 Why installing matters for our data (requirement 5)

ITP deletes all script-writable storage — explicitly including **LocalStorage** and **"Service
Worker registrations and cache"** — *"after seven days of Safari use without user interaction on
the site"*. And: *"Web applications added to the home screen are not part of Safari and thus have
their own counter of days of use. Their days of use will match actual use of the web application
which resets the timer. We do not expect the first-party in such a web application to have its
website data deleted."* — WebKit, *Full Third-Party Cookie Blocking and More*,
<https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/>.

That is the sentence the README section must paraphrase: all of this app's data is in
`localStorage` on that one phone, and leaving it as a Safari tab risks a seven-day eviction.

## 4. Vite 8 `base`, verified empirically

I built a throwaway probe at `/tmp/viteprobe` symlinking this repo's `node_modules`, so every
result below is from **vite 8.4.1 as installed here**.

`vite.config.ts` used for the probe:

```ts
import { defineConfig, loadEnv } from "vite";
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  return { base: env.VITE_BASE || "/" };
});
```

`VITE_BASE=/sub/ vite build` produced:

```html
<link rel="manifest" href="/sub/app.webmanifest" />
<link rel="apple-touch-icon" sizes="180x180" href="/sub/icon.png" />
<meta name="probe-base" content="/sub/" />
<script type="module" crossorigin src="/sub/assets/index-C1H2MkfM.js"></script>
<link rel="stylesheet" crossorigin href="/sub/assets/index-W1erjkBN.css">
```

Confirmed facts:

1. **`public/` references in `index.html` are rewritten with `base` automatically.** `href="/app.webmanifest"`
   became `href="/sub/app.webmanifest"`; the icon link likewise. So the HTML needs **no** manual
   base handling — plain absolute `/manifest.webmanifest` and `/apple-touch-icon-180.png` are right.
2. **`/src/style.css` and `/src/main.ts` keep working** under a sub-path base; they are bundled to
   base-prefixed hashed assets. `tests/markup.test.ts`'s literal assertions stay valid.
3. **`import.meta.env.BASE_URL` is inlined as a literal**: the built JS contains `var e='/sub/'` and
   `navigator.serviceWorker.register(`${e}sw.js`,{scope:e})`. Docs:
   *"`import.meta.env.BASE_URL`: {string} the base url the app is being served from. This is
   determined by the `base` config option."* — <https://vite.dev/guide/env-and-mode>.
4. **`%CONST%` HTML replacement works** (`%VITE_BASE%` → `/sub/`), per *"Any properties in
   `import.meta.env` can be used in HTML files with a special `%CONST_NAME%` syntax"* (same page).
   We do not need it, because of (1). Prefer `%BASE_URL%` over `%VITE_BASE%` if it is ever wanted,
   because `BASE_URL` is always defined while `VITE_BASE` may not be.
5. **`public/` files are copied verbatim with no substitution.** I put
   `{"name":"probe","start_url":"%BASE_URL%"}` in `public/app.webmanifest`; `dist/app.webmanifest`
   still contained the literal `%BASE_URL%`. **This is why the manifest must use relative URLs**
   (§5.2).
6. `vite dev` and `vite preview` both honour the base: `/` → 302, `/sub/` → 200, `/sub/sw.js` → 200
   served as `text/javascript` with `Cache-Control: no-cache`, and `/sub/app.webmanifest` → 200
   with `Content-Type: application/manifest+json` (Vite knows the `.webmanifest` extension, so no
   server config is needed for local testing).
7. `loadEnv(mode, process.cwd(), "")` with an empty prefix returns *all* env vars including
   `VITE_BASE` passed on the command line. Using an empty prefix is deliberate: `VITE_BASE` is a
   build-time path, not a secret, and nothing interpolates the rest of the environment into the
   bundle.

Relative vs absolute base and SW scope: a service worker's default scope is the directory of its
own script URL, and the maximum scope is bounded by that path
(<https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerContainer/register>). Emitting
`sw.js` at the **dist root** therefore gives scope `${base}` exactly, which is what we want and
needs no `Service-Worker-Allowed` header. A *relative* base (`base: "./"`) would make
`BASE_URL === "./"`, so `register("./sw.js")` would resolve against the current document URL
instead of the app root — fine for this single-page app but fragile. **Decision: `VITE_BASE` is an
absolute path and the config normalises it to start and end with `/`.** Document that in the README
line for `VITE_BASE`.

## 5. Design decisions

### 5.1 `vite.config.ts` (new file)

```
base      : from VITE_BASE via loadEnv, default "/", normalised to leading+trailing "/"
plugins   : [ serviceWorker() ]   // ~25 lines, defined inline in this file
```

The plugin, at `generateBundle` (build only, `apply: "build"`):

- reads `config.base` captured in `configResolved`;
- builds the precache list: `base` (the navigation URL) + `base + fileName` for every emitted
  bundle entry except `index.html` + `base + name` for every file read from `publicDir` with
  `readdirSync` (so the manifest and icon can never drift out of the list);
- derives a build fingerprint with `node:crypto` `createHash("sha256")` over the joined list, 8 hex
  chars;
- reads `src/sw.js` with `node:fs`, replaces `"__CACHE_VERSION__"` and the `["__PRECACHE__"]`
  literal, and `this.emitFile({ type: "asset", fileName: "sw.js", source })`.

Verified end to end in the probe. `VITE_BASE=/sub/ vite build` emitted:

```js
const CACHE = "macros-5cf385bf";
const PRECACHE = [
  "/sub/",
  "/sub/assets/index-DZaUjQU2.js",
  "/sub/assets/index-W1erjkBN.css",
  "/sub/app.webmanifest",
  "/sub/icon.png"
];
```

and the same build with no `VITE_BASE` emitted `"/"`, `"/assets/…"`, `"/app.webmanifest"`,
`"/icon.png"`. Cache name: `macros-v1-<hash8>` in the real thing (hand-maintained `v1` for a
human-readable version + the fingerprint so every build gets a fresh cache).

**Why generate the list at build time instead of hand-writing it:** Vite emits content-hashed
filenames (`assets/index-CXzxKwlt.js`), which a static file in `public/` cannot know. A SW that
precached only `index.html` would leave the JS and CSS uncached until a *second* load, so
"works offline after first load" would be false. Generating the list is the smallest thing that
makes requirement 2 actually true, and it is the only reason the plugin exists.

**Why node builtins in `vite.config.ts` are safe here:** `tsconfig.json`'s `include` is
`["src","tests"]`, so the config is never typechecked. **But if any test imports it, it is pulled
into the program and the typecheck breaks.** Verified:

```
$ tsc --noEmit        # with tests/sw.test.ts doing: import { swPlugin } from "../vite.config"
vite.config.ts(1,28): error TS2591: Cannot find name 'node:crypto'. … install @types/node …
vite.config.ts(2,30): error TS2591: Cannot find name 'node:fs'. …
vite.config.ts(18,66): error TS2591: Cannot find name 'process'. …
```

**So: no test may `import` from `vite.config.ts`.** Guard the plugin with text assertions on
`../vite.config.ts?raw` plus the build-output check in AC4/AC2 instead. Do not add `@types/node`.

### 5.2 `public/manifest.webmanifest` (new file)

All URL members **relative**, because public files get no substitution (§4.5) and manifest URL
members are resolved against the manifest's own URL
(<https://developer.mozilla.org/en-US/docs/Web/Manifest/Reference/start_url>). The manifest sits at
the base root, so `"./"` *is* the base — correct for `/` and for `/sub/` with zero build magic.

```json
{
  "name": "Macros",
  "short_name": "Macros",
  "id": "./",
  "start_url": "./",
  "scope": "./",
  "display": "standalone",
  "theme_color": "#11131a",
  "background_color": "#11131a",
  "icons": [
    { "src": "./apple-touch-icon-180.png", "sizes": "180x180", "type": "image/png", "purpose": "any" }
  ]
}
```

`theme_color`/`background_color` cannot vary by colour scheme in a manifest, so they take the dark
values (the app is dark-first and that is the launch-screen colour); the scheme-aware mechanism is
the `theme-color` meta pair in HTML. No `description`, no `orientation`, no `shortcuts`, no
`screenshots`, no `categories` — nothing iOS reads for this app.

### 5.3 `public/apple-touch-icon-180.png` (new binary) and `scripts/make-icon.mjs` (new file)

The repo has no image tooling and may not gain a dependency, so the icon is **generated by a
committed script using only `node:zlib` + `node:fs`** and the generated PNG is committed next to
it. Design: the app's own `--bg` `#11131a` with three bars in `--accent` `#5ac8a8` / `#5ac8a8` /
`--over` `#e8a33d` — the three macro rows, legible at 60px, no text (no font tooling available), no
alpha, no pre-rounded corners.

I wrote and ran this; **the coder should copy it verbatim** rather than invent a blob:

```js
// scripts/make-icon.mjs — regenerates public/apple-touch-icon-180.png.
// Opaque 180x180 RGB PNG (colour type 2 => no alpha channel at all, which is what iOS wants).
// Run: node scripts/make-icon.mjs
import { deflateSync } from "node:zlib";
import { writeFileSync } from "node:fs";

const SIZE = 180;
const BG = [0x11, 0x13, 0x1a];
const LEFT = 31;
const BARS = [
  { top: 46,  height: 20, width: 118, rgb: [0x5a, 0xc8, 0xa8] },
  { top: 80,  height: 20, width: 92,  rgb: [0x5a, 0xc8, 0xa8] },
  { top: 114, height: 20, width: 62,  rgb: [0xe8, 0xa3, 0x3d] },
];

const stride = SIZE * 3 + 1;
const raw = Buffer.alloc(SIZE * stride);
for (let y = 0; y < SIZE; y++) {
  const row = y * stride;
  raw[row] = 0; // filter: none
  for (let x = 0; x < SIZE; x++) {
    let c = BG;
    for (const b of BARS) {
      if (y >= b.top && y < b.top + b.height && x >= LEFT && x < LEFT + b.width) c = b.rgb;
    }
    const p = row + 1 + x * 3;
    raw[p] = c[0]; raw[p + 1] = c[1]; raw[p + 2] = c[2];
  }
}

const TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const byte of buf) c = TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
};

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(SIZE, 0); ihdr.writeUInt32BE(SIZE, 4);
ihdr[8] = 8; ihdr[9] = 2; // 8-bit, truecolour RGB
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk("IHDR", ihdr),
  chunk("IDAT", deflateSync(raw, { level: 9 })),
  chunk("IEND", Buffer.alloc(0)),
]);
writeFileSync(new URL("../public/apple-touch-icon-180.png", import.meta.url), png);
console.log(`wrote ${png.length} bytes`);
```

Verification I actually ran (in `/tmp/pngprobe`):

```
$ node gen.mjs
wrote 462 bytes
$ node verify.mjs         # independent re-parse: signature, per-chunk CRC32, zlib inflate
signature ok: true
IHDR: { w: 180, h: 180, depth: 8, colourType: 2, interlace: 0 }
chunks: IHDR(13) crc=ok, IDAT(405) crc=ok, IEND(0) crc=ok
inflated bytes: 97380 expected: 97380 match: true
filter bytes used: [ 0 ] (0 = none)
corner px: 11131a bar1 px: 5ac8a8 bar3 px: e8a33d
$ file apple-touch-icon-180.png
apple-touch-icon-180.png: PNG image data, 180 x 180, 8-bit/color RGB, non-interlaced
```

`file(1)` is third-party confirmation that the bytes are a real PNG, not just self-consistent with
my own writer. The file is 462 bytes. The coder must run
`node scripts/make-icon.mjs && file public/apple-touch-icon-180.png` and paste the output into the
coder log.

### 5.4 `src/sw.js` (new file) — the one caching strategy, and why

```
install  : caches.open(CACHE).then(c => c.addAll(PRECACHE)); self.skipWaiting()
activate : delete every cache key starting "macros-" that !== CACHE; self.clients.claim()
fetch    : ignore anything that is not a same-origin GET (return early, no respondWith)
           navigations        -> network first, fall back to caches.match(PRECACHE[0] /* base */)
           everything else    -> cache first, else network and put a copy in CACHE
```

Justification, point by point against the pitfalls:

- **Hashed assets ⇒ cache-first is safe.** `assets/index-<hash>.js` is immutable by construction: a
  changed file gets a changed name. Cache-first gives an instant, fully offline second load and can
  never serve a stale *version* of a given URL.
- **Navigations ⇒ network-first.** The one mutable URL is the shell HTML. Network-first means an
  online launch always picks up the newest `index.html` (and therefore the newest asset hashes),
  so the app cannot be pinned to an old build by its own cache; offline it falls back to the
  precached copy. This is the single most important choice for the "offline cache serving a stale
  app" risk.
- **`skipWaiting` + `clients.claim()` are safe *here*.** They are dangerous when a running page
  lazily fetches chunks that the new SW no longer has. This app has exactly one JS chunk and one
  CSS file, both loaded eagerly at parse time, no dynamic `import()`, no code splitting (see the
  baseline build output). So there is nothing to mismatch, and in exchange a reload picks up a new
  build immediately instead of needing two.
- **Cache cleanup is prefix-scoped.** Cache Storage is per *origin*, not per SW scope. Under a
  sub-path base another app could share the origin, so `activate` deletes only keys matching
  `macros-`, never every key.
- **The SW script itself.** `register()` defaults to `updateViaCache: "imports"`, so the browser
  does not use the HTTP cache for the top-level SW script
  (<https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerContainer/register>). Still, the
  README should say to serve `/sw.js` with `Cache-Control: no-cache` — `vite preview` already does
  (§4.6). Never give `sw.js` a content hash: its URL must stay stable or the old SW never learns
  about the new one.
- **`addAll` is all-or-nothing.** If one URL 404s, install fails and there is no offline mode.
  Deriving the list from the actual bundle plus a `readdirSync` of `publicDir` means every entry is
  a file that exists in `dist/`. No hand-maintained names.
- **No navigation preload, no `Clients.matchAll` messaging, no update toast, no versioned
  `?v=` query, no runtime cache for cross-origin requests** — the app makes zero network calls of
  its own.

`src/sw.js` is plain JS on purpose: a `.ts` service worker would need `lib: ["WebWorker"]`, which
conflicts with `lib: ["ES2022","DOM"]` used by the app, and would need the `ServiceWorkerGlobalScope`
typings plumbed into a second tsconfig. `.js` under `src/` is invisible to `tsc` (verified, §2) and
invisible to the Vite bundler (nothing imports it), while remaining readable by both the plugin
(`node:fs`) and the tests (`?raw`). Write it in plain ES2022 with placeholders that are already
valid JS before substitution:

```js
const CACHE = "__CACHE_VERSION__";
const PRECACHE = ["__PRECACHE__"];
```

### 5.5 `src/main.ts` — getting `BASE_URL` in without breaking `tsc`

`import.meta.env` does **not** typecheck under this repo's tsconfig. Verified with the repo's own
compiler:

```
src/main.ts(1,26): error TS2339: Property 'env' does not exist on type 'ImportMeta'.
```

Three fixes tested; **use (A)**:

- **(A) add `src/vite-env.d.ts` containing exactly `/// <reference types="vite/client" />`.** One
  line, no `tsconfig.json` edit, idiomatic Vite, and `vite` is already a devDependency so it is not
  a new dependency. Verified: `tsc --noEmit` passes, and it does **not** conflict with
  `tests/raw.d.ts`'s own `declare module "*?raw"` (ambient module declarations merge; I ran a test
  file importing `?raw` with both present and the typecheck was clean). Keep `tests/raw.d.ts` — it
  documents why it exists and removing it is churn.
- (B) add `"vite/client"` to `types` in `tsconfig.json` — also verified clean, but edits shared
  config for one file's benefit.
- (C) a hand-written `interface ImportMeta { readonly env: { readonly BASE_URL: string; readonly PROD: boolean } }`
  — also verified clean; the fallback if a reviewer objects to pulling in all of `vite/client`.

Registration, appended at the end of `src/main.ts`:

```ts
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {
      /* offline support is optional; a failed registration must not break the page */
    });
  });
}
```

- `import.meta.env.PROD` keeps `vite dev` quiet: the plugin is `apply: "build"`, so `sw.js` does
  not exist in dev and an unguarded `register()` would log a 404 every reload. `vite preview`
  serves a production build, so `PROD` is true there and offline behaviour **is** testable locally.
- `BASE_URL` always ends in `/`, so `${BASE_URL}sw.js` is right for `/` and `/sub/`. No explicit
  `{ scope }` option is needed — the script's own directory is the default scope — and passing one
  only adds a way to get it wrong.
- `.catch()` matters: `register()` rejects on a non-secure origin (e.g. serving the build over
  plain http to a LAN IP for phone testing), and an unhandled rejection in the last statement of
  the entry module is a console error on every load.
- Do not write the words `history`, `chart` or `calendar` in `main.ts` (existing test, §2).

### 5.6 `index.html` head

```html
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<meta name="color-scheme" content="light dark" />
<meta name="theme-color" media="(prefers-color-scheme: light)" content="#f4f6f9" />
<meta name="theme-color" media="(prefers-color-scheme: dark)" content="#11131a" />
<meta name="apple-mobile-web-app-capable" content="yes" />
<meta name="apple-mobile-web-app-title" content="Macros" />
<meta name="apple-mobile-web-app-status-bar-style" content="default" />
<link rel="manifest" href="/manifest.webmanifest" />
<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon-180.png" />
```

**Never add `maximum-scale=1` or `user-scalable=no`** — it blocks pinch zoom (WCAG 1.4.4) and is
not needed once inputs are 16px. The absolute `/…` hrefs are correct and get base-prefixed by Vite
(§4.1). Leave `<title>Macro Counter</title>`, `href="/src/style.css"` and `src="/src/main.ts"`
exactly as they are.

### 5.7 `src/style.css`

1. `:root { color-scheme: light dark }` (replacing `color-scheme: dark` on line 11) and a
   `@media (prefers-color-scheme: light)` block that re-declares the tokens. Keep the dark values
   as the default so the current look is unchanged for dark users and the diff stays small.
   **Verified light palette** (ratios measured with the WCAG formula; all text ≥ 4.5:1, borders
   ≥ 3:1):

   | token | light value | measured |
   | --- | --- | --- |
   | `--bg` | `#f4f6f9` | — |
   | `--card` | `#ffffff` | — |
   | `--text` | `#14171f` | 16.55 on `--bg`, 17.92 on `--card` |
   | `--muted` | `#4e5764` | 7.31 on `--card`, 6.76 on `--bg` |
   | `--field-border` | `#7b8593` | 3.74 on `#fff` input fill, 3.45 on `--bg` |
   | `--accent` | `#1d7a5f` | 4.85 on `--bg`; `#fff` on it 5.25 |
   | `--over` | `#8a5200` | 6.39 on `--card`, 5.90 on `--bg` |
   | `--danger` | `#b4271a` | 6.47 on `--card`, 5.98 on `--bg` |
   | button fill | `#e3e7ee` with `var(--text)` | 14.03 |
   | input fill | `#ffffff` | — |

   `button.add` uses the accent as a *fill*, so it needs a scheme-dependent ink: add one token,
   `--accent-ink`, `#06130f` in dark (9.26:1 on `#5ac8a8`) and `#ffffff` in light (5.25:1 on
   `#1d7a5f`). Lines 154-157 then read `background: var(--accent); color: var(--accent-ink)`.
   The hard-coded `input { background: #0d0f15 }` (line 123) and `button { background: #2a3240 }`
   (line 133) / `button:hover { #36404f }` (line 146) must become tokens too, or the light block
   has nothing to override.
2. Safe areas on the one layout container:

   ```css
   main {
     max-width: 34rem;
     margin: 0 auto;
     padding-top: max(1rem, env(safe-area-inset-top, 0px));
     padding-right: max(1rem, env(safe-area-inset-right, 0px));
     padding-bottom: max(3rem, calc(env(safe-area-inset-bottom, 0px) + 2rem));
     padding-left: max(1rem, env(safe-area-inset-left, 0px));
   }
   ```

   `max()` is what stops this making 375px portrait worse: portrait left/right insets are 0, so the
   padding stays exactly 1rem and the layout is byte-identical to today; the insets only win in
   landscape and under the home indicator. The `, 0px` fallback keeps the declaration valid where
   `env()` is unknown.
3. Inputs: in the `input` rule replace `font: inherit` (line 128) with
   `font-family: inherit; font-size: 1rem;` and add `min-height: 2.75rem`. `1rem` is 16px at the
   default root size, which is the iOS no-zoom threshold, and it scales with the user's text-size
   setting. Keep `label { font-size: 0.85rem }` — small labels are fine, small *fields* are not.
4. Do not touch lines 197-223 (`.saved li` wrap/flex rules) or the `--field-border` comment on
   lines 9-10. Add no animation, no `backdrop-filter`, no `-webkit-` prefixes beyond what is there.

### 5.8 `README.md`

Add a `## Use it on your iPhone` section: open the URL in Safari → Share → **Add to Home Screen** →
the icon launches it without browser chrome. Then one short paragraph: data is stored only in that
phone's browser storage (no account, no server, nothing syncs; deleting the web app's data loses
the log), and Safari deletes script-writable storage, localStorage included, after seven days of
Safari use without interacting with the site, while a Home Screen web app keeps its own counter —
so installing it is what keeps the numbers. Add one line documenting
`VITE_BASE=/macros/ npm run build` for sub-path hosting and one line that `sw.js` should be served
with `Cache-Control: no-cache`. No screenshots, no badge images.

## 6. Files to change, and why

| file | change | why |
| --- | --- | --- |
| `vite.config.ts` | **new** | `base` from `VITE_BASE` (req 4) + the SW emit plugin (req 2) |
| `public/manifest.webmanifest` | **new** | req 1; relative URLs make it base-agnostic |
| `public/apple-touch-icon-180.png` | **new** (462 B, generated) | req 1 |
| `scripts/make-icon.mjs` | **new** | so the committed binary is reproducible and reviewable |
| `src/sw.js` | **new** | req 2; plain JS so it dodges tsc and the bundler |
| `src/vite-env.d.ts` | **new**, one line | lets `import.meta.env` typecheck (§5.5) |
| `index.html` | head only | req 1 + `viewport-fit=cover` (req 3) |
| `src/style.css` | tokens, `main` padding, `input` rule | req 3 |
| `src/main.ts` | append the registration block | req 2/4 |
| `README.md` | new section + two build notes | req 5 |
| `tests/markup.test.ts` | extend | guards the new head/manifest/CSS/SW text contract |
| `tests/pwa.test.ts` | **new** | keeps the manifest/SW assertions out of the markup file |
| `AGENTS.md` | append dated bullets | already done by me, §10 |

Do **not** touch `src/macros.ts`, `src/storage.ts`, `tests/macros.test.ts`,
`tests/storage.test.ts`, `tests/raw.d.ts`, `vitest.config.ts`, `tsconfig.json`, `package.json`.
No new dependency, so `package-lock.json` must not change either.

## 7. Acceptance criteria

Each is checkable by a text assertion on a committed file or by a scripted check against
`npx vite preview` (which serves a production build, so the SW is live). "Scripted browser check"
means a snippet pasted into Safari/Chrome DevTools with the window at 375px and 430px — Playwright
is not installed and must not become a dependency of `npm test`.

1. **AC1 — installable.** `index.html` contains `rel="manifest"`,
   `rel="apple-touch-icon"` with `sizes="180x180"`, `apple-mobile-web-app-capable` = `yes`,
   `apple-mobile-web-app-title` = `Macros`, and `apple-mobile-web-app-status-bar-style` = `default`
   (and **not** `black-translucent`). `public/manifest.webmanifest` parses as JSON with
   `name === "Macros"`, `display === "standalone"`, a `theme_color`, and one `icons` entry of
   `180x180` / `image/png`. `file public/apple-touch-icon-180.png` reports
   `PNG image data, 180 x 180, 8-bit/color RGB, non-interlaced` (RGB, i.e. no alpha). In the
   browser: `document.querySelector('link[rel=apple-touch-icon]')` resolves to a 200 and
   `new Image().naturalWidth === 180`.
2. **AC2 — offline.** After `npm run build && npx vite preview`, load the page, then in DevTools
   confirm one registered SW whose script URL is `<base>sw.js` and a cache whose name matches
   `/^macros-v1-[0-9a-f]{8}$/` containing the navigation URL plus every file under `dist/assets/`.
   Then go offline and reload: the app renders and today's numbers are intact. `dist/sw.js` contains
   an `activate` handler that deletes `macros-`-prefixed caches other than the current one, and
   `grep -c "__PRECACHE__" dist/sw.js` is 0.
3. **AC3 — phone layout.** At 375px and at 430px:
   `document.documentElement.scrollWidth <= window.innerWidth` (no horizontal scroll);
   every `button` and every `input` has `getBoundingClientRect()` height ≥ 44 and width ≥ 44
   (inputs are full-width, so width is about the row, not 44);
   every `input` has `getComputedStyle(el).fontSize` ≥ `16px`;
   every numeric input has `inputmode="decimal"` (11 of them) and `#saved-form [name=name]` does
   not; `src/style.css` contains all four of `env(safe-area-inset-top|right|bottom|left`;
   toggling the OS appearance changes `getComputedStyle(document.body).backgroundColor` between the
   dark and light `--bg` values; the viewport meta contains `viewport-fit=cover` and contains
   neither `user-scalable=no` nor `maximum-scale`.
4. **AC4 — base.** `VITE_BASE=/macros/ npm run build` produces a `dist/index.html` whose manifest,
   icon, script and stylesheet URLs all begin `/macros/`, and a `dist/sw.js` whose precache entries
   all begin `/macros/` (`grep -c '"/macros/' dist/sw.js` ≥ 3, `grep -c '"/assets' dist/sw.js` = 0).
   A plain `npm run build` produces the same files with `/` prefixes.
   `VITE_BASE=/macros/ npx vite preview` then serves the app at `/macros/` with `/macros/sw.js` and
   `/macros/manifest.webmanifest` both 200, and the SW registers with scope `/macros/`.
   `public/manifest.webmanifest` contains no absolute path and no `%` placeholder.
5. **AC5 — README.** `README.md` contains a heading matching `/use it on your iphone/i`, the words
   `Add to Home Screen`, a sentence saying the data lives only on that phone, and a sentence saying
   Safari can delete storage for sites that are not installed. It also documents `VITE_BASE`.
6. **AC6 — nothing regressed.** `npm test` passes with at least the 129 baseline tests, and
   `npm run build` is clean. `git diff agent/simple-macro-counter --stat` touches no file outside
   the table in §6, and `package.json`/`package-lock.json` are unchanged (no new dependency).
   `src/style.css` still contains `--field-border: #6b7686` and `flex-wrap: wrap` in `.saved li`.
7. **AC7 — simplicity held.** No new screen, no router, no framework: `src/main.ts` gains only the
   registration block, and `index.html` gains only `<head>` lines (`git diff` on the `<body>` of
   `index.html` is empty).

## 8. Test plan

New, all DOM-free and text-level, which is the house pattern (`tests/markup.test.ts` already reads
files as text because vitest runs in node with no jsdom):

`tests/pwa.test.ts` (new file, so the 46 existing markup assertions stay where they are):

- `import html from "../index.html?raw"` — assert the viewport string contains `viewport-fit=cover`
  and does not contain `user-scalable` or `maximum-scale`; assert each of the five new metas and
  two new links is present **exactly once**; assert
  `apple-mobile-web-app-status-bar-style` is `default` and the file does not contain
  `black-translucent`; assert two `theme-color` metas with the two `prefers-color-scheme` media
  values.
- `import manifest from "../public/manifest.webmanifest?raw"` — `JSON.parse`, then assert
  `name`/`short_name` are `"Macros"`, `display === "standalone"`, `theme_color` is a hex string,
  one icon of `sizes: "180x180"`, `type: "image/png"`; and assert every URL member
  (`id`, `start_url`, `scope`, every `icons[].src`) starts with `"./"` — this is the regression
  test for the "public files get no base substitution" trap.
- `import css from "../src/style.css?raw"` — assert all four `env(safe-area-inset-*` names appear;
  assert `@media (prefers-color-scheme: light)` appears and `color-scheme: light dark` appears;
  assert `--field-border: #6b7686` is still there and `.saved li` still has `flex-wrap: wrap`;
  assert the `input` rule no longer contains `font: inherit` and that `min-height: 2.75rem` appears
  for both `input` and `button`.
- `import sw from "../src/sw.js?raw"` — assert it contains `addEventListener("install"`,
  `"activate"`, `"fetch"`, `caches.delete`, `skipWaiting`, `clients.claim`; assert it has the two
  placeholders `__CACHE_VERSION__` and `__PRECACHE__` (the build substitutes them); assert it never
  mentions `localStorage` (the SW must not touch app data) and contains no absolute `"/assets`
  literal (the list must come from the build).
- `import config from "../vite.config.ts?raw"` — assert it mentions `VITE_BASE`, `loadEnv`,
  `configResolved`, `emitFile` and `"sw.js"`. **Import it as text, never as a module** (§5.1: a real
  import breaks `tsc` with TS2591 for want of `@types/node`).
- `import main from "../src/main.ts?raw"` — assert it contains
  `import.meta.env.BASE_URL` and `serviceWorker.register`, and that the registration is guarded by
  `import.meta.env.PROD` and has a `.catch(`.
- A PNG header test with no new dependency: `readFileSync` is unavailable without `@types/node`, so
  do it the Vite way — `import iconUrl from "../public/apple-touch-icon-180.png?url"`? **No.**
  Simplest that typechecks: skip the byte-level test in vitest and cover the icon with the AC1
  `file(1)` command in the coder log and the ux-qa browser check. (If a byte test is wanted, add
  `declare module "*?raw"`-style typing for the PNG and assert the first 8 characters' char codes —
  `?raw` on a binary is lossy UTF-8, so do **not** rely on it.)

Manual / ux-qa: the AC list above, at 375px and 430px, in both appearances, plus one real
offline reload against `vite preview`. If ux-qa wants Playwright it must stay a devDependency and
must not be wired into `npm test`.

## 9. Risks

Offline / caching
- **Stale app served from cache.** Mitigated by network-first navigations (a fresh `index.html`
  always wins when online), a per-build cache name, `skipWaiting`+`clients.claim`, and prefix-scoped
  cache deletion on `activate`. Residual: a user who is offline sees the last cached build — that
  is the point of the feature.
- **`cache.addAll` fails install if one URL 404s** → no offline mode at all, silently. Mitigated by
  deriving the list from the real bundle plus `readdirSync(publicDir)`; nothing is hand-typed.
- **`sw.js` cached long-term by a CDN** would freeze the SW. Mitigated by a stable (never hashed)
  filename, `updateViaCache: "imports"` default, and a README note to serve it `no-cache`.
- **SW breaking the dev workflow.** The plugin is `apply: "build"` and registration is behind
  `import.meta.env.PROD`, so `vite dev` is untouched; a developer who once loaded the preview build
  on `localhost:4173` can have a SW left controlling that origin — note in the coder log that
  `npx vite preview` and `npm run dev` use different ports, and that DevTools → Application →
  Unregister is the escape hatch.

Layout / a11y
- **Safe-area padding making 375px worse.** Mitigated by `max(1rem, env(...))`: in portrait the
  insets are 0 and the computed padding is unchanged from today.
- **The 16px input fix changes field heights**, which could reflow `.grid4` at 375px. Check the
  3-column `.grid4` at 343px content width after the change.
- Light mode is a new surface: every token needs re-checking for 4.5:1, which is why §5.7 ships
  measured values rather than "looks fine".
- Do not regress the previous round's fixes (`--field-border`, `.saved li` wrapping, saved-list
  focus restoration in `main.ts`).

Icon
- **Icon not rendering.** Causes: transparency (avoided structurally by colour type 2), wrong
  size, or a bad path under a sub-path base. Mitigated by the `file(1)` check, the
  `sizes="180x180"` assertion, and AC4's base check. iOS caches Home Screen icons aggressively;
  re-add the app after changing the icon when testing.

Security / data
- The SW must never cache or inspect `localStorage`; it only touches the Cache Storage API. A fetch
  handler that blindly caches *every* response would be a data-leak vector for a networked app — we
  avoid it by only handling same-origin GET, and this app makes no API calls at all.
- `VITE_BASE` is interpolated into generated code at build time. It is a path, not a secret; still,
  the config must not log the environment and must not use `loadEnv` output for anything else.
- No new dependency means no new supply-chain surface. That is a feature of this plan; keep it.

## 10. Open questions, and the default I chose

1. One state key for the SW strategy — cache-first everything vs network-first navigations?
   **Network-first navigations + cache-first hashed assets.** Justified in §5.4.
2. SW as a plain file in `public/` vs generated by a plugin? **Generated**, from `src/sw.js`, because
   a verbatim `public/` copy cannot know the hashed asset names or the base, and would make
   "offline after first load" false.
3. `src/sw.js` as `.ts`? **No** — it would need `lib: ["WebWorker"]` and a second tsconfig.
4. How does `import.meta.env` typecheck? **`src/vite-env.d.ts` with
   `/// <reference types="vite/client" />`** (verified clean alongside `tests/raw.d.ts`).
5. Manifest URLs absolute-and-substituted vs relative? **Relative (`"./"`)** — `public/` gets no
   substitution (verified), and manifest URLs resolve against the manifest URL.
6. Status bar style? **`default`.** `black-translucent` cannot be legible in both schemes and is
   deprecated/overridden by iOS 26.1 (§3.2).
7. `theme_color`/`background_color` in the manifest when the app supports both schemes? **Dark
   values**, since the manifest has no media-query form and the app is dark-first; the scheme-aware
   path is the `theme-color` meta pair. Accepted cost: a brief dark launch screen for light-mode
   users.
8. Default colour scheme when the OS expresses no preference? **Dark**, i.e. keep today's `:root`
   values and put the overrides inside `@media (prefers-color-scheme: light)`. Smallest diff and
   zero visual change for existing users.
9. Register the SW in dev too? **No** — guarded by `import.meta.env.PROD`; `vite preview` is where
   offline gets tested.
10. Reorder the page so the most-used controls sit in the bottom third for one-handed use?
    **No.** That is a redesign of the one screen and risks the existing markup contract; one-handed
    use is served by 44px targets, no horizontal scrolling and vertical scroll. Flag it as a
    possible follow-up, not this round.
11. `maskable` icon / extra icon sizes / `apple-touch-startup-image`? **No** — iOS ignores
    `maskable`, 180x180 is the iPhone size, and a splash image is per-device artwork we cannot
    generate.
12. A visible "new version available, reload" prompt? **No** — `skipWaiting` + network-first
    navigation means a reload is enough; a prompt is new UI.

## 11. Simplicity budget — deliberately NOT built

- No Workbox, no `vite-plugin-pwa`, no PNG/image library, no `@types/node`, no Playwright in
  `npm test`. Zero dependency changes; `package-lock.json` must not move.
- No install prompt, no `beforeinstallprompt` handling, no "Add to Home Screen" banner or
  `navigator.standalone` sniffing, no in-app instructions — the README covers it.
- No push notifications, no Badging API, no Background Sync, no periodic sync, no Web Share, no
  Screen Wake Lock, no haptics.
- No offline fallback page, no update toast, no cache-size budget, no stale-while-revalidate, no
  navigation preload, no `BroadcastChannel`/`postMessage` between page and SW.
- No extra icon sizes, no SVG icon, no `apple-touch-startup-image`, no splash-screen generator, no
  dark/tinted icon variants.
- No new screens, no settings panel, no theme toggle (the OS preference is the only input), no
  animation, no `backdrop-filter`/"liquid glass" styling, no gesture handling, no pull-to-refresh.
- No layout redesign: section order, element ids and the `<body>` markup stay as they are.
- No analytics, no error reporting, no network calls of any kind.
