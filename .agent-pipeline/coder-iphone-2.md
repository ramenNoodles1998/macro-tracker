# Coder — round 2 (iPhone/PWA), branch `agent/iphone-pwa`

Input: `.agent-pipeline/gate-iphone-1.json` (decision FIX, 2 blocking, 13 backlog).
Scope: the two blocking findings only. Nothing from the backlog except the two items the
orchestrator explicitly permitted on the lines being rewritten (see "Folded in" below).

Baseline before any edit, so a later failure is attributable:

```
npm test       -> Test Files 4 passed (4) / Tests 161 passed (161)
npm run build  -> tsc --noEmit clean, vite 8.4.1, built in 79ms
```

Files changed: `src/sw.js`, `scripts/check-sw.mjs`, `tests/pwa.test.ts`, `package.json`,
`AGENTS.md`. No dependency changes (`devDependencies` untouched; the harness uses only
`node:child_process` and `node:fs`, and `scripts/` is outside tsconfig's `include`, so
`tsc --noEmit` never sees it).

---

## 1. P0 `qa | src/sw.js | offline-first-load-vary-miss` — fixed

### Confirmed the mechanism myself before changing anything

I did not take the finding on trust. Against the repo's own `npm run build && npx vite preview`:

```
$ curl -sI http://localhost:4199/assets/index-umTJOFOu.css | grep -i "vary\|HTTP"
HTTP/1.1 200 OK
Vary: Origin
$ curl -sI http://localhost:4199/assets/index-z4jwjucn.js | grep -i "vary\|HTTP"
HTTP/1.1 200 OK
Vary: Origin

$ grep -n crossorigin dist/index.html
25:    <script type="module" crossorigin src="/assets/index-z4jwjucn.js"></script>
26:    <link rel="stylesheet" crossorigin href="/assets/index-umTJOFOu.css">
```

Both halves of the finding hold: the server varies on `Origin`, and both subresources are
requested in CORS mode (so they send `Origin`), while `cache.addAll(PRECACHE)` stored them from
plain URL strings (no `Origin`). Under `Vary: Origin` the stored entry is a different variant, the
lookup misses, the handler falls through to `fetch`, and offline that fails. Accepted as valid.

### The change

`src/sw.js`: both cache lookups now go through one helper.

```js
async function cached(target) {
  const cache = await caches.open(CACHE);
  return cache.match(target, { ignoreVary: true });
}
```

The navigate fallback uses `cached(SHELL)` and the subresource branch `cached(request)`.
`ignoreVary` is correct here rather than a workaround: every precached URL is same-origin and
content-hashed, so the URL is the only identity that carries meaning. The reasoning is recorded in
a comment above the helper so the option is not "cleaned up" by a future reader.

I applied `ignoreVary` to the SHELL lookup too, not only to line 51 as the finding suggested. The
finding is right that today's SHELL path happens to work (a lookup by plain string also carries no
`Origin`, so both sides agree), but it breaks the same way on any server that sends `Vary` on
another request header, e.g. `Vary: Accept-Encoding`. Same statement, same justification, no
behaviour lost.

### Folded in (permitted by the orchestrator)

- `review | src/sw.js | cache-identity-split` (partly) and
  `security | src/sw.js | sw-global-cachestorage-match`: the lookups are now scoped to the opened
  versioned cache instead of the origin-wide CacheStorage search, which scans every cache on the
  origin in creation order and would let a co-tenant app's entry answer for our shell. This is the
  same statement I had to edit and is strictly safer.
- I did **not** take the rest of `cache-identity-split` (moving the `macros-` prefix into a single
  declaration shared with the plugin), nor `sw-runtime-caches-arbitrary-same-origin-urls`, nor the
  `{ ignoreSearch: true }` half of the security finding's suggested fix. Those stay in the backlog.

### Test that fails without the change

`tests/pwa.test.ts`, new case in the existing `src/sw.js` describe block, following the repo's
text-level pattern (vitest runs in node, no DOM):

```
$ # src/sw.js temporarily reverted to the round 1 lookups
$ npm test
 FAIL tests/pwa.test.ts > src/sw.js > reads only this build's cache, and by URL alone so a
   Vary header cannot hide a hit
 AssertionError: expected '/*\n * Hand-written service worker. P…' to contain 'ignoreVary: true'
      Tests  1 failed | 161 passed (162)
```

As the task note says, a text-level test can only pin the `ignoreVary` option and the absence of
the origin-wide lookup. The real regression guard is the harness below.

---

## 2. P1 `qa | scripts/check-sw.mjs | sw-harness-false-pass` — fixed

The old `FakeCache` was a `Map` keyed by absolute URL, so it could not represent the only thing
that mattered. Three changes make it able to fail:

1. **Requests have headers now.** `asRequest()` models what the browser really sends: a plain URL
   string or a `no-cors`/`navigate` request carries no `Origin`; a `cors`-mode request carries one.
   The stored request is kept next to the response in the cache entry.
2. **`Vary` is honoured.** `varyMatches()` compares every field named in the stored response's
   `Vary` header between the stored request and the asking request, treats `Vary: *` as never
   matching, and is skipped when `options.ignoreVary` is set. `cache.match` takes the options bag.
3. **Subresources are requested the way the browser requests them.** The old single assertion used
   `mode: "no-cors"`, which has no `Origin` and therefore matched even with `Vary` honoured — it
   could never have caught this. It is now two checks, the JS and the CSS, both `mode: "cors"`.

