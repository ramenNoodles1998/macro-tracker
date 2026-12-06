/*
 * Hand-written service worker. Plain JS on purpose: nothing imports it, so the bundler
 * ignores it, and `.js` under src/ is invisible to `tsc` (allowJs is false), which keeps
 * the app's DOM lib from colliding with WebWorker globals.
 *
 * The two placeholders below are replaced at build time by the `macros-service-worker`
 * plugin in vite.config.ts, which derives the precache list from the real bundle (asset
 * names are content-hashed, so they cannot be written by hand) and prefixes every entry
 * with the configured base path. Both placeholders are valid JS before substitution.
 */
const CACHE = "__CACHE_VERSION__";
const PRECACHE = ["__PRECACHE__"];

/** PRECACHE[0] is the base path, i.e. the app shell's navigation URL. */
const SHELL = PRECACHE[0];

self.addEventListener("install", (event) => {
  // addAll is all-or-nothing: if any URL 404s there is no offline mode, which is why the
  // list is generated from files that exist in the build rather than typed out.
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      // Cache Storage is per origin, not per scope, so only this app's caches are removed.
      .then((keys) => keys.filter((key) => key.startsWith("macros-") && key !== CACHE))
      .then((stale) => Promise.all(stale.map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  if (new URL(request.url).origin !== self.location.origin) return;

  // The shell HTML is the one mutable URL, so prefer the network: an online launch always
  // picks up the newest build (and therefore the newest asset names) instead of being
  // pinned to whatever was cached first.
  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(() => caches.match(SHELL).then((hit) => hit || Response.error())));
    return;
  }

  // Everything else is content-hashed and immutable, so a cache hit can never be a stale
  // version of that URL.
  event.respondWith(
    caches.match(request).then(
      (hit) =>
        hit ||
        fetch(request).then((response) => {
          if (response.ok && response.type === "basic") {
            const copy = response.clone();
            void caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        }),
    ),
  );
});
