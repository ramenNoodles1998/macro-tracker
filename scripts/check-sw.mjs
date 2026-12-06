// Drives dist/sw.js against a running server to check that the offline flow really works.
//
//   npm run check:sw                      # builds, starts `vite preview`, checks, stops it
//   node scripts/check-sw.mjs http://localhost:4173/          # against a server you started
//
//   VITE_BASE=/macros/ npm run build && VITE_BASE=/macros/ npx vite preview --port 4174 &
//   node scripts/check-sw.mjs http://localhost:4174/macros/
//
// There is no browser in this repo's toolchain and adding one would be a new dependency,
// so the worker is executed with stubbed Service Worker globals instead: a Cache Storage
// stub and a fetch that can be switched off. That exercises the real file, including the
// all-or-nothing cache.addAll and the offline navigation fallback.
//
// LIMIT OF THIS HARNESS: it is a stub, not a browser. It models URL identity, request
// mode, the `Origin` header and the `Vary` matching rule, because those are what broke
// offline mode once (finding qa|src/sw.js|offline-first-load-vary-miss, where a
// URL-keyed Map reported 14/14 on a build that failed in Chromium 3/3). It does not model
// redirects, ranges, opaque responses or quota. Full offline behaviour is only verifiable
// in a real browser: .agent-pipeline/qa/iphone-real-offline-matrix.mjs is that check.
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";

const argvUrl = process.argv[2];
const port = 4173;
const origin = new URL(argvUrl ?? `http://localhost:${port}/`);
const base = origin.pathname;
const abs = (target) => new URL(typeof target === "string" ? target : target.url, origin).href;

let online = true;
const realFetch = globalThis.fetch;

/**
 * A request as the browser would really send it.
 *
 * `cache.addAll("/assets/x.js")` and a lookup by plain string both build a request with
 * NO `Origin` header. A module script and a `crossorigin` stylesheet are CORS-mode
 * requests and DO send one. That single difference is what `Vary: Origin` keys on, so the
 * stub has to carry it or it cannot fail for the bug it exists to catch.
 */
const asRequest = (target) => {
  if (typeof target === "string") return { method: "GET", mode: "no-cors", url: abs(target), headers: {} };
  const mode = target.mode ?? "no-cors";
  return {
    method: target.method ?? "GET",
    mode,
    url: abs(target),
    headers: mode === "cors" ? { origin: origin.origin } : {},
  };
};

const swFetch = async (target) => {
  if (!online) throw new TypeError("Load failed");
  const request = asRequest(target);
  return realFetch(request.url, { redirect: "follow", headers: request.headers });
};

/**
 * The spec's "request matches entry" rule, reduced to what a stub can hold: same URL,
 * then every field named in the stored response's `Vary` must agree between the request
 * that was stored and the request now asking. `Vary: *` never matches.
 */
const varyMatches = (entry, query) => {
  const vary = entry.response.headers.get("vary");
  if (!vary) return true;
  const fields = vary.split(",").map((field) => field.trim().toLowerCase());
  if (fields.includes("*")) return false;
  return fields.every((field) => (entry.request.headers[field] ?? null) === (query.headers[field] ?? null));
};

class FakeCache {
  constructor() {
    // Keyed by absolute URL, but the value keeps the stored request so Vary is checkable.
    this.entries = new Map();
  }
  async addAll(urls) {
    for (const url of urls) {
      const response = await swFetch(url);
      if (!response.ok) throw new Error(`addAll: ${url} -> ${response.status}`);
      this.entries.set(abs(url), { request: asRequest(url), response });
    }
  }
  async put(request, response) {
    this.entries.set(abs(request), { request: asRequest(request), response });
  }
  async match(request, options = {}) {
    const query = asRequest(request);
    const entry = this.entries.get(query.url);
    if (entry === undefined) return undefined;
    if (!options.ignoreVary && !varyMatches(entry, query)) return undefined;
    return entry.response;
  }
}

const storage = new Map();
const caches = {
  async open(name) {
    if (!storage.has(name)) storage.set(name, new FakeCache());
    return storage.get(name);
  },
  async keys() {
    return [...storage.keys()];
  },
  async delete(name) {
    return storage.delete(name);
  },
  // CacheStorage.match searches every cache on the origin, in creation order.
  async match(request, options) {
    for (const cache of storage.values()) {
      const hit = await cache.match(request, options);
      if (hit) return hit;
    }
    return undefined;
  },
};

