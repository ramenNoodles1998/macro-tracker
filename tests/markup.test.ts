import html from "../index.html?raw";
import mainSrc from "../src/main.ts?raw";
import { AMOUNT_KEYS, MACRO_KEYS } from "../src/macros";

const count = (haystack: string, needle: string): number => haystack.split(needle).length - 1;
const ROUTES = ["today", "add", "foods", "goals"];

/** Every id main.ts looks up with el(). A missing one throws at page load. */
const REQUIRED_IDS = [
  "kcal",
  "kcal-bar",
  "kcal-goal",
  "kcal-note",
  "adjust-error",
  "add-status",
  "foods-status",
  "goals-status",
  "today-status",
  "today-log",
  "today-log-empty",
  "today-log-heading",
  "add-form",
  "drink-fill",
  "today-heading",
  "add-heading",
  "saved-heading",
  "saved-list",
  "saved-empty",
  "saved-new",
  "saved-form",
  "saved-error",
  "goals-heading",
  "goals-form",
  "goals-error",
  "goals-hint",
  "tabbar",
  "goal-kcal",
  "goal-kcal-slider",
  ...ROUTES.flatMap((r) => [`page-${r}`, `tab-${r}`]),
  ...AMOUNT_KEYS.flatMap((k) => [`${k}-value`, `${k}-amount`]),
  ...MACRO_KEYS.flatMap((k) => [`${k}-goal`, `${k}-note`, `${k}-bar`]),
  ...MACRO_KEYS.flatMap((k) => [`goal-${k}`, `goal-${k}-slider`]),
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

  it("reads the local day inside commitAdd instead of a cached value", () => {
    const commitBody = mainSrc.slice(mainSrc.indexOf("function commitAdd("));
    expect(commitBody.slice(0, commitBody.indexOf("\n}"))).toContain("localDay()");
  });

  it("repaints only the numbers on a write, so saved-row buttons keep focus", () => {
    const commitBody = mainSrc.slice(mainSrc.indexOf("function commitAdd("));
    const body = commitBody.slice(0, commitBody.indexOf("\n}"));
    expect(body).toContain("renderTotals()");
    expect(body).not.toContain("renderSaved()");
  });

  it("restores focus after the saved list is rebuilt", () => {
    expect(mainSrc).toContain("focusAfterDelete");
    expect(mainSrc).toContain(".focus()");
  });

  it("requires at least one value greater than 0 from the unified add form", () => {
    expect(mainSrc).not.toContain("DEFAULT_STEP");
    expect(mainSrc).toContain("Enter at least one value greater than 0.");
  });
});

describe("four pages behind one hash router", () => {
  it.each(ROUTES)("ships a #page-%s section with the page class", (route) => {
    const tag = /<section id="page-[a-z]+"[^>]*>/g;
    const sections = html.match(tag) ?? [];
    const mine = sections.find((s) => s.includes(`id="page-${route}"`)) ?? "";
    expect(mine).toContain('class="page"');
    expect(mine).toContain("aria-labelledby=");
  });

  it("hides every page but Today in the source, so a pre-script paint is not blank", () => {
    expect(count(html, 'class="page" hidden')).toBe(3);
    const today = /<section id="page-today"[^>]*>/.exec(html)?.[0] ?? "";
    expect(today).not.toContain("hidden");
  });

  it("navigates with plain anchors, not the ARIA tabs pattern", () => {
    expect(html).toContain('<nav id="tabbar" aria-label="Sections">');
    for (const route of ROUTES) expect(count(html, `href="#${route}"`)).toBe(1);
    expect(count(html, 'aria-current="page"')).toBe(1);
    expect(html).not.toContain('role="tablist"');
    expect(html).not.toContain('role="tab"');
  });

  it("gives each tab a text label and hides its glyph from assistive tech", () => {
    expect(count(html, 'class="tab-label"')).toBe(4);
    expect(count(html, 'class="tab-icon" viewBox="0 0 24 24" aria-hidden="true"')).toBe(4);
  });

  it.each(["today-heading", "add-heading", "saved-heading", "goals-heading"])(
    "makes #%s focusable, because focus moves to the heading on a route change",
    (id) => {
      expect(html).toContain(`id="${id}" tabindex="-1"`);
    },
  );

  it("stays a single HTML entry, so nothing extra lands in the precache list", () => {
    expect(count(html, "<html")).toBe(1);
  });
});

