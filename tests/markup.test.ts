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
  ...MACRO_KEYS.flatMap((k) => [`goal-${k}`, `goal-${k}-pct`, `seg-${k}`]),
  "split",
  "split-a",
  "split-b",
  "food-search",
  "meal-list",
  "meals-empty",
  "meal-form",
  "meal-builder",
  "meal-builder-empty",
  "meal-total",
  "meal-error",
  "offline-notice",
  "offline-text",
  "offline-retry",
  "day-prev",
  "day-next",
  "day-picker",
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

  // Past days are shown through a native date input, so none of these words is needed:
  // "history" would mean the navigation-entry API, which hash routing must not touch.
  it("keeps the navigation-entry API and widget-library names out of main.ts", () => {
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

  it("has one calorie slider and a split bar instead of per-macro sliders", () => {
    expect(page).toContain('id="goal-kcal-slider"');
    expect(page).toContain('min="0" max="5000" step="50"');
    for (const key of MACRO_KEYS) expect(page).not.toContain(`id="goal-${key}-slider"`);
    expect(count(page, 'type="range"')).toBe(1);
  });

  it("gives the calorie slider and both split dividers accessible names", () => {
    expect(page).toContain('aria-label="Calorie goal slider"');
    expect(page).toContain('aria-label="Protein and carbs divider"');
    expect(page).toContain('aria-label="Carbs and fat divider"');
    expect(count(page, 'role="slider"')).toBe(2);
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
    // adjust, saved-food, meal, and goals errors.
    expect(count(html, 'role="alert"')).toBe(4);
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

describe("goal drags compute every step from the drag-start goals", () => {
  const main = mainSrc;
  it("the calorie slider uses the drag snapshot", () => {
    expect(main).toContain("setCalorieGoal(fromDragBase(), Number(kcalGoalSlider.value))");
    expect(main).toContain('kcalGoalSlider.addEventListener("change", endDrag)');
  });
  it("the split bar holds calories at their drag-start value", () => {
    expect(main).toContain("goalsFromSplit(splitDrag.kcal, splitDrag.handles)");
    expect(main).toContain("setPointerCapture");
  });
});

/*
 * One connection notice for the whole app. It sits outside the four page sections, so
 * it cannot be lost by changing page and there is nothing to keep in sync. It announces
 * through the status role, which is an implicit polite region: a literal live-region
 * attribute would break the per-page counts pinned above.
 */
describe("the connection notice", () => {
  const notice = html.slice(html.indexOf('id="offline-notice"'), html.indexOf("</div>", html.indexOf('id="offline-notice"')));

  it("sits outside every page section, so all four pages show it", () => {
    expect(html.indexOf('id="offline-notice"')).toBeLessThan(html.indexOf('id="page-today"'));
    for (const route of ROUTES) {
      const at = html.indexOf(`id="page-${route}"`);
      expect(html.slice(at, html.indexOf("</section>", at))).not.toContain("offline-notice");
    }
  });

  it("ships hidden and polite without adding a live-region attribute", () => {
    expect(html).toContain('<div id="offline-notice" role="status" hidden>');
    expect(count(html, 'role="status"')).toBe(1);
    expect(notice).not.toContain("aria-live");
    expect(notice).not.toContain('class="status"');
    expect(notice).not.toContain('role="alert"');
  });

  it("leaves the pinned per-page region counts exactly as they were", () => {
    expect(count(html, "aria-live=")).toBe(4);
    expect(count(html, 'class="status"')).toBe(4);
    expect(count(html, 'role="alert"')).toBe(4);
  });

  it("ships the same sentence macros.ts would produce, plus a Reconnect button", () => {
    expect(notice).toContain("No connection. Entries still save on this phone.");
    expect(notice).toContain(">Reconnect<");
    expect(notice).toContain('type="button"');
  });

  it("orders the tabs by how often each page is used", () => {
    const order = ["today", "foods", "add", "goals"].map((r) => html.indexOf(`id="tab-${r}"`));
    expect(order.every((at) => at > -1)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it("keeps the day controls in the Today heading row, with a native date input", () => {
    const today = html.slice(html.indexOf('id="page-today"'), html.indexOf('class="bars"'));
    expect(today).toContain('class="day-nav"');
    expect(today).toContain('id="today-heading" tabindex="-1"');
    expect(today).toContain('<input type="date" id="day-picker"');
    expect(today).toContain('id="day-next" class="day-step" aria-label="Next day" disabled');
  });

  it("adds no fifth page, route or tab", () => {
    expect(count(html, 'class="tab"')).toBe(4);
    expect(count(html, "<section")).toBe(5); // four pages plus the today-log section
  });
});

describe("main.ts connection wiring", () => {
  it("probes the origin with a request the worker hands straight to the network", () => {
    // A GET would be answered from the precache (manifest.webmanifest is precached), so
    // it would report "online" with no signal, and would be stored on the way back.
    expect(mainSrc).toContain('method: "HEAD"');
    expect(mainSrc).toContain('cache: "no-store"');
    expect(mainSrc).toContain("AbortController");
    expect(mainSrc).toContain("manifest.webmanifest?probe=");
    expect(mainSrc).toContain("import.meta.env.BASE_URL");
  });

  it("judges the probe by whether it resolves, not by navigator.onLine", () => {
    const at = mainSrc.indexOf('offlineRetry.addEventListener("click"');
    expect(at).toBeGreaterThan(-1);
    const handler = mainSrc.slice(at, mainSrc.indexOf("});", at));
    expect(handler).not.toContain("navigator.onLine");
    expect(handler).not.toContain("response.ok");
    expect(handler).toContain("originAnswers()");
  });

  it("shows a checking state and reports the outcome as text", () => {
    expect(mainSrc).toContain("reconnectButtonText(");
    expect(mainSrc).toContain("connectionNoticeText(");
    expect(mainSrc).toContain('paintConnection("checking")');
    expect(mainSrc).toContain('paintConnection("failed")');
    expect(mainSrc).toContain('paintConnection("restored")');
  });

  it("asks the worker for an update behind a guard that cannot throw", () => {
    const at = mainSrc.indexOf("async function askWorkerForUpdate(");
    expect(at).toBeGreaterThan(-1);
    const body = mainSrc.slice(at, mainSrc.indexOf("\n}", at));
    expect(body).toContain('"serviceWorker" in navigator');
    expect(body).toContain("navigator.serviceWorker.getRegistration()");
    expect(body).toContain("registration?.update()");
    expect(body).toContain("catch");
  });

  it("keeps 'Back online.' on screen before hiding the strip", () => {
    // Writing the text and hiding the region in one task means it is never painted or
    // announced, which is what the first version of this feature did.
    const at = mainSrc.indexOf("function showRestored(");
    expect(at).toBeGreaterThan(-1);
    const body = mainSrc.slice(at, mainSrc.indexOf("\n}", at));
    expect(body).toContain('paintConnection("restored")');
    expect(body).not.toContain("offlineNotice.hidden = true");
    expect(body).toContain("setTimeout(hideConnection, RESTORED_HOLD_MS)");
    const click = mainSrc.slice(mainSrc.indexOf('offlineRetry.addEventListener("click"'));
    expect(click.slice(0, click.indexOf("});"))).toContain("showRestored()");
  });

  it("unhides the status region before writing its first words", () => {
    const at = mainSrc.indexOf("function showConnection(");
    expect(at).toBeGreaterThan(-1);
    const body = mainSrc.slice(at, mainSrc.indexOf("\n}", at));
    expect(body.indexOf("offlineNotice.hidden = false")).toBeLessThan(body.indexOf("requestAnimationFrame"));
    expect(body).toContain("requestAnimationFrame(() => paintConnection(phase))");
  });

  it("moves focus off the button it is about to hide", () => {
    const at = mainSrc.indexOf('offlineRetry.addEventListener("click"');
    expect(mainSrc.slice(at, mainSrc.indexOf("});", at))).toContain("HEADING_OF[routeFrom(location.hash)]).focus()");
  });

  it("appears and disappears with no reload, and never polls", () => {
    expect(mainSrc).toContain('window.addEventListener("online", syncConnection)');
    expect(mainSrc).toContain('window.addEventListener("offline", syncConnection)');
    expect(count(mainSrc, "visibilitychange")).toBeGreaterThanOrEqual(2);
    // One interval only: the day-rollover one. No connectivity heartbeat.
    expect(count(mainSrc, "setInterval")).toBe(1);
  });

  it("keeps the day-rollover visibility listener exactly as it was", () => {
    expect(mainSrc).toContain('document.addEventListener("visibilitychange", checkDayRollover)');
  });
});

describe("UI fixes", () => {
  it("keeps the meal builder's empty state in step with the search", () => {
    const at = mainSrc.indexOf("function applySearch(");
    const body = mainSrc.slice(at, mainSrc.indexOf("\n}", at));
    expect(body).toContain("mealBuilderEmpty");
    expect(body).toContain("builderEmptyText(");
  });

  it("cannot send focus to a row the search is hiding", () => {
    const at = mainSrc.indexOf("function focusAfterDelete(");
    expect(mainSrc.slice(at, mainSrc.indexOf("\n}", at))).toContain(":not([hidden])");
  });

  it("builds every rejected-field sentence in macros.ts", () => {
    expect(mainSrc).not.toContain("must be grams between");
    expect(mainSrc).not.toContain("must be a whole number between");
    expect(mainSrc).toContain("amountFieldError(");
    expect(mainSrc).toContain("goalFieldError(");
    // This one stays here: it belongs to the form, not to a single field.
    expect(mainSrc).toContain("Enter at least one value greater than 0.");
  });
});
