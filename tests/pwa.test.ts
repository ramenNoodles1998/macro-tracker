/**
 * Text-level guards for the Home Screen / offline contract. Vitest runs in node with no
 * DOM (see tests/markup.test.ts for the same pattern), so every file is read as text and
 * the manifest is parsed as JSON.
 *
 * vite.config.ts is imported as text on purpose: importing it as a module would pull
 * node:fs/node:crypto/process into the typecheck program, and there is no @types/node.
 */
import html from "../index.html?raw";
import manifestSrc from "../public/manifest.webmanifest?raw";
import css from "../src/style.css?raw";
import sw from "../src/sw.js?raw";
import mainSrc from "../src/main.ts?raw";
import viteConfig from "../vite.config.ts?raw";

const count = (haystack: string, needle: string): number => haystack.split(needle).length - 1;

describe("index.html head: installable on iOS", () => {
  it("covers the notch without disabling pinch zoom", () => {
    const viewport = /<meta name="viewport" content="([^"]+)"/.exec(html)?.[1] ?? "";
    expect(viewport).toContain("width=device-width");
    expect(viewport).toContain("viewport-fit=cover");
    expect(viewport).not.toContain("user-scalable");
    expect(viewport).not.toContain("maximum-scale");
  });

  it.each([
    ['<meta name="apple-mobile-web-app-capable" content="yes" />', 1],
    ['<meta name="apple-mobile-web-app-title" content="Macros" />', 1],
    ['<meta name="apple-mobile-web-app-status-bar-style" content="default" />', 1],
    ['<meta name="color-scheme" content="light dark" />', 1],
    ['<link rel="manifest" href="/manifest.webmanifest" />', 1],
    ['<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon-180.png" />', 1],
  ])("declares %s exactly %i time(s)", (tag, times) => {
    expect(count(html, tag)).toBe(times);
  });

  it("never uses the black-translucent status bar, which cannot be legible in both schemes", () => {
    expect(html).not.toContain("black-translucent");
  });

  it("gives a theme colour for each scheme", () => {
    expect(html).toContain('<meta name="theme-color" media="(prefers-color-scheme: light)" content="#f4f6f9" />');
    expect(html).toContain('<meta name="theme-color" media="(prefers-color-scheme: dark)" content="#11131a" />');
    expect(count(html, 'name="theme-color"')).toBe(2);
  });

  it("still loads the stylesheet and entry module from the same paths", () => {
    expect(html).toContain('href="/src/style.css"');
    expect(html).toContain('src="/src/main.ts"');
  });
});

