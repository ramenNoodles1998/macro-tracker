/** Thin DOM layer: read state, wire events, write text. All rules live in macros.ts. */
import {
  AMOUNT_KEYS,
  MACRO_KEYS,
  STANDARD_DRINK_GRAMS,
  addItem,
  addedFoodText,
  adjust,
  adjustedText,
  barLabel,
  calorieProgress,
  calories,
  dayFor,
  deletedFoodText,
  formatGrams,
  goalCalories,
  goalText,
  goalsSavedText,
  localDay,
  macroProgress,
  parseCalories,
  parseGrams,
  remainderText,
  savedFoodText,
  setCalorieGoal,
  setDay,
  setMacroGoal,
  stepCalorieGoal,
  stepCommand,
  stepMacroGoal,
  type AmountKey,
  type DayTotals,
  type Goals,
  type MacroKey,
  type Progress,
  type SavedItem,
} from "./macros";
import { loadState, saveState } from "./storage";

let state = loadState();
let today = localDay();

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
  for (const node of [addStatus, foodsStatus, goalsStatus]) node.textContent = "";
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
 * Empty, unknown and mixed-case hashes all resolve to Today. The URL is deliberately
 * left alone for an unknown hash: rewriting it would add a navigation entry the user
 * never asked for, and the manifest's start_url has no hash at all.
 */
