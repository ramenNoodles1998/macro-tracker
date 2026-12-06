import html from "../index.html?raw";
import mainSrc from "../src/main.ts?raw";
import { AMOUNT_KEYS, MACRO_KEYS } from "../src/macros";

/** Every id main.ts looks up with el(). A missing one throws at page load. */
const REQUIRED_IDS = [
  "kcal",
  "adjust-error",
  "drink-add",
  "saved-heading",
  "saved-list",
  "saved-empty",
  "saved-form",
  "saved-error",
  "goals-form",
  "goals-error",
  ...AMOUNT_KEYS.flatMap((k) => [`${k}-value`, `${k}-amount`, `${k}-add`, `${k}-sub`]),
  ...MACRO_KEYS.flatMap((k) => [`${k}-goal`, `${k}-note`, `${k}-bar`]),
];

describe("index.html element contract", () => {
  it.each(REQUIRED_IDS)('defines #%s', (id) => {
    expect(html).toContain(`id="${id}"`);
  });

  it("defines each id exactly once", () => {
    for (const id of REQUIRED_IDS) {
      expect(html.split(`id="${id}"`).length - 1).toBe(1);
    }
  });

  it("names the saved-food form fields main.ts reads", () => {
    for (const name of ["name", ...AMOUNT_KEYS]) expect(html).toContain(`name="${name}"`);
  });

  it("has no alcohol goal input, because alcohol is not a macro goal", () => {
    const goalsForm = html.slice(html.indexOf('id="goals-form"'), html.indexOf("</form>", html.indexOf('id="goals-form"')));
    expect(goalsForm).not.toContain("alcohol");
  });

  it("loads the stylesheet and the module entry point", () => {
    expect(html).toContain('href="/src/style.css"');
    expect(html).toContain('src="/src/main.ts"');
  });

  it("makes the saved-foods heading focusable, so a delete that empties the list has a target", () => {
    expect(html).toContain('id="saved-heading" tabindex="-1"');
  });
});

describe("main.ts conventions", () => {
  it("builds DOM without innerHTML", () => {
    expect(mainSrc).not.toContain("innerHTML");
    expect(mainSrc).not.toContain("outerHTML");
    expect(mainSrc).not.toContain("insertAdjacentHTML");
  });

  it("has no history UI", () => {
    for (const banned of ["history", "chart", "calendar"]) {
      expect(mainSrc.toLowerCase()).not.toContain(banned);
    }
  });

  it("reads the local day inside commit instead of a cached value", () => {
    const commitBody = mainSrc.slice(mainSrc.indexOf("function commit("));
    expect(commitBody.slice(0, commitBody.indexOf("\n}"))).toContain("localDay()");
  });

  it("repaints only the numbers on a write, so saved-row buttons keep focus", () => {
    const commitBody = mainSrc.slice(mainSrc.indexOf("function commit("));
    const body = commitBody.slice(0, commitBody.indexOf("\n}"));
    expect(body).toContain("renderTotals()");
    expect(body).not.toContain("renderSaved()");
  });

  it("restores focus after the saved list is rebuilt", () => {
    expect(mainSrc).toContain("focusAfterDelete");
    expect(mainSrc).toContain(".focus()");
  });

  it("applies no hidden default step to an empty amount field", () => {
    expect(mainSrc).not.toContain("DEFAULT_STEP");
    expect(mainSrc).toContain("Enter grams first.");
  });
});