describe("public/manifest.webmanifest", () => {
  const manifest = JSON.parse(manifestSrc) as {
    name: string;
    short_name: string;
    id: string;
    start_url: string;
    scope: string;
    display: string;
    theme_color: string;
    icons: { src: string; sizes: string; type: string }[];
  };

  it("is named Macros and opens standalone with a theme colour", () => {
    expect(manifest.name).toBe("Macros");
    expect(manifest.short_name).toBe("Macros");
    expect(manifest.display).toBe("standalone");
    expect(manifest.theme_color).toMatch(/^#[0-9a-f]{6}$/);
  });

  it("declares the 180x180 PNG icon", () => {
    expect(manifest.icons).toHaveLength(1);
    expect(manifest.icons[0]).toMatchObject({ sizes: "180x180", type: "image/png" });
  });

  it("keeps every URL relative, because public/ files get no base substitution", () => {
    const urls = [manifest.id, manifest.start_url, manifest.scope, ...manifest.icons.map((i) => i.src)];
    for (const url of urls) expect(url.startsWith("./")).toBe(true);
    expect(manifestSrc).not.toContain("%");
  });
});

describe("src/style.css: phone layout", () => {
  it.each(["safe-area-inset-top", "safe-area-inset-right", "safe-area-inset-bottom", "safe-area-inset-left"])(
    "pads for env(%s)",
    (inset) => {
      expect(css).toContain(`env(${inset}`);
    },
  );

  it("respects the OS colour scheme", () => {
    expect(css).toContain("color-scheme: light dark");
    expect(css).toContain("@media (prefers-color-scheme: light)");
    expect(css).not.toContain("color-scheme: dark;");
  });

  it("sizes fields at 16px so iOS does not zoom on focus", () => {
    const rule = css.slice(css.indexOf("\ninput {"), css.indexOf("}", css.indexOf("\ninput {")));
    expect(rule).toContain("font-size: 1rem");
    expect(rule).not.toContain("font: inherit");
    expect(rule).toContain("min-height: 2.75rem");
  });

  it("keeps buttons at a 44px tap target", () => {
    const rule = css.slice(css.indexOf("\nbutton {"), css.indexOf("}", css.indexOf("\nbutton {")));
    expect(rule).toContain("min-width: 2.75rem");
    expect(rule).toContain("min-height: 2.75rem");
  });

  it("keeps the earlier accessibility fixes", () => {
    expect(css).toContain("--field-border: #6b7686");
    // Rows reflow at 320px: the text column can shrink and long names wrap inside it.
    const savedRow = css.slice(css.indexOf(".saved li,"), css.indexOf("}", css.indexOf(".saved li,")));
    expect(savedRow).toContain("grid-template-columns: minmax(0, 1fr) auto");
    const name = css.slice(css.indexOf(".saved .name,"), css.indexOf("}", css.indexOf(".saved .name,")));
    expect(name).toContain("overflow-wrap: anywhere");
  });
});

describe("index.html inputs", () => {
  it("marks every numeric field as decimal and leaves the name field alone", () => {
    // 15: 4 Add + 4 new-food + 3 goals + 4 edit-food (added).
    expect(count(html, 'inputmode="decimal"')).toBe(15);
    const nameField = /<input name="name"[^>]*>/.exec(html)?.[0] ?? "";
    expect(nameField).not.toContain("inputmode");
  });
});

describe("src/sw.js", () => {
  it("handles the three lifecycle events", () => {
    for (const event of ["install", "activate", "fetch"]) {
      expect(sw).toContain(`self.addEventListener("${event}"`);
    }
  });

  it("takes over immediately and drops this app's stale caches on activate", () => {
    expect(sw).toContain("self.skipWaiting()");
    expect(sw).toContain("self.clients.claim()");
    expect(sw).toContain("caches.delete");
    expect(sw).toContain('key.startsWith("macros-")');
    expect(sw).toContain("key !== CACHE");
  });

  it("leaves the cache name and precache list to the build", () => {
    expect(sw).toContain('const CACHE = "__CACHE_VERSION__"');
    expect(sw).toContain('const PRECACHE = ["__PRECACHE__"]');
    // Asset names are content-hashed, so no path may be hard-coded here.
    expect(sw).not.toContain('"/assets');
  });

  it("prefers the network for navigations, so an online launch is never a stale build", () => {
    expect(sw).toContain('request.mode === "navigate"');
    expect(sw).toContain("fetch(request).catch(");
  });

  it("reads only this build's cache, and by URL alone so a Vary header cannot hide a hit", () => {
    // A precache entry is stored from a plain URL string (no Origin header) while the
    // browser asks for the module script and the crossorigin stylesheet in CORS mode
    // (Origin set). Under `Vary: Origin`, which `vite preview` sends, a variant-sensitive
    // lookup misses and the offline reload fails. Only the stub harness
    // (scripts/check-sw.mjs) can exercise that; here the option itself is pinned.
    expect(sw).toContain("ignoreVary: true");
    expect(sw).toContain("caches.open(CACHE)");
    // Both lookups go through the opened cache, never the origin-wide CacheStorage search.
    expect(sw).not.toContain("caches.match");
  });

  it("ignores non-GET and cross-origin traffic, and never reads app data", () => {
    expect(sw).toContain('request.method !== "GET"');
    expect(sw).toContain("self.location.origin");
    expect(sw).not.toContain("localStorage");
  });
});

describe("vite.config.ts", () => {
  it("takes the base from VITE_BASE with a default of /", () => {
    expect(viteConfig).toContain("loadEnv");
    expect(viteConfig).toContain("VITE_BASE");
    expect(viteConfig).toContain('normalizeBase(env.VITE_BASE ?? "/")');
  });

  it("emits sw.js from the template with a versioned cache name", () => {
    expect(viteConfig).toContain("configResolved");
    expect(viteConfig).toContain('fileName: "sw.js"');
    expect(viteConfig).toContain("emitFile");
    expect(viteConfig).toContain("macros-v1-");
    expect(viteConfig).toContain("__CACHE_VERSION__");
    expect(viteConfig).toContain("__PRECACHE__");
  });

  it("builds the precache list from the real bundle and public dir, prefixed with the base", () => {
    expect(viteConfig).toContain("readdirSync");
    expect(viteConfig).toContain("base + fileName");
  });

  it("stays out of the dev server", () => {
    expect(viteConfig).toContain('apply: "build"');
  });
});

describe("src/main.ts service worker registration", () => {
  it("registers at the configured base, only in a production build, and never throws", () => {
    expect(mainSrc).toContain("import.meta.env.PROD");
    expect(mainSrc).toContain('"serviceWorker" in navigator');
    expect(mainSrc).toContain("navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`)");
    expect(mainSrc).toContain(".catch(");
  });
});

describe("src/style.css: Today day controls", () => {
  const rule = (selector: string): string => {
    const at = css.indexOf(`\n${selector} {`);
    expect(at).toBeGreaterThan(-1);
    return css.slice(at, css.indexOf("}", at));
  };

  it("leaves 8px between the day controls", () => {
    expect(rule(".day-nav")).toContain("gap: 0.5rem");
  });

  it("clips the invisible date input to its 44px face so it cannot cover the next-day button", () => {
    expect(rule(".day-pick")).toContain("overflow: hidden");
    const input = rule(".day-pick input");
    expect(input).toContain("min-width: 0");
    expect(input).toContain("appearance: none");
  });
});

describe("src/style.css: bottom tab bar", () => {
  const rule = (selector: string): string => {
    const at = css.indexOf(`\n${selector} {`);
    expect(at).toBeGreaterThan(-1);
    return css.slice(at, css.indexOf("}", at));
  };

  it("pins the bar to the bottom and clears the home indicator", () => {
    const tabbar = rule("#tabbar");
    expect(tabbar).toContain("position: fixed");
    expect(tabbar).toContain("inset: auto 0 0 0");
    expect(tabbar).toContain("padding-bottom: calc(4px + env(safe-area-inset-bottom, 0px))");
  });

  it("splits the bar into five equal tabs", () => {
    expect(rule("#tabbar")).toContain("grid-template-columns: repeat(5, 1fr)");
  });

  it("keeps every tab at a 44px tap target", () => {
    expect(rule(".tab")).toContain("min-height: 44px");
  });

  it("lets page content clear the fixed bar", () => {
    const main = rule("main");
    expect(main).toContain("padding-bottom: calc(3.5rem + env(safe-area-inset-bottom, 0px)");
  });

  it("hides an inactive page outright", () => {
    expect(rule(".page[hidden]")).toContain("display: none");
  });

  it("shows where focus landed after a route change", () => {
    expect(rule(".page-title:focus-visible")).toContain("outline:");
  });
});

describe("src/style.css: goal bars", () => {
  const rule = (selector: string): string => {
    const at = css.indexOf(`\n${selector} {`);
    expect(at).toBeGreaterThan(-1);
    return css.slice(at, css.indexOf("}", at));
  };

  it("signals over-goal with a pattern as well as a colour", () => {
    const over = rule(".bar.over .bar-fill");
    expect(over).toContain("var(--over)");
    expect(over).toContain("repeating-linear-gradient");
  });

  it("marks an unset goal with a dashed track rather than a colour", () => {
    expect(rule('.bar[data-goal="unset"]')).toContain("border-style: dashed");
  });

  it("starts the fill empty and clips it to the track", () => {
    expect(rule(".bar-fill")).toContain("width: 0%");
    expect(rule(".bar")).toContain("overflow: hidden");
  });

  it("animates nothing", () => {
    expect(css).not.toContain("@keyframes");
    expect(css).not.toContain("transition:");
  });
});

describe("src/style.css: the Goals page inside an iPhone SE viewport", () => {
  const rule = (selector: string): string => {
    const at = css.indexOf(`\n${selector} {`);
    expect(at).toBeGreaterThan(-1);
    return css.slice(at, css.indexOf("}", at));
  };

  /*
   * A Safari tab at 375x667 leaves about 568px of visible height and the fixed tab bar
   * costs 4 + 44 + 4 + 1 = 53px. Reserving 3.5rem + 1rem = 72px for a 53px bar, plus a
   * stacked label on each of the four goal rows, put the page 8-28px over. 3.5rem +
   * 0.5rem = 64px still clears the bar by 11px, and a one-line goal row saves 26px each.
   */
  it("reserves only what the tab bar costs", () => {
    expect(rule("main")).toContain("padding-bottom: calc(3.5rem + env(safe-area-inset-bottom, 0px) + 0.5rem)");
  });

  it("keeps a goal label on the same line as its field", () => {
    expect(rule(".goal-row")).toContain("grid-template-columns: 4.5rem 1fr auto");
    expect(rule(".goal-label")).not.toContain("grid-column");
  });

  it("keeps the hint short enough to wrap in four lines at 375px", () => {
    const hint = /<p class="note" id="goals-hint">([\s\S]*?)<\/p>/.exec(html)?.[1] ?? "";
    const text = hint.trim().replace(/\s+/g, " ");
    // About 50 characters fit on a 343px line at 0.85rem.
    expect(text.length).toBeLessThanOrEqual(200);
    // The rounding disclosure is an owner requirement and must survive any copy trim.
    expect(text).toContain("a few kcal from the number you typed");
  });

  it("collapses an empty status line without taking it out of the a11y tree", () => {
    const status = rule(".status");
    expect(status).toContain("min-height: 1.2em");
    expect(rule(".status:empty")).toContain("min-height: 0");
    // display:none would stop a screen reader registering the region before the text lands.
    expect(status).not.toContain("display: none");
    expect(status).not.toContain("visibility: hidden");
  });

  it("floats the Foods and Meals confirmation above the tab bar so scrolling cannot hide it", () => {
    const start = css.indexOf("\n#foods-status:not(:empty),\n#meals-status:not(:empty) {");
    expect(start).toBeGreaterThan(-1);
    const toast = css.slice(start, css.indexOf("}", start));
    expect(toast).toContain("position: fixed");
    expect(toast).toContain("bottom: calc(53px + env(safe-area-inset-bottom, 0px)");
    // It must never swallow a tap meant for the row underneath it.
    expect(toast).toContain("pointer-events: none");
    expect(toast).not.toContain("display: none");
  });

  it("routes every Foods and Meals confirmation through the self-clearing toast", () => {
    expect(mainSrc).toMatch(/const TOAST_MS = \d+;/);
    expect(mainSrc).not.toMatch(/(foods|meals)Status\.textContent = (?!"")/);
    // 4 confirmations plus the label scan's loading, retry, result and failure lines.
    expect(mainSrc.match(/toast\(foodsStatus, /g)?.length).toBe(8);
    expect(mainSrc.match(/toast\(mealsStatus, /g)?.length).toBe(3);
  });
});

describe("src/style.css: the connection notice", () => {
  const rule = (selector: string): string => {
    const at = css.indexOf(`\n${selector} {`);
    expect(at).toBeGreaterThan(-1);
    return css.slice(at, css.indexOf("}", at));
  };

  /*
   * There is no global [hidden] rule in this stylesheet, which is why the hidden list
   * rows need one of their own. A display:grid strip without the companion rule would
   * stay on screen for ever, including online.
   */
  it("lets the hidden attribute beat display: grid", () => {
    expect(rule("#offline-notice")).toContain("display: grid");
    expect(rule("#offline-notice[hidden]")).toContain("display: none");
  });

  it("separates itself from the page below without stacking margins", () => {
    expect(rule("#offline-notice")).toContain("margin-bottom: 0.6rem");
  });

  it("drops the paragraph's default margins, which do not collapse inside a grid", () => {
    expect(rule("#offline-text")).toContain("margin: 0");
  });

  it("leaves the Reconnect button on the 44px floor and stops the row reflowing", () => {
    const retry = rule("#offline-retry");
    expect(retry).toContain("white-space: nowrap");
    // No min-height override, so the `button` rule's 2.75rem applies.
    expect(retry).not.toContain("min-height");
  });

  it("shows no spinner: the checking state is a word", () => {
    expect(css).not.toContain("@keyframes");
    expect(css).not.toContain("transition:");
  });
});

describe("src/style.css: tap targets and focus", () => {
  const rule = (selector: string): string => {
    const at = css.indexOf(`\n${selector} {`);
    expect(at).toBeGreaterThan(-1);
    return css.slice(at, css.indexOf("}", at));
  };

  it("gives the drink quick-fill the same 44px target as every other button", () => {
    expect(rule(".hint-btn")).toContain("min-height: 2.75rem");
    expect(rule(".hint-btn")).not.toContain("min-height: 1.75rem");
  });

  it("shows where keyboard focus landed on anything focusable, not just a heading", () => {
    expect(css).toContain("a:focus-visible");
    expect(css).toContain("button:focus-visible");
    expect(css).toContain("input:focus-visible");
    expect(css).toContain("summary:focus-visible");
    // The earlier heading rule is still there.
    expect(rule(".page-title:focus-visible")).toContain("outline:");
  });

  it("leaves the goals form's own gap to do the spacing", () => {
    // Both are direct children of #goals-form, which is a grid with gap: 0.6rem, so a
    // margin here was 16px of pure duplication on a page that was already over budget.
    expect(rule(".goal-slider")).not.toContain("margin-bottom");
    expect(rule(".split")).not.toContain("margin-bottom");
  });
});

describe("index.html copy budgets at 375px", () => {
  const text = (markup: string): string => markup.replace(/<[^>]*>/g, "").trim().replace(/\s+/g, " ");

  it("keeps the alcohol line to one rendered line", () => {
    const line = /<p class="alcohol-line">([\s\S]*?)<\/p>/.exec(html)?.[1] ?? "";
    // About 50 characters fit on a 343px line at 0.85rem; a second line cost 20px.
    expect(text(line).length).toBeLessThanOrEqual(40);
    expect(text(line)).toContain("7 kcal/g");
    expect(text(line)).toContain("no goal");
  });

  it("keeps the goals hint to two rendered lines without losing the disclosure", () => {
    const hint = /<p class="note" id="goals-hint">([\s\S]*?)<\/p>/.exec(html)?.[1] ?? "";
    expect(text(hint).length).toBeLessThanOrEqual(110);
    expect(text(hint)).toContain("a few kcal from the number you typed");
  });
});

describe("src/style.css: compact Foods and Meals rows", () => {
  const rule = (selector: string): string => {
    const at = css.indexOf(`\n${selector} {`);
    expect(at).toBeGreaterThan(-1);
    return css.slice(at, css.indexOf("}", at));
  };

  it("lets the hidden attribute beat display on the parked edit form and the row menu", () => {
    expect(rule("#edit-form[hidden]")).toContain("display: none");
    expect(rule(".row-menu")).toContain("display: flex");
    expect(rule(".row-menu[hidden]")).toContain("display: none");
  });

  it("gives the row disclosure a 44px target without flex or grid, which Safari ignores", () => {
    const summary = rule(".row-more > summary");
    expect(summary).toContain("min-height: 2.75rem");
    expect(summary).not.toContain("display: flex");
    expect(summary).not.toContain("display: grid");
  });
});