function routeFrom(hash: string): Route {
  const name = hash.replace(/^#\/?/, "").toLowerCase();
  return (ROUTES as readonly string[]).includes(name) ? (name as Route) : "today";
}

/**
 * The `hidden` attribute does all the work: it drops the inactive page out of the
 * accessibility tree and out of tab order in one go. Hide first, then focus, so focus
 * never sits inside a section that has just been hidden.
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
  // Repaint the goal fields from state: a rejected entry is the only thing that can put
  // text in a field that state does not hold, and leaving and returning must clear it.
  renderGoals();
  if (moveFocus) el(HEADING_OF[route]).focus();
}

/**
 * Applies a change to the current local day. The day key is read here rather than
 * cached, so a press in the first seconds after local midnight lands on the new day.
 * Only the numbers are repainted: the saved list keeps its nodes, so a button that
 * was just activated keeps keyboard focus.
 */
function commit(change: (day: DayTotals) => DayTotals): void {
  today = localDay();
  state = setDay(state, today, change(dayFor(state, today)));
  saveState(state);
  renderTotals();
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

  const add = document.createElement("button");
  add.type = "button";
  add.className = "add";
  add.textContent = "Add";
  add.setAttribute("aria-label", `Add ${item.name} to today`);
  add.addEventListener("click", () => {
    adjustError.textContent = "";
    commit((day) => addItem(day, item));
    foodsStatus.textContent = addedFoodText(item, dayFor(state, today));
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

  li.append(name, macros, add, remove);
  return li;
}

/**
 * The deleted row's button no longer exists, so keyboard focus would fall to <body>.
 * Move it to the Delete button that took that row's place (the last row when the
 * deleted one was last), or to the section heading once nothing is left.
 */
function focusAfterDelete(row: number): void {
  const buttons = savedList.querySelectorAll<HTMLButtonElement>("button.remove");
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
 * Paints one bar of the goal graph. Over-goal is signalled three ways at once — a
 * different fill colour, a hatch pattern from CSS, and note text ending in "over" —
 * so it never depends on colour alone. The fill is capped at 100 % by progressFor;
 * the overage is carried by the text, not by a bar that escapes its track.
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

/** Repaints today's numbers and the four bars. Leaves the saved list alone. */
function renderTotals(): void {
  const day = dayFor(state, today);
  kcalEl.textContent = String(calories(day));

  for (const key of AMOUNT_KEYS) el(`${key}-value`).textContent = formatGrams(day[key]);

  // The Add page shows the current total next to each field, so a tap is never blind.
  document.querySelectorAll<HTMLElement>(".adjust-now").forEach((node) => {
    const key = node.dataset["key"];
    if (key !== undefined && (AMOUNT_KEYS as readonly string[]).includes(key)) {
      node.textContent = `${formatGrams(day[key as AmountKey])} g today`;
    }
  });

  renderBar("kcal", calorieProgress(day, state.goals), "kcal");
  const progress = macroProgress(day, state.goals);
  for (const key of MACRO_KEYS) renderBar(key, progress[key], "g");
}

/** Rebuilds the saved list. Only called when the list itself changed. */
function renderSaved(): void {
  savedList.replaceChildren(...state.saved.map(savedRow));
  savedEmpty.hidden = state.saved.length > 0;
}

/**
 * Fills all four goal fields from state. A zero renders as "0", not as a blank: with
 * four linked numbers an empty box reads as "unknown" rather than "off". The field the
 * user is typing into is skipped, so a repaint cannot clobber a half-typed number.
 */
function renderGoals(): void {
  writeGoalField("goal-kcal", String(goalCalories(state.goals)));
  for (const key of MACRO_KEYS) writeGoalField(`goal-${key}`, formatGrams(state.goals[key]));
}

function writeGoalField(id: string, value: string): void {
  const input = el<HTMLInputElement>(id);
  if (input === document.activeElement) return;
  input.value = value;
}

function render(): void {
  renderTotals();
  renderSaved();
  renderGoals();
}

function applyStep(key: AmountKey, sign: 1 | -1): void {
  const input = el<HTMLInputElement>(`${key}-amount`);
  const command = stepCommand(input.value);
  if (command.kind === "empty") {
    addStatus.textContent = "";
    adjustError.textContent = "Enter grams first.";
    return;
  }
  if (command.kind === "invalid") {
    addStatus.textContent = "";
    adjustError.textContent = `Enter grams between 0 and 2000 for ${key}.`;
    return;
  }
  adjustError.textContent = "";
  input.value = "";
  commit((day) => adjust(day, key, sign * command.grams));
  addStatus.textContent = adjustedText(key, dayFor(state, today));
}

for (const key of AMOUNT_KEYS) {
  el(`${key}-add`).addEventListener("click", () => applyStep(key, 1));
  el(`${key}-sub`).addEventListener("click", () => applyStep(key, -1));
}

el("drink-add").addEventListener("click", () => {
  adjustError.textContent = "";
  commit((day) => adjust(day, "alcohol", STANDARD_DRINK_GRAMS));
  addStatus.textContent = adjustedText("alcohol", dayFor(state, today));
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
      savedError.textContent = `${key} must be grams between 0 and 2000.`;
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
 * Goals. Four linked numbers, no Save button.
 *
 * "input" only validates: recomputing the macro ratio on every keystroke of a
 * half-typed number ("2" on the way to "2000") would destroy the ratio before the
 * user finished. "change" (blur or Enter) is what commits. The +/- buttons commit
 * straight away, because a tap is already a complete value.
 * ------------------------------------------------------------------------ */

const CALORIE_GOAL_ERROR = "Calorie goal must be a whole number between 0 and 8000.";
const macroGoalError = (key: MacroKey): string => `${key} goal must be grams between 0 and 2000.`;

goalsForm.addEventListener("submit", (ev) => {
  ev.preventDefault();
});

const kcalGoalInput = el<HTMLInputElement>("goal-kcal");

kcalGoalInput.addEventListener("input", () => {
  // A blank field is someone clearing it to retype, not an error. The three macro fields
  // already suppress it; firing a role="alert" here interrupted that gesture every time.
  const blank = kcalGoalInput.value.trim() === "";
  goalsError.textContent = blank || parseCalories(kcalGoalInput.value) !== null ? "" : CALORIE_GOAL_ERROR;
});

kcalGoalInput.addEventListener("change", () => {
  const raw = kcalGoalInput.value;
  if (raw.trim() === "") {
    // Leaving the field empty is neither an error nor a commit: put the stored goal back
    // rather than leaving a box whose contents disagree with every other number shown.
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
  commitGoals(setCalorieGoal(state.goals, target));
  // renderGoals skips the focused field, and Enter commits without blurring, so echo
  // the value that was actually stored back into the field the user just left.
  kcalGoalInput.value = String(goalCalories(state.goals));
});

el("goal-kcal-add").addEventListener("click", () => {
  goalsError.textContent = "";
  commitGoals(stepCalorieGoal(state.goals, 1));
});

el("goal-kcal-sub").addEventListener("click", () => {
  goalsError.textContent = "";
  commitGoals(stepCalorieGoal(state.goals, -1));
});

for (const key of MACRO_KEYS) {
  const input = el<HTMLInputElement>(`goal-${key}`);

  input.addEventListener("input", () => {
    const blank = input.value.trim() === "";
    goalsError.textContent = blank || parseGrams(input.value) !== null ? "" : macroGoalError(key);
  });

  input.addEventListener("change", () => {
    const raw = input.value;
    const grams = raw.trim() === "" ? 0 : parseGrams(raw);
    if (grams === null) {
      goalsError.textContent = macroGoalError(key);
      goalsStatus.textContent = "";
      // Put the stored goal back. Leaving "abc" on screen while state holds 150 makes the
      // four linked numbers disagree, and nothing else repaints this field.
      input.value = formatGrams(state.goals[key]);
      return;
    }
    goalsError.textContent = "";
    commitGoals(setMacroGoal(state.goals, key, grams));
    input.value = formatGrams(state.goals[key]);
  });

  el(`goal-${key}-add`).addEventListener("click", () => {
    goalsError.textContent = "";
    commitGoals(stepMacroGoal(state.goals, key, 1));
  });

  el(`goal-${key}-sub`).addEventListener("click", () => {
    goalsError.textContent = "";
    commitGoals(stepMacroGoal(state.goals, key, -1));
  });
}

/** Rolls the numbers over at local midnight while the page stays open. */
function checkDayRollover(): void {
  const now = localDay();
  if (now === today) return;
  today = now;
  renderTotals();
}

window.setInterval(checkDayRollover, 30_000);
document.addEventListener("visibilitychange", checkDayRollover);

// Focus moves to the page heading on a route change, but not on first paint: focusing
// during load is disorienting and can scroll the page before it is read.
window.addEventListener("hashchange", () => showRoute(routeFrom(location.hash), true));
showRoute(routeFrom(location.hash), false);
render();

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
