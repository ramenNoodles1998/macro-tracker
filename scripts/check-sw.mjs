// Drives dist/sw.js against a running server to check that the offline flow really works.
//
//   npm run build && npx vite preview --port 4173 &
//   node scripts/check-sw.mjs http://localhost:4173/
//
//   VITE_BASE=/macros/ npm run build && VITE_BASE=/macros/ npx vite preview --port 4174 &
//   node scripts/check-sw.mjs http://localhost:4174/macros/
//
// There is no browser in this repo's toolchain and adding one would be a new dependency,
// so the worker is executed with stubbed Service Worker globals instead: a Map-backed
// Cache Storage and a fetch that can be switched off. That exercises the real file,
// including the all-or-nothing cache.addAll and the offline navigation fallback.
import { readFileSync } from "node:fs";

const origin = new URL(process.argv[2] ?? "http://localhost:4173/");
const base = origin.pathname;
const abs = (target) => new URL(typeof target === "string" ? target : target.url, origin).href;

let online = true;
const realFetch = globalThis.fetch;
const swFetch = async (request) => {
  if (!online) throw new TypeError("Load failed");
  return realFetch(abs(request), { redirect: "follow" });
};

class FakeCache {
  constructor() {
    this.entries = new Map();
  }
  async addAll(urls) {
    for (const url of urls) {
      const response = await swFetch(url);
      if (!response.ok) throw new Error(`addAll: ${url} -> ${response.status}`);
      this.entries.set(abs(url), response);
    }
  }
  async put(request, response) {
    this.entries.set(abs(request), response);
  }
  async match(request) {
    return this.entries.get(abs(request));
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
  async match(request) {
    for (const cache of storage.values()) {
      const hit = await cache.match(request);
      if (hit) return hit;
    }
    return undefined;
  },
};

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
  return responded === undefined ? undefined : await responded;
};

const checks = [];
const check = (label, pass, detail = "") => checks.push({ label, pass, detail });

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
online = false;
const nav = await dispatch("fetch", { method: "GET", mode: "navigate", url: new URL(base, origin).href });
const navBody = nav ? await nav.text() : "";
check("offline navigation serves the cached shell", navBody.includes("<title>Macro Counter"), `${navBody.length} bytes`);
const assetUrl = cached.find((u) => u.endsWith(".js"));
const asset = await dispatch("fetch", { method: "GET", mode: "no-cors", url: assetUrl });
check("offline asset served from cache", asset !== undefined && asset.ok);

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
