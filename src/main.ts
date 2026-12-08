/** Thin DOM layer: read state, wire events, write text. All rules live in macros.ts. */
import {
  AMOUNT_KEYS,
  CALORIE_GOAL_ERROR,
  MACRO_KEYS,
  addedAmountsText,
  addedFoodText,
  addLogEntry,
  amountFieldError,
  barLabel,
  builderEmptyText,
  calorieProgress,
  calories,
  clampViewDay,
  coerceState,
  connectionNoticeText,
  dayDataFor,
  dayEmptyText,
  dayLogHeading,
  dayShownText,
  dayTitle,
  dayTotalsFor,
  deletedFoodText,
  emptyDayData,
  formatGrams,
  formatLogTime,
  goalCalories,
  goalFieldError,
  goalText,
  goalsSavedText,
  localDay,
  localISOTime,
  macroProgress,
  parseCalories,
  parseGrams,
  reconnectButtonText,
  remainderText,
  removedDayEntryText,
  removeLogEntry,
  savedFoodText,
  setCalorieGoal,
  setDayData,
  setMacroGoalAnchored,
  shiftDay,
  goalsFromSplit,
  moveSplitHandle,
  nearestSplitHandle,
  splitHandles,
  splitPercents,
  addedMealText,
  buildMeal,
  clampServings,
  matchesSearch,
  mealSummary,
  mealTotals,
  savedMealText,
  MAX_SERVINGS,
  type Meal,
  type SplitHandles,
  sumLog,
  type AmountKey,
  type AppState,
  type ConnectionState,
  type DayTotals,
  type Goals,
  type LogEntry,
  type MacroKey,
  type Progress,
  type SavedItem,
} from "./macros";
import { loadState, saveState } from "./storage";

let state = loadState();
let today = localDay();
/**
 * The day the Today page is showing. Normally `today`; the arrows and the date picker
 * move it back to an earlier day. Every add still lands on `today`.
 */
let viewDay = today;

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`missing element #${id}`);
  return node as T;
}

const kcalEl = el("kcal");
const adjustError = el("adjust-error");
const savedHeading = el("saved-heading");
const savedList = el<HTMLUListElement>("saved-list");
const savedEmpty = el("saved-empty");
const savedForm = el<HTMLFormElement>("saved-form");
const savedError = el("saved-error");
const goalsForm = el<HTMLFormElement>("goals-form");
const goalsError = el("goals-error");
const todayLog = el<HTMLUListElement>("today-log");
const todayLogEmpty = el("today-log-empty");
const todayStatus = el("today-status");
const addForm = el<HTMLFormElement>("add-form");
const drinkFill = el<HTMLButtonElement>("drink-fill");
const todayHeading = el("today-heading");
const todayLogHeading = el("today-log-heading");
const dayPrev = el<HTMLButtonElement>("day-prev");
const dayNext = el<HTMLButtonElement>("day-next");
const dayPicker = el<HTMLInputElement>("day-picker");

/*
 * One confirmation line per page. Every number the app keeps is painted on Today, which
 * is display:none while any other page is open, so an action taken elsewhere used to
 * leave no trace on screen at all. Each of these is a polite live region, and only the
 * open page is in the accessibility tree, so they cannot talk over each other.
 */
const addStatus = el("add-status");
const foodsStatus = el("foods-status");
const goalsStatus = el("goals-status");

function clearStatuses(): void {
  for (const node of [addStatus, foodsStatus, goalsStatus, todayStatus]) node.textContent = "";
}

function field(form: HTMLFormElement, name: string): string {
  const value = new FormData(form).get(name);
  return typeof value === "string" ? value : "";
}

/* ---------------------------------------------------------------------------
 * Routing. Four pages, one per URL hash, so a reload and the back gesture both
 * land where the user was and the installed app opens on Today. The anchors in
 * the tab bar need no click handler: the browser sets the hash, "hashchange"
 * fires, and we repaint. That is the whole router — no library, no URL writes.
 * ------------------------------------------------------------------------ */

const ROUTES = ["today", "add", "foods", "goals"] as const;
type Route = (typeof ROUTES)[number];

const HEADING_OF: Record<Route, string> = {
  today: "today-heading",
  add: "add-heading",
  foods: "saved-heading",
  goals: "goals-heading",
};

/**
 * Empty, unknown and mixed-case hashes all resolve to Today.
 */
