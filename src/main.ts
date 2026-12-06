/** Thin DOM layer: read state, wire events, write text. All rules live in macros.ts. */
import {
  AMOUNT_KEYS,
  MACRO_KEYS,
  STANDARD_DRINK_GRAMS,
  addItem,
  adjust,
  calories,
  dayFor,
  formatGrams,
  goalText,
  localDay,
  macroProgress,
  parseGrams,
  remainderText,
  setDay,
  stepCommand,
  type AmountKey,
  type DayTotals,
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

function field(form: HTMLFormElement, name: string): string {
  const value = new FormData(form).get(name);
  return typeof value === "string" ? value : "";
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

/** Repaints today's numbers and the goal lines. Leaves the saved list alone. */
function renderTotals(): void {
  const day = dayFor(state, today);
  kcalEl.textContent = String(calories(day));

  for (const key of AMOUNT_KEYS) el(`${key}-value`).textContent = formatGrams(day[key]);

  const progress = macroProgress(day, state.goals);
  for (const key of MACRO_KEYS) {
    const p = progress[key];
    el(`${key}-goal`).textContent = goalText(p);
    const note = el(`${key}-note`);
    note.textContent = remainderText(p);
    note.classList.toggle("over", p.over > 0);
    const bar = el<HTMLProgressElement>(`${key}-bar`);
    bar.value = p.percent;
    bar.hidden = !p.hasGoal;
    bar.classList.toggle("over", p.over > 0);
  }
}

/** Rebuilds the saved list. Only called when the list itself changed. */
function renderSaved(): void {
  savedList.replaceChildren(...state.saved.map(savedRow));
  savedEmpty.hidden = state.saved.length > 0;
}

function render(): void {
  renderTotals();
  renderSaved();
}

function applyStep(key: AmountKey, sign: 1 | -1): void {
  const input = el<HTMLInputElement>(`${key}-amount`);
  const command = stepCommand(input.value);
  if (command.kind === "empty") {
    adjustError.textContent = "Enter grams first.";
    return;
  }
  if (command.kind === "invalid") {
    adjustError.textContent = `Enter grams between 0 and 2000 for ${key}.`;
    return;
  }
  adjustError.textContent = "";
  input.value = "";
  commit((day) => adjust(day, key, sign * command.grams));
}

for (const key of AMOUNT_KEYS) {
  el(`${key}-add`).addEventListener("click", () => applyStep(key, 1));
  el(`${key}-sub`).addEventListener("click", () => applyStep(key, -1));
}

el("drink-add").addEventListener("click", () => {
  adjustError.textContent = "";
  commit((day) => adjust(day, "alcohol", STANDARD_DRINK_GRAMS));
});

savedForm.addEventListener("submit", (ev) => {
  ev.preventDefault();
  const name = field(savedForm, "name").trim();
  if (name === "") {
    savedError.textContent = "Give the food a name.";
    return;
  }
  const amounts = {} as Record<AmountKey, number>;
  for (const key of AMOUNT_KEYS) {
    const raw = field(savedForm, key);
    const grams = raw.trim() === "" ? 0 : parseGrams(raw);
    if (grams === null) {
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
});

goalsForm.addEventListener("submit", (ev) => {
  ev.preventDefault();
  const goals = {} as Record<(typeof MACRO_KEYS)[number], number>;
  for (const key of MACRO_KEYS) {
    const raw = field(goalsForm, key);
    const grams = raw.trim() === "" ? 0 : parseGrams(raw);
    if (grams === null) {
      goalsError.textContent = `${key} goal must be grams between 0 and 2000.`;
      return;
    }
    goals[key] = grams;
  }
  goalsError.textContent = "";
  state = { ...state, goals };
  saveState(state);
  renderTotals();
});

/** Rolls the numbers over at local midnight while the page stays open. */
function checkDayRollover(): void {
  const now = localDay();
  if (now === today) return;
  today = now;
  renderTotals();
}

function fillGoalsForm(): void {
  for (const key of MACRO_KEYS) {
    const input = goalsForm.elements.namedItem(key);
    if (input instanceof HTMLInputElement) input.value = state.goals[key] > 0 ? formatGrams(state.goals[key]) : "";
  }
}

window.setInterval(checkDayRollover, 30_000);
document.addEventListener("visibilitychange", checkDayRollover);

fillGoalsForm();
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