Supporting changes: `dispatch()` catches a rejected `respondWith` so a worker that falls through to
the network while offline reports a failed check instead of crashing the harness; three self-checks
assert the stub itself honours `Vary`/`ignoreVary` (so a future edit that neuters the stub is
visible as a failure, not a silent 19/19); one informational check prints the server's real `Vary`
header, which makes the harness output state the precondition it depends on.

### Proof: FAILS on the pre-fix worker, PASSES on the fixed one

Pre-fix, by patching only `dist/sw.js` (gitignored) back to the round 1 lookups and running the
harness without rebuilding — the same isolation technique QA used in round 1:

```
$ sed -i 's/cached(request)\.then(/caches.match(request).then(/; s/cached(SHELL)/caches.match(SHELL)/' dist/sw.js
$ grep -n "caches.match" dist/sw.js
74:    event.respondWith(fetch(request).catch(() => caches.match(SHELL).then((hit) => hit || Response.error())));
81:    caches.match(request).then(
$ node scripts/check-sw.mjs
ok   activate calls clients.claim
ok   offline navigation serves the cached shell (6845 bytes)
ok   server's Vary header recorded (Vary: Origin)
FAIL offline .js served from cache for a CORS-mode request (index-z4jwjucn.js)
FAIL offline .css served from cache for a CORS-mode request (index-umTJOFOu.css)
ok   ignores non-GET
ok   ignores cross-origin
ok   online navigation hits the network

17/19 checks passed for base /
EXIT=1
```

Those are exactly the two assets Chromium reported as `net::ERR_FAILED` in the round 1 evidence.
Fixed worker, via the new npm script:

```
$ npm run check:sw
ok   stub honours Vary (a CORS request misses a variant stored without Origin)
ok   stub honours ignoreVary
ok   stub still matches an identical request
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
ok   server's Vary header recorded (Vary: Origin)
ok   offline .js served from cache for a CORS-mode request (index-z4jwjucn.js)
ok   offline .css served from cache for a CORS-mode request (index-umTJOFOu.css)
ok   ignores non-GET
ok   ignores cross-origin
ok   online navigation hits the network

19/19 checks passed for base /
```

Sub-path build verified too, since requirement 4 is in play:

```
$ VITE_BASE=/macros/ npm run build && VITE_BASE=/macros/ npx vite preview --port 4174 --bypass-lock &
$ node scripts/check-sw.mjs http://localhost:4174/macros/
ok   offline .js served from cache for a CORS-mode request (index-CN4CszMr.js)
ok   offline .css served from cache for a CORS-mode request (index-umTJOFOu.css)
19/19 checks passed for base /macros/
```

### Wired into npm (the finding's secondary point)

`package.json` gains `"check:sw": "npm run build && node scripts/check-sw.mjs"`. `npm test` is
untouched, so the 162 text-level tests still run in 247ms with no server and no build. The harness
needs both, which is why it is a separate script rather than part of `npm test`. When given no URL
argument it now starts `vite preview` itself and stops it in a `finally`, so `npm run check:sw` is
one self-contained command; passing a URL still targets a server you started (that is how the
sub-path run above works). It passes `--bypass-lock` because vite 8 refuses a second preview for
the same project and a stale one would otherwise look like a harness bug.

### Honest limit, stated in the file

The harness header now records what the stub does and does not model, and names
`.agent-pipeline/qa/iphone-real-offline-matrix.mjs` as the browser check. The stub models URL
identity, request mode, `Origin` and `Vary`; it does not model redirects, ranges, opaque responses
or quota.

**Browser re-run not performed, and why.** The P0's suggested fix asks for
`.agent-pipeline/qa/iphone-real-offline-matrix.mjs` to be re-run against `vite preview`. Playwright
is not available in this session and installing it is a dependency change I am not permitted to
make:

```
$ ls -d node_modules/playwright*            -> not in node_modules
$ node -e "require.resolve('playwright')"   -> not resolvable from repo
$ ls ~/.cache/ms-playwright                 -> no browser cache
```

The definitive browser verification is therefore QA's to repeat in stage 3 of this round. What I can
show is the mechanism confirmed by direct measurement (the `curl` and `grep` above), the fixed
harness failing on the old worker and passing on the new one, and the pinned option in `npm test`.

---

## Verification (final, after all edits)

```
$ npm test
 Test Files  4 passed (4)
      Tests  162 passed (162)
   Duration  247ms

$ npm run build
dist/sw.js                      3.91 kB
dist/index.html                 6.85 kB │ gzip: 1.74 kB
dist/assets/index-umTJOFOu.css  3.50 kB │ gzip: 1.29 kB
dist/assets/index-z4jwjucn.js   7.24 kB │ gzip: 2.93 kB
✓ built in 62ms

$ npm run check:sw
19/19 checks passed for base /
```

161 tests at the end of round 1, 162 now (+1 for the new case). `tsc --noEmit` clean (it is the
first half of `npm run build`).

`AGENTS.md`: two dated bullets appended to `## Learned` (the `Vary`/`ignoreVary` precache trap and
the lesson that a stub is only worth its fidelity). Appended only, nothing above `## Learned`
touched, and checked for duplication (`grep -c` returns 1 for each; `git diff --stat` shows
19 insertions, 0 deletions).

## Disputed

Nothing. Both blocking findings reproduced as described and both are fixed.