function routeFrom(hash: string): Route {
  const name = hash.replace(/^#\/?/, "").toLowerCase();
  return (ROUTES as readonly string[]).includes(name) ? (name as Route) : "today";
}

/**
 * The `hidden` attribute does all the work: it drops the inactive page out of the
 * accessibility tree and out of tab order in one go.
 */
function showRoute(route: Route, moveFocus: boolean): void {
  for (const name of ROUTES) {
    el(`page-${name}`).hidden = name !== route;
    const tab = el(`tab-${name}`);
    if (name === route) tab.setAttribute("aria-current", "page");
    else tab.removeAttribute("aria-current");
  }
  // A confirmation belongs to the tap that earned it, not to the next visit.
  clearStatuses();
  // The tab says "Today", so arriving from any tab shows today, not the last day looked at.
  if (viewDay !== today) {
    viewDay = today;
    renderTotals();
    renderLog();
  }
  renderDayNav();
  // Repaint the goal fields from state: a rejected entry is the only thing that can put
  // text in a field that state does not hold, and leaving and returning must clear it.
  renderGoals();
  if (moveFocus) el(HEADING_OF[route]).focus();
}

/**
 * Adds a log entry to today, saves, and re-renders.
 * The day key is read here rather than cached, so a press right after midnight lands on
 * the new day. Only the numbers and log are repainted — the saved list keeps its nodes.
 */
function commitAdd(entry: LogEntry): void {
  today = localDay();
  viewDay = today;
  state = addLogEntry(state, today, entry);
  saveState(state);
  renderTotals();
  renderLog();
}

/** Removes a log entry from the day being shown (by id), saves, and re-renders. */
function commitRemove(id: string): void {
  state = removeLogEntry(state, viewDay, id);
  saveState(state);
  renderTotals();
  renderLog();
}

/** Writes the goals and repaints both the fields and the bars they drive. */
function commitGoals(next: Goals): void {
  state = { ...state, goals: next };
  saveState(state);
  renderGoals();
  renderTotals();
  // The bars that moved are on Today, so the Goals page says what landed here.
  goalsStatus.textContent = goalsSavedText(state.goals);
}

function savedSummary(item: SavedItem): string {
  const parts = [`P ${formatGrams(item.protein)}`, `C ${formatGrams(item.carbs)}`, `F ${formatGrams(item.fat)}`];
  if (item.alcohol > 0) parts.push(`A ${formatGrams(item.alcohol)}`);
  return `${parts.join(" · ")} g`;
}

function savedRow(item: SavedItem): HTMLLIElement {
  const li = document.createElement("li");

  const name = document.createElement("span");
  name.className = "name";
  name.textContent = item.name;

  const macros = document.createElement("span");
  macros.className = "macros";
  macros.textContent = savedSummary(item);

  const kcalSpan = document.createElement("span");
  kcalSpan.className = "item-kcal";
  kcalSpan.textContent = `${calories(item)}\u00a0kcal`; // keeps "kcal" with its number

  const add = document.createElement("button");
  add.type = "button";
  add.className = "add";
  add.textContent = "Add";
  add.setAttribute("aria-label", `Add ${item.name} to today`);
  add.addEventListener("click", () => {
    const entry: LogEntry = {
      id: crypto.randomUUID(),
      time: localISOTime(),
      label: item.name,
      protein: item.protein,
      carbs: item.carbs,
      fat: item.fat,
      alcohol: item.alcohol,
    };
    commitAdd(entry);
    foodsStatus.textContent = addedFoodText(item, dayTotalsFor(state, today));
  });

  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "remove";
  remove.textContent = "Delete";
  remove.setAttribute("aria-label", `Delete saved food ${item.name}`);
  remove.addEventListener("click", () => {
    if (!window.confirm(`Delete "${item.name}"?`)) return;
    const row = state.saved.findIndex((s) => s.id === item.id);
    state = { ...state, saved: state.saved.filter((s) => s.id !== item.id) };
    saveState(state);
    renderSaved();
    foodsStatus.textContent = deletedFoodText(item.name);
    focusAfterDelete(row);
  });

  // Same two-line layout for every row, however long the name: name over its numbers on the
  // left, buttons on the right.
  const kcalSep = document.createTextNode(" · ");
  const meta = document.createElement("span");
  meta.className = "meta";
  meta.append(macros, kcalSep, kcalSpan);
  const text = document.createElement("div");
  text.className = "row-text";
  text.append(name, meta);
  const actions = document.createElement("div");
  actions.className = "row-actions";
  actions.append(add, remove);
  li.dataset["search"] = item.name;
  li.append(text, actions);
  return li;
}

/**
 * The deleted row's button no longer exists, so keyboard focus would fall to <body>.
 * Move it to the Delete button that took that row's place (the last row when the
 * deleted one was last), or to the section heading once nothing is left.
 * Hidden rows are skipped: with a search active the rows that do not match are
 * display:none, and .focus() on one of those does nothing at all.
 */
function focusAfterDelete(row: number): void {
  const buttons = savedList.querySelectorAll<HTMLButtonElement>(":scope > li:not([hidden]) button.remove");
  const next = buttons[Math.min(row, buttons.length - 1)];
  if (next) next.focus();
  else savedHeading.focus();
}

const BAR_NAMES: Record<"kcal" | MacroKey, string> = {
  kcal: "Calories",
  protein: "Protein",
  carbs: "Carbs",
  fat: "Fat",
};

/**
 * Paints one bar of the goal graph.
 */
function renderBar(key: "kcal" | MacroKey, p: Progress, unit: string): void {
  el(`${key}-goal`).textContent = goalText(p, unit);
  const note = el(`${key}-note`);
  note.textContent = remainderText(p, unit);
  note.classList.toggle("over", p.over > 0);
  const bar = el(`${key}-bar`);
  bar.setAttribute("aria-label", barLabel(BAR_NAMES[key], p, unit));
  bar.classList.toggle("over", p.over > 0);
  bar.dataset["goal"] = p.hasGoal ? "set" : "unset";
  const fill = bar.firstElementChild;
  if (fill instanceof HTMLElement) fill.style.width = `${p.percent}%`;
}

/** Repaints the shown day's numbers and the four bars. Leaves the saved list alone. */
function renderTotals(): void {
  const day = dayTotalsFor(state, viewDay);
  kcalEl.textContent = String(calories(day));

  for (const key of AMOUNT_KEYS) el(`${key}-value`).textContent = formatGrams(day[key]);

  renderBar("kcal", calorieProgress(day, state.goals), "kcal");
  const progress = macroProgress(day, state.goals);
  for (const key of MACRO_KEYS) renderBar(key, progress[key], "g");
}

/** Rebuilds the shown day's log section, newest first. */
function renderLog(): void {
  const data = dayDataFor(state, viewDay);
  const entries = [...data.log].reverse();
  todayLog.replaceChildren(...entries.map((e) => logRow(e)));
  todayLogEmpty.hidden = entries.length > 0;
  todayLogEmpty.textContent = dayEmptyText(viewDay, today);
}

/** Heading, log label, arrows and picker for the shown day. */
function renderDayNav(): void {
  todayHeading.textContent = dayTitle(viewDay, today);
  todayLogHeading.textContent = dayLogHeading(viewDay, today);
  todayLog.setAttribute("aria-label", `${dayLogHeading(viewDay, today)} entries`);
  dayPicker.max = today;
  if (dayPicker !== document.activeElement) dayPicker.value = viewDay;
  const atToday = viewDay >= today;
  // A disabled button drops focus to <body>, so hand it to its neighbour first.
  if (atToday && dayNext === document.activeElement) dayPrev.focus();
  dayNext.disabled = atToday;
}

/** Shows another day on the Today page and says where it landed. */
function showDay(key: string): void {
  viewDay = clampViewDay(key, today);
  renderTotals();
  renderLog();
  renderDayNav();
  const data = dayDataFor(state, viewDay);
  todayStatus.textContent = dayShownText(viewDay, today, sumLog(data.log), data.log.length);
}

dayPrev.addEventListener("click", () => showDay(shiftDay(viewDay, -1)));
dayNext.addEventListener("click", () => showDay(shiftDay(viewDay, 1)));
dayPicker.addEventListener("change", () => {
  // A cleared picker (iOS has a Clear button) means "back to today".
  showDay(dayPicker.value === "" ? today : dayPicker.value);
  dayPicker.value = viewDay;
});

/** Builds one log entry list item. */
function logRow(entry: LogEntry): HTMLLIElement {
  const li = document.createElement("li");
  li.className = "log-entry";

  const timeSpan = document.createElement("span");
  timeSpan.className = "log-time";
  timeSpan.textContent = formatLogTime(entry.time);

  const labelSpan = document.createElement("span");
  labelSpan.className = "log-label";
  labelSpan.textContent = entry.label;

  const totals: DayTotals = {
    protein: entry.protein,
    carbs: entry.carbs,
    fat: entry.fat,
    alcohol: entry.alcohol,
  };
  const macrosSpan = document.createElement("span");
  macrosSpan.className = "log-macros";
  const parts: string[] = [];
  if (entry.protein > 0) parts.push(`P${formatGrams(entry.protein)}`);
  if (entry.carbs > 0) parts.push(`C${formatGrams(entry.carbs)}`);
  if (entry.fat > 0) parts.push(`F${formatGrams(entry.fat)}`);
  if (entry.alcohol > 0) parts.push(`A${formatGrams(entry.alcohol)}`);
  macrosSpan.textContent = `${parts.join(" ")} · ${calories(totals)}\u00a0kcal`;

  const removeBtn = document.createElement("button");
  removeBtn.type = "button";
  removeBtn.className = "remove";
  removeBtn.textContent = "Remove";
  removeBtn.setAttribute("aria-label", `Remove ${entry.label} at ${formatLogTime(entry.time)}`);
  removeBtn.addEventListener("click", () => {
    commitRemove(entry.id);
    const updatedDay = dayTotalsFor(state, viewDay);
    todayStatus.textContent = removedDayEntryText(entry.label, viewDay, today, updatedDay);
    focusAfterLogDelete();
  });

  const meta = document.createElement("span");
  meta.className = "meta";
  meta.append(timeSpan, document.createTextNode(" · "), macrosSpan);
  const text = document.createElement("div");
  text.className = "row-text";
  text.append(labelSpan, meta);
  li.append(text, removeBtn);
  return li;
}

/** After a log entry is removed, move focus to the next Remove button or log heading. */
function focusAfterLogDelete(): void {
  const buttons = todayLog.querySelectorAll<HTMLButtonElement>("button.remove");
  if (buttons.length > 0) {
    buttons[0]?.focus();
  } else {
    todayLogHeading.focus();
  }
}

/** Rebuilds the saved list. Only called when the list itself changed. */
function renderSaved(): void {
  savedList.replaceChildren(...state.saved.map(savedRow));
  renderMealBuilder();
  applySearch();
}

/**
 * Fills all four goal fields and sliders from state.
 */
function renderGoals(): void {
  writeGoalField("goal-kcal", String(goalCalories(state.goals)));
  writeGoalField("goal-kcal-slider", String(goalCalories(state.goals)));
  for (const key of MACRO_KEYS) {
    writeGoalField(`goal-${key}`, formatGrams(state.goals[key]));
  }
  renderSplit(splitDrag?.handles ?? splitHandles(state.goals));
}

function writeGoalField(id: string, value: string): void {
  const input = el<HTMLInputElement>(id);
  if (input === document.activeElement) return;
  input.value = value;
}

function render(): void {
  renderTotals();
  renderLog();
  renderSaved();
  renderMeals();
  renderGoals();
}

/* ---------------------------------------------------------------------------
 * Add page unified form
 * ------------------------------------------------------------------------ */

addForm.addEventListener("submit", (ev) => {
  ev.preventDefault();
  const amounts = {} as Record<AmountKey, number>;
  let anyNonZero = false;
  for (const key of AMOUNT_KEYS) {
    const raw = field(addForm, key);
    const grams = raw.trim() === "" ? 0 : parseGrams(raw);
    if (grams === null) {
      adjustError.textContent = amountFieldError(key);
      return;
    }
    amounts[key] = grams;
    if (grams > 0) anyNonZero = true;
  }
  if (!anyNonZero) {
    adjustError.textContent = "Enter at least one value greater than 0.";
    return;
  }
  adjustError.textContent = "";
  addForm.reset();
  const entry: LogEntry = {
    id: crypto.randomUUID(),
    time: localISOTime(),
    label: "Manual",
    protein: amounts.protein ?? 0,
    carbs: amounts.carbs ?? 0,
    fat: amounts.fat ?? 0,
    alcohol: amounts.alcohol ?? 0,
  };
  commitAdd(entry);
  addStatus.textContent = addedAmountsText(entry, dayTotalsFor(state, today));
});

drinkFill.addEventListener("click", () => {
  const alcoholInput = el<HTMLInputElement>("alcohol-amount");
  alcoholInput.value = "14";
  alcoholInput.focus();
});

savedForm.addEventListener("submit", (ev) => {
  ev.preventDefault();
  const name = field(savedForm, "name").trim();
  if (name === "") {
    foodsStatus.textContent = "";
    savedError.textContent = "Give the food a name.";
    return;
  }
  const amounts = {} as Record<AmountKey, number>;
  for (const key of AMOUNT_KEYS) {
    const raw = field(savedForm, key);
    const grams = raw.trim() === "" ? 0 : parseGrams(raw);
    if (grams === null) {
      foodsStatus.textContent = "";
      savedError.textContent = amountFieldError(key);
      return;
    }
    amounts[key] = grams;
  }
  savedError.textContent = "";
  const item: SavedItem = { id: crypto.randomUUID(), name, ...amounts };
  state = { ...state, saved: [...state.saved, item] };
  saveState(state);
  savedForm.reset();
  renderSaved();
  foodsStatus.textContent = savedFoodText(item.name);
});

/* ---------------------------------------------------------------------------
 * Meals: named groups of saved foods, added to today as one log entry. And one search
 * box that filters meals, foods, and the meal builder.
 * ------------------------------------------------------------------------ */

const mealList = el<HTMLUListElement>("meal-list");
const mealsEmpty = el("meals-empty");
const mealsHeading = el("meals-heading");
const mealForm = el<HTMLFormElement>("meal-form");
const mealBuilder = el<HTMLUListElement>("meal-builder");
const mealBuilderEmpty = el("meal-builder-empty");
const mealTotal = el("meal-total");
const mealError = el("meal-error");
const foodSearch = el<HTMLInputElement>("food-search");

/** Servings picked in the meal builder, by saved-food id. Cleared when a meal is saved. */
const builderServings = new Map<string, number>();

function mealRow(meal: Meal): HTMLLIElement {
  const li = document.createElement("li");
  li.dataset["search"] = `${meal.name} ${meal.parts.map((p) => p.name).join(" ")}`;

  const name = document.createElement("span");
  name.className = "name";
  name.textContent = meal.name;
  const parts = document.createElement("span");
  parts.className = "meta";
  parts.textContent = mealSummary(meal);
  const totals = mealTotals(meal);
  const numbers = document.createElement("span");
  numbers.className = "meta";
  numbers.textContent = `${savedSummary({ id: "", name: "", ...totals })} · ${calories(totals)}\u00a0kcal`;
  const text = document.createElement("div");
  text.className = "row-text";
  text.append(name, parts, numbers);

  const add = document.createElement("button");
  add.type = "button";
  add.className = "add";
  add.textContent = "Add";
  add.setAttribute("aria-label", `Add meal ${meal.name} to today`);
  add.addEventListener("click", () => {
    commitAdd({ id: crypto.randomUUID(), time: localISOTime(), label: meal.name, ...mealTotals(meal) });
    foodsStatus.textContent = addedMealText(meal, dayTotalsFor(state, today));
  });

  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "remove";
  remove.textContent = "Delete";
  remove.setAttribute("aria-label", `Delete meal ${meal.name}`);
  remove.addEventListener("click", () => {
    if (!window.confirm(`Delete meal "${meal.name}"?`)) return;
    const row = state.meals.findIndex((m) => m.id === meal.id);
    state = { ...state, meals: state.meals.filter((m) => m.id !== meal.id) };
    saveState(state);
    renderMeals();
    foodsStatus.textContent = deletedFoodText(meal.name);
    const buttons = mealList.querySelectorAll<HTMLButtonElement>("button.remove");
    const next = buttons[Math.min(row, buttons.length - 1)];
    if (next) next.focus();
    else mealsHeading.focus();
  });

  const actions = document.createElement("div");
  actions.className = "row-actions";
  actions.append(add, remove);
  li.append(text, actions);
  return li;
}

function renderMeals(): void {
  mealList.replaceChildren(...state.meals.map(mealRow));
  applySearch();
}

function builderTotalText(): string {
  const picked = buildMeal("", "preview", state.saved, Object.fromEntries(builderServings));
  if (typeof picked === "string") return "";
  const t = mealTotals(picked);
  return `This meal: ${savedSummary({ id: "", name: "", ...t })} · ${calories(t)}\u00a0kcal`;
}

function builderRow(item: SavedItem): HTMLLIElement {
  const li = document.createElement("li");
  li.dataset["search"] = item.name;

  const name = document.createElement("span");
  name.className = "name";
  name.textContent = item.name;
  const meta = document.createElement("span");
  meta.className = "meta";
  meta.textContent = `${calories(item)}\u00a0kcal each`;
  const text = document.createElement("div");
  text.className = "row-text";
  text.append(name, meta);

  const count = document.createElement("output");
  count.setAttribute("aria-live", "polite");
  const paint = (): void => {
    const n = builderServings.get(item.id) ?? 0;
    count.textContent = String(n);
    count.classList.toggle("zero", n === 0);
    count.setAttribute("aria-label", `${item.name}: ${n} serving${n === 1 ? "" : "s"}`);
    mealTotal.textContent = builderTotalText();
  };
  const step = (delta: number): void => {
    const n = clampServings((builderServings.get(item.id) ?? 0) + delta);
    if (n === 0) builderServings.delete(item.id);
    else builderServings.set(item.id, Math.min(n, MAX_SERVINGS));
    mealError.textContent = "";
    paint();
  };
  const less = document.createElement("button");
  less.type = "button";
  less.textContent = "\u2212";
  less.setAttribute("aria-label", `One less ${item.name}`);
  less.addEventListener("click", () => step(-1));
  const more = document.createElement("button");
  more.type = "button";
  more.textContent = "+";
  more.setAttribute("aria-label", `One more ${item.name}`);
  more.addEventListener("click", () => step(1));

  const stepper = document.createElement("div");
  stepper.className = "stepper";
  stepper.append(less, count, more);
  li.append(text, stepper);
  paint();
  return li;
}

function renderMealBuilder(): void {
  // Forget servings for foods that no longer exist.
  for (const id of [...builderServings.keys()]) {
    if (!state.saved.some((s) => s.id === id)) builderServings.delete(id);
  }
  mealBuilder.replaceChildren(...state.saved.map(builderRow));
  mealBuilderEmpty.hidden = state.saved.length > 0;
  mealTotal.textContent = builderTotalText();
}

/** Hides rows that do not match the search; says so when a list has nothing to show. */
function applySearch(): void {
  const query = foodSearch.value;
  const filter = (list: HTMLUListElement): number => {
    let shown = 0;
    for (const li of list.querySelectorAll<HTMLLIElement>(":scope > li")) {
      const hit = matchesSearch(li.dataset["search"] ?? "", query);
      li.hidden = !hit;
      if (hit) shown += 1;
    }
    return shown;
  };
  const searching = query.trim() !== "";
  const meals = filter(mealList);
  const foods = filter(savedList);
  // The builder's count was thrown away here, so a query that matched no food left the
  // builder as an empty list with no message: its note is hidden whenever a food exists.
  const builderRows = filter(mealBuilder);
  mealBuilderEmpty.hidden = builderRows > 0;
  mealBuilderEmpty.textContent = builderEmptyText(state.saved.length, query);
  mealsEmpty.hidden = meals > 0;
  mealsEmpty.textContent = searching && state.meals.length > 0 ? "No meals match." : "No meals yet.";
  savedEmpty.hidden = foods > 0;
  savedEmpty.textContent = searching && state.saved.length > 0 ? "No foods match." : "Nothing saved yet.";
}

foodSearch.addEventListener("input", applySearch);

mealForm.addEventListener("submit", (ev) => {
  ev.preventDefault();
  const meal = buildMeal(crypto.randomUUID(), field(mealForm, "meal-name"), state.saved, Object.fromEntries(builderServings));
  if (typeof meal === "string") {
    foodsStatus.textContent = "";
    mealError.textContent = meal;
    return;
  }
  mealError.textContent = "";
  state = { ...state, meals: [...state.meals, meal] };
  saveState(state);
  builderServings.clear();
  mealForm.reset();
  renderMeals();
  renderMealBuilder();
  applySearch();
  foodsStatus.textContent = savedMealText(meal);
});

/* ---------------------------------------------------------------------------
 * Goals. Four linked numbers, no Save button.
 *
 * Sliders fire "input" (live during drag) and call commitGoals immediately.
 * Text fields fire "change" (on blur/Enter) and commit on a valid value.
 * ------------------------------------------------------------------------ */

goalsForm.addEventListener("submit", (ev) => {
  ev.preventDefault();
});

const kcalGoalInput = el<HTMLInputElement>("goal-kcal");
const kcalGoalSlider = el<HTMLInputElement>("goal-kcal-slider");

kcalGoalInput.addEventListener("input", () => {
  const blank = kcalGoalInput.value.trim() === "";
  goalsError.textContent = blank || parseCalories(kcalGoalInput.value) !== null ? "" : CALORIE_GOAL_ERROR;
});

kcalGoalInput.addEventListener("change", () => {
  const raw = kcalGoalInput.value;
  if (raw.trim() === "") {
    goalsError.textContent = "";
    kcalGoalInput.value = String(goalCalories(state.goals));
    return;
  }
  const target = parseCalories(raw);
  if (target === null) {
    goalsError.textContent = CALORIE_GOAL_ERROR;
    goalsStatus.textContent = "";
    kcalGoalInput.value = String(goalCalories(state.goals));
    return;
  }
  goalsError.textContent = "";
  endDrag();
  commitGoals(setCalorieGoal(state.goals, target));
  kcalGoalInput.value = String(goalCalories(state.goals));
});

/**
 * Goals as they were when the current slider drag began. Every input event of one drag is
 * computed from this snapshot, not from the previous step's rounded result, so a drag ends
 * exactly where typing the same value would. Without it, rounding compounds step by step:
 * calories drift while a macro moves, and the macro ratio is lost when calories go down and up.
 * Cleared on `change`, which fires when the drag ends (and after each keyboard step).
 */
let dragBase: Goals | null = null;

function fromDragBase(): Goals {
  dragBase ??= { ...state.goals };
  return dragBase;
}

function endDrag(): void {
  dragBase = null;
}

kcalGoalSlider.addEventListener("input", () => {
  goalsError.textContent = "";
  commitGoals(setCalorieGoal(fromDragBase(), Number(kcalGoalSlider.value)));
});
kcalGoalSlider.addEventListener("change", endDrag);
// A new touch always starts from the current goals, even if the last drag ended without a
// `change` (for example a tap that did not move the thumb).
kcalGoalSlider.addEventListener("pointerdown", endDrag);

for (const key of MACRO_KEYS) {
  const input = el<HTMLInputElement>(`goal-${key}`);

  input.addEventListener("input", () => {
    const blank = input.value.trim() === "";
    goalsError.textContent = blank || parseGrams(input.value) !== null ? "" : goalFieldError(key);
  });

  input.addEventListener("change", () => {
    const raw = input.value;
    const grams = raw.trim() === "" ? 0 : parseGrams(raw);
    if (grams === null) {
      goalsError.textContent = goalFieldError(key);
      goalsStatus.textContent = "";
      // Put the stored goal back so the four linked numbers never disagree.
      input.value = formatGrams(state.goals[key]);
      return;
    }
    goalsError.textContent = "";
    endDrag();
    commitGoals(setMacroGoalAnchored(state.goals, key, grams));
    input.value = formatGrams(state.goals[key]);
  });

}

/* ---------------------------------------------------------------------------
 * Split bar. Calories are fixed at their value when a drag starts; every move is computed
 * from that, so the bar never drifts and calories do not wobble while you drag.
 * ------------------------------------------------------------------------ */

const splitBar = el<HTMLDivElement>("split");
const splitHandleEls = { a: el<HTMLDivElement>("split-a"), b: el<HTMLDivElement>("split-b") };

/** Set while a finger or the keyboard is moving a divider. */
let splitDrag: { which: "a" | "b"; kcal: number; handles: SplitHandles } | null = null;

function renderSplit(h: SplitHandles): void {
  const pct = splitPercents(h);
  for (const key of MACRO_KEYS) {
    el<HTMLDivElement>(`seg-${key}`).style.flexBasis = `${pct[key]}%`;
    el<HTMLDivElement>(`seg-${key}`).style.flexGrow = "0";
    el<HTMLSpanElement>(`goal-${key}-pct`).textContent = `g · ${pct[key]}%`;
  }
  const text = `Protein ${pct.protein}%, carbs ${pct.carbs}%, fat ${pct.fat}%`;
  for (const which of ["a", "b"] as const) {
    const handle = splitHandleEls[which];
    handle.style.left = `${h[which]}%`;
    handle.setAttribute("aria-valuenow", String(h[which]));
    handle.setAttribute("aria-valuetext", text);
  }
  const off = goalCalories(state.goals) === 0 && splitDrag === null;
  splitBar.classList.toggle("is-off", off);
  for (const which of ["a", "b"] as const) splitHandleEls[which].setAttribute("aria-disabled", String(off));
}

function moveSplit(which: "a" | "b", pct: number): void {
  if (splitDrag === null) {
    const kcal = goalCalories(state.goals);
    if (kcal === 0) {
      goalsError.textContent = "Set a calorie goal first, then drag the split.";
      return;
    }
    splitDrag = { which, kcal, handles: splitHandles(state.goals) };
  }
  goalsError.textContent = "";
  splitDrag.handles = moveSplitHandle(splitDrag.handles, which, pct);
  commitGoals(goalsFromSplit(splitDrag.kcal, splitDrag.handles));
}

function endSplit(): void {
  splitDrag = null;
  renderGoals();
}

const pctAt = (clientX: number): number => {
  const box = splitBar.getBoundingClientRect();
  return box.width > 0 ? ((clientX - box.left) / box.width) * 100 : 0;
};

splitBar.addEventListener("pointerdown", (ev) => {
  ev.preventDefault();
  const pct = pctAt(ev.clientX);
  const which = nearestSplitHandle(splitHandles(state.goals), pct);
  splitBar.setPointerCapture(ev.pointerId);
  splitHandleEls[which].focus({ preventScroll: true });
  moveSplit(which, pct);
});

splitBar.addEventListener("pointermove", (ev) => {
  if (splitDrag === null || !splitBar.hasPointerCapture(ev.pointerId)) return;
  moveSplit(splitDrag.which, pctAt(ev.clientX));
});

for (const type of ["pointerup", "pointercancel", "lostpointercapture"] as const) {
  splitBar.addEventListener(type, () => {
    if (splitDrag !== null) endSplit();
  });
}

for (const which of ["a", "b"] as const) {
  splitHandleEls[which].addEventListener("keydown", (ev) => {
    const now = splitHandles(state.goals)[which];
    const step: Record<string, number> = {
      ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -5, PageUp: 5,
    };
    let target: number | null = null;
    if (ev.key in step) target = now + (step[ev.key] ?? 0);
    else if (ev.key === "Home") target = 0;
    else if (ev.key === "End") target = 100;
    if (target === null) return;
    ev.preventDefault();
    moveSplit(which, target);
    endSplit();
  });
}

/** Rolls the numbers over at local midnight while the page stays open. */
function checkDayRollover(): void {
  const now = localDay();
  if (now === today) return;
  // Someone watching today keeps watching today; someone looking back stays put.
  if (viewDay === today) viewDay = now;
  today = now;
  renderTotals();
  renderLog();
  renderDayNav();
}

window.setInterval(checkDayRollover, 30_000);
document.addEventListener("visibilitychange", checkDayRollover);

// Focus moves to the page heading on a route change, but not on first paint: focusing
// during load is disorienting and can scroll the page before it is read.
window.addEventListener("hashchange", () => showRoute(routeFrom(location.hash), true));
showRoute(routeFrom(location.hash), false);
render();

/* ---------------------------------------------------------------------------
 * Connection notice. One strip above all four pages, hidden while online. Everything
 * it says comes from macros.ts; this only decides which of the four states is showing.
 * ------------------------------------------------------------------------ */

const offlineNotice = el("offline-notice");
const offlineText = el("offline-text");
const offlineRetry = el<HTMLButtonElement>("offline-retry");

/** How long a probe may take before it counts as a failure. */
const PROBE_TIMEOUT_MS = 5000;

/** True while a probe is in flight, so a second press cannot start another. */
let probing = false;

function paintConnection(phase: ConnectionState): void {
  offlineText.textContent = connectionNoticeText(phase);
  offlineRetry.textContent = reconnectButtonText(phase === "checking");
}

/** How long "Back online." stays up before the strip goes away. */
const RESTORED_HOLD_MS = 2500;

/** Pending hide after "Back online.", and a pending first paint after unhiding. */
let hideTimer = 0;
let paintFrame = 0;

/**
 * Shows the strip with one phase's words. When the strip was hidden it is unhidden
 * first and the words are written a frame later: a status region that was display:none
 * when its text changed is not announced, so the region has to exist before the text.
 */
function showConnection(phase: ConnectionState): void {
  window.clearTimeout(hideTimer);
  offlineRetry.hidden = false;
  if (offlineNotice.hidden) {
    offlineNotice.hidden = false;
    window.cancelAnimationFrame(paintFrame);
    paintFrame = window.requestAnimationFrame(() => paintConnection(phase));
  } else {
    paintConnection(phase);
  }
}

function hideConnection(): void {
  window.clearTimeout(hideTimer);
  window.cancelAnimationFrame(paintFrame);
  offlineNotice.hidden = true;
  offlineRetry.hidden = false;
}

/**
 * Says "Back online." in the still-visible strip, then hides it. Hiding in the same task
 * as the write would mean the words are never painted or announced. The button goes
 * first because there is nothing left to retry.
 */
function showRestored(): void {
  window.cancelAnimationFrame(paintFrame);
  paintConnection("restored");
  offlineRetry.hidden = true;
  window.clearTimeout(hideTimer);
  hideTimer = window.setTimeout(hideConnection, RESTORED_HOLD_MS);
}

/**
 * Asks the origin whether it is reachable.
 *
 * HEAD is the load-bearing choice. The worker's fetch handler returns before touching
 * any cache for a method other than GET, so this request is handed straight to the
 * browser's networking: it can neither be answered by the precached manifest (which
 * would claim "online" while the phone has no signal) nor be stored there, so pressing
 * the button never grows the cache. The query string makes the URL unmatchable as well.
 *
 * Resolving is the whole signal. A 404 or a 405 still proves the origin answered; only a
 * network failure or the timeout means no connection.
 */
async function originAnswers(): Promise<boolean> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
  try {
    await fetch(`${import.meta.env.BASE_URL}manifest.webmanifest?probe=${Date.now()}`, {
      method: "HEAD",
      cache: "no-store",
      signal: controller.signal,
    });
    return true;
  } catch {
    return false;
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Asks the installed worker to look for a newer build. Best effort only: there is no
 * registration under `npm run dev`, on an insecure origin, or in a browser without
 * support, and none of those may turn a successful reconnect into an error.
 */
async function askWorkerForUpdate(): Promise<void> {
  if (!("serviceWorker" in navigator)) return;
  try {
    const registration = await navigator.serviceWorker.getRegistration();
    await registration?.update();
  } catch {
    // A refresh check is a bonus, never a failure path.
  }
}

/**
 * Shows or hides the strip from the browser's own flag. A `false` is reliable and shows
 * the strip. A `true` only means "an interface is up", not "the origin answers", but it
 * is still enough to take the strip down: the app needs no network to work, and the
 * button's probe is there for the case where the flag lags behind reality.
 */
function syncConnection(): void {
  if (probing) return;
  if (!navigator.onLine) {
    showConnection("offline");
  } else if (!offlineNotice.hidden && !offlineRetry.hidden) {
    // The strip was up and the browser says an interface is back: confirm it in words
    // rather than letting the notice silently vanish. A strip that was never shown
    // stays hidden.
    showRestored();
  }
}

offlineRetry.addEventListener("click", () => {
  if (probing) return;
  probing = true;
  paintConnection("checking");
  void originAnswers().then((up) => {
    probing = false;
    if (up) {
      // The button that had focus is about to be hidden; without this, focus falls to <body>.
      el(HEADING_OF[routeFrom(location.hash)]).focus();
      showRestored();
      void askWorkerForUpdate();
    } else {
      paintConnection("failed");
    }
  });
});

window.addEventListener("online", syncConnection);
window.addEventListener("offline", syncConnection);
// A second, independent visibility listener: the day-rollover one above stays as it is,
// and both fire. A tab resumed after the network changed gets the right state with no
// reload and with no polling in between.
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") syncConnection();
});
syncConnection();

/*
 * Offline support. The worker is emitted only by a production build, so this is skipped
 * under `npm run dev` (where it would just log a 404 on every reload). BASE_URL always
 * ends in "/", which is what makes the URL right when the app is served from a sub-path.
 */
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {
      // Registration rejects on an insecure origin, among other things. Offline caching
      // is a bonus; failing to get it must not break the page.
    });
  });
}