describe("the goal bar graph", () => {
  it("draws four bars, calories first, each an image with a text equivalent", () => {
    const bars = html.match(/<div class="bar" id="([a-z]+)-bar"/g) ?? [];
    expect(bars.map((b) => /id="([a-z]+)-bar"/.exec(b)?.[1])).toEqual([
      "kcal",
      "protein",
      "carbs",
      "fat",
    ]);
    expect(count(html, 'role="img" aria-label=')).toBe(4);
    expect(count(html, 'class="bar-fill"')).toBe(4);
  });

  it("replaced <progress>, which cannot show an over-goal state portably", () => {
    expect(html).not.toContain("<progress");
  });

  it("gives alcohol a number and nothing else: no bar, no goal, no note", () => {
    expect(html).not.toContain('id="alcohol-bar"');
    expect(html).not.toContain('id="alcohol-goal"');
    expect(html).not.toContain('id="alcohol-note"');
    expect(html).toContain('id="alcohol-value"');
  });
});

describe("goals are four linked numbers with no direct calorie entry", () => {
  const page = html.slice(html.indexOf('id="page-goals"'), html.indexOf("</section>", html.indexOf('id="page-goals"')));

  it("has no Save button: every field commit and every tap writes at once", () => {
    expect(page).not.toContain('type="submit"');
  });

  it("has sliders for all four goal values", () => {
    for (const key of ["kcal", ...MACRO_KEYS]) {
      expect(page).toContain(`id="goal-${key}-slider"`);
      expect(page).toContain(`type="range"`);
    }
    // Calorie slider range
    expect(page).toContain('min="0" max="5000" step="50"');
    // Protein/carbs slider range
    expect(page).toContain('min="0" max="500" step="5"');
    // Fat slider range
    expect(page).toContain('min="0" max="250" step="5"');
  });

  it("sliders have accessible labels", () => {
    expect(page).toContain('aria-label="Calorie goal slider"');
    expect(page).toContain('aria-label="Protein goal slider"');
    expect(page).toContain('aria-label="Carbs goal slider"');
    expect(page).toContain('aria-label="Fat goal slider"');
  });

  it("keeps alcohol out of goals entirely", () => {
    expect(page).not.toContain("alcohol");
  });

  it("warns that the calorie total can land a few kcal off the typed value", () => {
    expect(page).toContain('id="goals-hint"');
    expect(page).toContain("a few kcal from the number you typed");
  });

  it("has no field anywhere that sets a calorie total directly", () => {
    expect(html).not.toContain('name="calories"');
    expect(count(html, 'id="goal-kcal"')).toBe(1);
  });
});

describe("Add page unified form", () => {
  const addPage = html.slice(html.indexOf('id="page-add"'), html.indexOf("</section>", html.indexOf('id="page-add"')));

  it("has a single form with a submit button", () => {
    expect(addPage).toContain('id="add-form"');
    expect(addPage).toContain('novalidate');
    expect(addPage).toContain('type="submit"');
  });

  it("has a drink-fill hint button for the alcohol field", () => {
    expect(addPage).toContain('id="drink-fill"');
    // The hint text must not say "drink-add"
    expect(addPage).not.toContain('id="drink-add"');
  });

  it("has no subtract buttons on the Add page", () => {
    for (const key of AMOUNT_KEYS) {
      expect(addPage).not.toContain(`id="${key}-add"`);
      expect(addPage).not.toContain(`id="${key}-sub"`);
    }
  });
});

describe("Today page log section", () => {
  const todayPage = html.slice(html.indexOf('id="page-today"'), html.indexOf("</section>", html.indexOf("today-log-section")));

  it("has a log list and empty-state message", () => {
    expect(todayPage).toContain('id="today-log"');
    expect(todayPage).toContain('id="today-log-empty"');
  });

  it("has a status node for confirmations", () => {
    expect(todayPage).toContain('id="today-status"');
    expect(todayPage).toContain('aria-live="polite"');
  });
});

describe("main.ts routing", () => {
  it("routes on the hash alone, with no navigation-entry writes", () => {
    expect(mainSrc).toContain('addEventListener("hashchange"');
    expect(mainSrc).toContain("location.hash");
    expect(mainSrc).toContain("aria-current");
  });

  it("falls back to Today for an empty or unknown hash", () => {
    const body = mainSrc.slice(mainSrc.indexOf("function routeFrom("));
    expect(body.slice(0, body.indexOf("\n}"))).toContain('"today"');
  });

  it("moves focus on a route change but not on first paint", () => {
    const body = mainSrc.slice(mainSrc.indexOf("function showRoute("));
    expect(body.slice(0, body.indexOf("\n}"))).toContain(".focus()");
    expect(mainSrc).toContain("showRoute(routeFrom(location.hash), false)");
  });

  it("derives every calorie number instead of storing one", () => {
    expect(mainSrc).toContain("setCalorieGoal");
    expect(mainSrc).toContain("goalCalories(");
    expect(mainSrc).toContain("calorieProgress(");
  });

  it("keeps the goals repaint out of commitAdd, so saved-row focus survives a write", () => {
    const commitBody = mainSrc.slice(mainSrc.indexOf("function commitAdd("));
    expect(commitBody.slice(0, commitBody.indexOf("\n}"))).not.toContain("renderGoals()");
  });
});