/** Starts `vite preview` when no server URL was given, and returns a stop function. */
async function startPreview() {
  if (argvUrl) return () => {};
  // --bypass-lock: vite 8 refuses to start a second preview for the same project, and a
  // stale one from an earlier run would otherwise make this harness look broken.
  const child = spawn(
    new URL("../node_modules/.bin/vite", import.meta.url).pathname,
    ["preview", "--port", String(port), "--strictPort", "--bypass-lock"],
    { stdio: ["ignore", "ignore", "inherit"] },
  );
  let spawnError;
  child.on("error", (error) => void (spawnError = error));
  const stop = () => child.kill("SIGTERM");
  for (let attempt = 0; attempt < 60; attempt++) {
    if (spawnError) throw spawnError;
    try {
      const probe = await realFetch(origin.href);
      if (probe.ok) return stop;
    } catch {
      /* not listening yet */
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  stop();
  throw new Error(`vite preview did not answer ${origin.href} within 15s`);
}

const stopPreview = await startPreview();

try {
  const listeners = new Map();
  let skipWaiting = 0;
  let claimed = 0;
  const self = {
    addEventListener: (type, handler) => listeners.set(type, handler),
    skipWaiting: () => void skipWaiting++,
    clients: { claim: async () => void claimed++ },
    location: { origin: origin.origin },
  };

  const code = readFileSync(new URL("../dist/sw.js", import.meta.url), "utf8");
  new Function("self", "caches", "fetch", "Response", "URL", "Promise", "console", code)(
    self,
    caches,
    swFetch,
    Response,
    URL,
    Promise,
    console,
  );

  const dispatch = async (type, request) => {
    let waited;
    let responded;
    const event = {
      request,
      waitUntil: (p) => void (waited = p),
      respondWith: (p) => void (responded = p),
    };
    listeners.get(type)(event);
    await waited;
    if (responded === undefined) return undefined;
    // A worker that falls through to the network while offline rejects here. That is a
    // failed check, not a crashed harness.
    try {
      return await responded;
    } catch {
      return undefined;
    }
  };

  const checks = [];
  const check = (label, pass, detail = "") => checks.push({ label, pass, detail });

  // 0. the stub itself: unless it honours Vary it cannot fail for the bug above.
  {
    const probe = new FakeCache();
    await probe.put("/probe.js", new Response("x", { headers: { Vary: "Origin" } }));
    const corsRequest = { method: "GET", mode: "cors", url: abs("/probe.js") };
    check("stub honours Vary (a CORS request misses a variant stored without Origin)", (await probe.match(corsRequest)) === undefined);
    check("stub honours ignoreVary", (await probe.match(corsRequest, { ignoreVary: true })) !== undefined);
    check("stub still matches an identical request", (await probe.match("/probe.js")) !== undefined);
  }

  // 1. install precaches every shell URL. addAll throws if any one of them 404s.
  await dispatch("install", undefined);
  const cacheName = [...storage.keys()][0];
  const cached = [...storage.get(cacheName).entries.keys()];
  check("cache name is versioned", /^macros-v1-[0-9a-f]{8}$/.test(cacheName), cacheName);
  check("install precached the shell", cached.includes(new URL(base, origin).href), `${cached.length} entries`);
  check("install precached the hashed assets", cached.some((u) => u.includes("/assets/index-")));
  check("install precached the manifest and icon", cached.some((u) => u.endsWith(".webmanifest")) && cached.some((u) => u.endsWith(".png")));
  check("install calls skipWaiting", skipWaiting === 1);

  // 2. activate removes this app's old caches and nothing else.
  storage.set("macros-v1-deadbeef", new FakeCache());
  storage.set("some-other-app-v1", new FakeCache());
  await dispatch("activate", undefined);
  check("activate deleted the stale macros cache", !storage.has("macros-v1-deadbeef"));
  check("activate kept the current cache", storage.has(cacheName));
  check("activate left another origin tenant's cache alone", storage.has("some-other-app-v1"));
  check("activate calls clients.claim", claimed === 1);

  // 3. offline: a navigation falls back to the precached shell, assets come from the cache.
  //    The subresource requests are CORS-mode because that is how the browser asks for a
  //    module script and a `crossorigin` stylesheet, and under `Vary: Origin` that is the
  //    case a URL-keyed lookup gets wrong.
  online = false;
  const nav = await dispatch("fetch", { method: "GET", mode: "navigate", url: new URL(base, origin).href });
  const navBody = nav ? await nav.text() : "";
  check("offline navigation serves the cached shell", navBody.includes("<title>Macro Counter"), `${navBody.length} bytes`);

  const vary = (await realFetch(cached.find((u) => u.endsWith(".js")))).headers.get("vary");
  check("server's Vary header recorded", true, vary ? `Vary: ${vary}` : "no Vary header sent by this server");

  for (const ext of [".js", ".css"]) {
    const url = cached.find((u) => u.endsWith(ext));
    const hit = await dispatch("fetch", { method: "GET", mode: "cors", url });
    check(`offline ${ext} served from cache for a CORS-mode request`, hit !== undefined && hit.ok, url?.split("/").pop());
  }

  // 4. the worker stays out of everything it has no business handling.
  check("ignores non-GET", (await dispatch("fetch", { method: "POST", mode: "navigate", url: new URL(base, origin).href })) === undefined);
  check("ignores cross-origin", (await dispatch("fetch", { method: "GET", mode: "cors", url: "https://example.com/x.js" })) === undefined);

  // 5. back online, a navigation prefers the network, so a new build is never shadowed.
  online = true;
  const fresh = await dispatch("fetch", { method: "GET", mode: "navigate", url: new URL(base, origin).href });
  check("online navigation hits the network", fresh !== undefined && fresh.ok && (await fresh.text()).includes("<title>"));

  for (const { label, pass, detail } of checks) console.log(`${pass ? "ok  " : "FAIL"} ${label}${detail ? ` (${detail})` : ""}`);
  const failed = checks.filter((c) => !c.pass).length;
  console.log(`\n${checks.length - failed}/${checks.length} checks passed for base ${base}`);
  process.exitCode = failed === 0 ? 0 : 1;
} finally {
  stopPreview();
}
