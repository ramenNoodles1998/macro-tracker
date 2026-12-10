/**
 * Text-level guards for "Scan nutrition label". The OCR itself needs a browser, so it is
 * checked by hand in Playwright; these pin the parts that keep it offline, private and
 * thumb-sized.
 */
import html from "../index.html?raw";
import css from "../src/style.css?raw";
import mainSrc from "../src/main.ts?raw";
import scanSrc from "../src/scan.ts?raw";
import pkg from "../package.json?raw";

/** One CSS rule's body, for a selector written at column 0 with `{` on the same line. */
function rule(selector: string): string {
  const start = css.indexOf("\n" + selector + " {");
  expect(start).toBeGreaterThan(-1);
  return css.slice(start, css.indexOf("}", start));
}

describe("scan control markup", () => {
  const form = html.slice(html.indexOf('<form id="saved-form"'), html.indexOf("</form>", html.indexOf('<form id="saved-form"')));

  it("is a photo input inside the new-food form, above the name field", () => {
    expect(form).toContain('<input type="file" id="scan-input" accept="image/*" />');
    expect(form.indexOf('id="scan-input"')).toBeLessThan(form.indexOf('name="name"'));
  });

  it("does not force the camera, so a photo already taken can be picked too", () => {
    expect(form).not.toMatch(/<input[^>]*\scapture/);
  });

  it("names the input through its label", () => {
    expect(form).toMatch(/<label class="scan-pick" id="scan-pick">Scan nutrition label\s*<input type="file"/);
  });
});

describe("scan control styles", () => {
  it("is a 44px target and its invisible input covers all of it", () => {
    expect(rule(".scan-pick")).toContain("min-height: 2.75rem");
    const input = rule(".scan-pick input");
    expect(input).toContain("inset: 0");
    expect(input).toContain("opacity: 0");
  });

  it("keeps the input at 1rem so iOS never zooms on it", () => {
    expect(rule(".scan-pick input")).toContain("font-size: 1rem");
  });

  it("shows keyboard focus on the visible face", () => {
    expect(rule(".scan-pick:focus-within")).toContain("outline: 2px solid var(--accent)");
  });
});

describe("the label reader stays on this origin", () => {
  it("never names a CDN, so every file comes from the precached build", () => {
    expect(scanSrc).not.toMatch(/https?:\/\//);
    expect(scanSrc).toContain("workerPath: absolute(workerUrl)");
    expect(scanSrc).toContain("corePath: absolute(coreUrl)");
    expect(scanSrc).toContain("langPath: absolute(import.meta.env.BASE_URL)");
  });

  it("skips Tesseract's IndexedDB copy and blob: worker", () => {
    expect(scanSrc).toContain('cacheMethod: "none"');
    expect(scanSrc).toContain("workerBlobURL: false");
  });

  it("loads the library only on first scan, and always terminates the worker", () => {
    expect(scanSrc).toContain('import("tesseract.js")');
    expect(scanSrc).not.toMatch(/^import [^\n]*from "tesseract\.js";/m);
    expect(scanSrc).toMatch(/finally \{\s*await worker\.terminate\(\);/);
    expect(mainSrc).toContain('await import("./scan")');
    expect(mainSrc).not.toMatch(/^import [^\n]*from "\.\/scan";/m);
  });

  it("pins the reader's packages to exact versions", () => {
    const deps = (JSON.parse(pkg) as { dependencies: Record<string, string> }).dependencies;
    expect(deps["tesseract.js"]).toMatch(/^\d+\.\d+\.\d+$/);
    expect(deps["tesseract.js-core"]).toBe(deps["tesseract.js"]);
  });
});

describe("main.ts scan wiring", () => {
  it("fills the form but never saves it", () => {
    const start = mainSrc.indexOf("async function scanLabel");
    const body = mainSrc.slice(start, mainSrc.indexOf("\n}\n", start));
    expect(body).toContain("fillFromLabel(best)");
    expect(body).not.toContain("saveState");
    expect(body).not.toContain("requestSubmit");
  });

  it("blocks a second scan while one runs and re-enables afterwards", () => {
    expect(mainSrc).toContain("scanInput.disabled = true;");
    expect(mainSrc).toMatch(/finally \{\s*scanInput\.disabled = false;/);
  });

  it("clears the input so the same photo can be picked again", () => {
    expect(mainSrc).toContain('scanInput.value = "";');
  });
});