/*
 * Every number the app keeps is painted on Today. Today is display:none whenever another
 * page is open, so an action taken on Add, Foods or Goals had no visible or announced
 * result at all — a tap on Foods looked like nothing, and a second tap double-added the
 * food. Each page now carries its own polite status line.
 */
describe("per-page confirmations", () => {
  const section = (route: string): string => {
    const at = html.indexOf(`id="page-${route}"`);
    expect(at).toBeGreaterThan(-1);
    return html.slice(at, html.indexOf("</section>", at));
  };

  it.each([
    ["add", "add-status"],
    ["foods", "foods-status"],
    ["goals", "goals-status"],
  ])("puts #%s's status line inside its own page", (route, id) => {
    expect(section(route)).toContain(`id="${id}" aria-live="polite"`);
  });

  it("gives each page exactly one live region, so none can talk over another", () => {
    for (const route of ROUTES) expect(count(section(route), 'aria-live="polite"')).toBe(1);
    expect(count(html, "aria-live=")).toBe(4);
  });

  it("keeps the status line separate from the error line, which stays assertive", () => {
    // 4 status elements: add-status, foods-status, goals-status, today-status
    expect(count(html, 'class="status"')).toBe(4);
    expect(count(html, 'role="alert"')).toBe(3);
    expect(html).not.toContain('class="status" role="alert"');
  });

  it("writes a confirmation from every successful action", () => {
    // The Foods page add button: the P1 this round exists to fix.
    expect(mainSrc).toContain("foodsStatus.textContent = addedFoodText(");
    expect(mainSrc).toContain("foodsStatus.textContent = savedFoodText(");
    expect(mainSrc).toContain("foodsStatus.textContent = deletedFoodText(");
    expect(mainSrc).toContain("addStatus.textContent = addedAmountsText(");
    expect(mainSrc).toContain("goalsStatus.textContent = goalsSavedText(");
  });

  it("clears last page's confirmation on a route change", () => {
    const body = mainSrc.slice(mainSrc.indexOf("function showRoute("));
    expect(body.slice(0, body.indexOf("\n}"))).toContain("clearStatuses()");
  });
});

describe("the goals page never shows a number state does not hold", () => {
  it("repaints the fields from state on a route change", () => {
    const body = mainSrc.slice(mainSrc.indexOf("function showRoute("));
    expect(body.slice(0, body.indexOf("\n}"))).toContain("renderGoals()");
  });

  it("puts the stored goal back when an entry is rejected", () => {
    // Both reject branches restore the field; "abc" must not survive a blur.
    expect(mainSrc).toContain("input.value = formatGrams(state.goals[key]);");
    expect(count(mainSrc, "kcalGoalInput.value = String(goalCalories(state.goals));")).toBe(3);
  });

  it("treats a blank calorie field the way the macro fields treat a blank", () => {
    const handler = mainSrc.slice(mainSrc.indexOf('kcalGoalInput.addEventListener("input"'));
    const body = handler.slice(0, handler.indexOf("});"));
    expect(body).toContain('kcalGoalInput.value.trim() === ""');
    expect(body).toContain("blank ||");
  });
});

describe("Foods page calorie display", () => {
  it("shows calories per saved food row", () => {
    expect(mainSrc).toContain("item-kcal");
    expect(mainSrc).toContain("calories(item)");
  });
});

describe("goal sliders compute every drag step from the drag-start goals", () => {
  const main = mainSrc;
  it("slider input handlers use the drag snapshot, not the last rounded state", () => {
    expect(main).toContain("setCalorieGoal(fromDragBase(), Number(kcalGoalSlider.value))");
    expect(main).toContain("setMacroGoalAnchored(fromDragBase(), key, Number(slider.value))");
  });
  it("a drag ends on change and a new touch starts fresh", () => {
    expect(main).toContain('kcalGoalSlider.addEventListener("change", endDrag)');
    expect(main).toContain('slider.addEventListener("change", endDrag)');
    expect(main).toContain('slider.addEventListener("pointerdown", endDrag)');
  });
});
