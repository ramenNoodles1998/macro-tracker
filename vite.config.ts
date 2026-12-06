import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { defineConfig, loadEnv, type Plugin } from "vite";

/**
 * VITE_BASE is an absolute path, normalised to a leading and trailing slash so that
 * `${import.meta.env.BASE_URL}sw.js` and the precache entries below are always correct.
 * Unset (or "/") means the app is served from the domain root.
 */
function normalizeBase(raw: string): string {
  const inner = raw.trim().replace(/^\/+|\/+$/g, "");
  return inner === "" ? "/" : `/${inner}/`;
}

/**
 * Emits dist/sw.js from the src/sw.js template, substituting a per-build cache name and
 * the precache list. The list is generated rather than hand-written because Vite gives
 * assets content-hashed names: a service worker that precached only index.html would
 * leave the JS and CSS uncached until a second load, so "offline after first load" would
 * be false. Build-only, so `npm run dev` never serves or registers a worker.
 */
function serviceWorker(): Plugin {
  let base = "/";
  let publicDir = "";
  return {
    name: "macros-service-worker",
    apply: "build",
    configResolved(config) {
      base = config.base;
      publicDir = config.publicDir;
    },
    generateBundle(_options, bundle) {
      const bundled = Object.keys(bundle)
        .filter((fileName) => fileName !== "index.html")
        .sort();
      // Reading publicDir keeps the manifest and the icon from drifting out of the list.
      const copied = publicDir
        ? readdirSync(publicDir, { withFileTypes: true })
            .filter((entry) => entry.isFile())
            .map((entry) => entry.name)
            .sort()
        : [];
      // base is the navigation URL and must stay first: sw.js reads it as the shell.
      const precache = [base, ...[...bundled, ...copied].map((fileName) => base + fileName)];
      const version = createHash("sha256").update(precache.join("\n")).digest("hex").slice(0, 8);

      const template = readFileSync(new URL("./src/sw.js", import.meta.url), "utf8");
      const source = template
        .replace('"__CACHE_VERSION__"', JSON.stringify(`macros-v1-${version}`))
        .replace('["__PRECACHE__"]', JSON.stringify(precache, null, 2));
      // Never content-hash sw.js: its URL must stay stable or an old worker never learns
      // that a new one exists.
      this.emitFile({ type: "asset", fileName: "sw.js", source });
    },
  };
}

export default defineConfig(({ mode }) => {
  // Empty prefix so a plain `VITE_BASE=/macros/ npm run build` is picked up. VITE_BASE is
  // a path, not a secret, and nothing else from the environment reaches the bundle.
  const env = loadEnv(mode, process.cwd(), "");
  return {
    base: normalizeBase(env.VITE_BASE ?? "/"),
    plugins: [serviceWorker()],
  };
});
