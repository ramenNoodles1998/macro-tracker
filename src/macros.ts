/**
 * Pure logic for the macro counter. No DOM, no storage access.
 *
 * Product principle: extremely simple, split into a few short pages — Today, Add,
 * Foods, Goals — so each one fits a phone screen. Four running numbers (protein,
 * carbs, fat, alcohol), goals for the three macros, a list of saved foods.
 * Calories are always derived from grams, never entered directly.
 */

/** Atwater factors, kcal per gram. Alcohol counts toward kcal but is not a macro goal. */
export const KCAL_PER_GRAM = { protein: 4, carbs: 4, fat: 9, alcohol: 7 } as const;

/** One standard drink, in grams of pure alcohol (US definition). */
export const STANDARD_DRINK_GRAMS = 14;

/** Largest value accepted from a single input field. */
export const MAX_INPUT_GRAMS = 2000;

/** Hard ceiling on any stored gram number, so corrupt data cannot blow up the UI. */
export const MAX_STORED_GRAMS = 100_000;

export const STATE_VERSION = 3;

/**
 * Ceiling on the calorie goal. 8000 / 4 === MAX_INPUT_GRAMS, so even a 100 %-protein
 * or 100 %-carb split lands at exactly the per-field gram ceiling: the two clamps can
 * never fight each other.
 */
export const MAX_GOAL_CALORIES = 8000;

/** One tap on a macro-goal +/- button. */
export const GOAL_GRAM_STEP = 5;

/** One tap on the calorie-goal +/- button. */
export const GOAL_CALORIE_STEP = 50;

/** The three tracked macros. Alcohol is deliberately not one of them. */
export type MacroKey = "protein" | "carbs" | "fat";

/** Everything that contributes kcal. */
export type AmountKey = MacroKey | "alcohol";

export const MACRO_KEYS: readonly MacroKey[] = ["protein", "carbs", "fat"];
export const AMOUNT_KEYS: readonly AmountKey[] = ["protein", "carbs", "fat", "alcohol"];

/** Relative weights, one per macro. They need not sum to 1; splitCalories normalises. */
export type MacroShares = Record<MacroKey, number>;

/**
 * Share of the calorie goal each macro takes when no macro goal is set yet:
 * 30 % protein, 40 % carbs, 30 % fat.
 */
export const DEFAULT_GOAL_SHARES: Readonly<MacroShares> = Object.freeze({
  protein: 0.3,
  carbs: 0.4,
  fat: 0.3,
});

/** Running totals for a single local day, in grams. */
export interface DayTotals {
  protein: number;
  carbs: number;
  fat: number;
  alcohol: number;
}

/** A log entry recording one addition to today's totals. */
export interface LogEntry {
  id: string;
  /** Local ISO timestamp: "2026-12-06T18:30:00" — no Z, no timezone offset. */
  time: string;
  /** Display label: food name, "Manual", "Earlier", etc. */
  label: string;
  protein: number;
  carbs: number;
  fat: number;
  alcohol: number;
}

/** All log entries for one local day. */
export interface DayData {
  /** Entries in insertion order (oldest first). */
  log: LogEntry[];
}

/** A saved food or meal that can be added to today with one tap. */
export interface SavedItem {
  id: string;
  name: string;
  protein: number;
  carbs: number;
  fat: number;
  alcohol: number;
}

/** Daily goals in grams. A goal of 0 means "no goal set". */
export interface Goals {
  protein: number;
  carbs: number;
  fat: number;
}

/** One food inside a meal: a copy of the food at the time the meal was made, times servings. */
export interface MealPart {
  name: string;
  protein: number;
  carbs: number;
  fat: number;
  alcohol: number;
  servings: number;
}

/**
 * A named group of foods added to today in one tap. Parts are copies, not references, so
 * deleting a saved food never breaks a meal.
 */
export interface Meal {
  id: string;
  name: string;
  parts: MealPart[];
}

export interface AppState {
  version: typeof STATE_VERSION;
  /** Keyed by local date, `yyyy-mm-dd`. Past days are kept; there is no history UI. */
  days: Record<string, DayData>;
  saved: SavedItem[];
  /** Added in place to v3 (no key change), defaulting to [] when absent. */
  meals: Meal[];
  goals: Goals;
}

/** The v1 on-disk shape: a flat array of per-food entries. */
export interface V1Entry {
  id: string;
  name: string;
  protein: number;
  carbs: number;
  fat: number;
  /** local date, yyyy-mm-dd */
  date: string;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Grams are kept to one decimal place so repeated adds do not drift. */
export function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/** The current local day as `yyyy-mm-dd`. */
export function localDay(now: Date = new Date()): string {
  return now.toLocaleDateString("en-CA");
}

export function isDayKey(value: unknown): value is string {
  return typeof value === "string" && DATE_RE.test(value);
}

export function emptyDay(): DayTotals {
  return { protein: 0, carbs: 0, fat: 0, alcohol: 0 };
}

export function emptyDayData(): DayData {
  return { log: [] };
}

export function emptyGoals(): Goals {
  return { protein: 0, carbs: 0, fat: 0 };
}

export function emptyState(): AppState {
  return { version: STATE_VERSION, days: {}, saved: [], meals: [], goals: emptyGoals() };
}

/** Coerces anything into a safe, non-negative gram number. */
export function sanitizeGrams(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return round1(Math.min(n, MAX_STORED_GRAMS));
}

/** Total kcal for a day, rounded to a whole kcal. */
export function calories(day: DayTotals): number {
  const exact =
    day.protein * KCAL_PER_GRAM.protein +
    day.carbs * KCAL_PER_GRAM.carbs +
    day.fat * KCAL_PER_GRAM.fat +
    day.alcohol * KCAL_PER_GRAM.alcohol;
  return Math.round(exact);
}

/**
 * Adds `delta` grams to one number. Negative deltas subtract.
 * The result never goes below 0.
 */
export function adjust(day: DayTotals, key: AmountKey, delta: number): DayTotals {
  const next = { ...day };
  const base = Number.isFinite(day[key]) ? day[key] : 0;
  const moved = Number.isFinite(delta) ? base + delta : base;
  next[key] = round1(Math.max(0, Math.min(moved, MAX_STORED_GRAMS)));
  return next;
}

/** Adds a saved item's macros (and alcohol) to a day. */
export function addItem(day: DayTotals, item: Omit<SavedItem, "id" | "name">): DayTotals {
  let next = day;
  for (const key of AMOUNT_KEYS) next = adjust(next, key, item[key]);
  return next;
}

/** Derives running totals by summing all log entries. */
export function sumLog(entries: LogEntry[]): DayTotals {
  return entries.reduce(
    (acc, e) => ({
      protein: round1(acc.protein + e.protein),
      carbs: round1(acc.carbs + e.carbs),
      fat: round1(acc.fat + e.fat),
      alcohol: round1(acc.alcohol + e.alcohol),
    }),
    emptyDay(),
  );
}

/** Looks up a day's data. Unknown date returns emptyDayData(). */
export function dayDataFor(state: AppState, date: string): DayData {
  return state.days[date] ?? emptyDayData();
}

/** Convenience: today's running totals derived from the log. */
export function dayTotalsFor(state: AppState, date: string): DayTotals {
  return sumLog(dayDataFor(state, date).log);
}

/** Immutably stores a day's data. */
export function setDayData(state: AppState, date: string, data: DayData): AppState {
  return { ...state, days: { ...state.days, [date]: data } };
}

/** Appends a log entry to a day. Returns new AppState. */
export function addLogEntry(state: AppState, date: string, entry: LogEntry): AppState {
  const data = dayDataFor(state, date);
  return setDayData(state, date, { ...data, log: [...data.log, entry] });
}

/** Removes a log entry by id from a day. Returns new AppState. */
export function removeLogEntry(state: AppState, date: string, id: string): AppState {
  const data = dayDataFor(state, date);
  return setDayData(state, date, { ...data, log: data.log.filter((e) => e.id !== id) });
}

/**
 * Returns the local ISO timestamp "YYYY-MM-DDTHH:MM:SS" for a Date,
 * without any timezone suffix.
 */
export function localISOTime(now: Date = new Date()): string {
  const pad = (n: number): string => String(n).padStart(2, "0");
  return `${localDay(now)}T${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
}

/**
 * Formats a LogEntry's time (ISO local string) as a short 12-hour label.
 * Input: "2026-12-06T18:30:00"
 * Output: "6:30 PM"
 */
export function formatLogTime(isoLocal: string): string {
  const timePart = isoLocal.split("T")[1] ?? "00:00:00";
  const parts = timePart.split(":");
  const h = Number(parts[0] ?? 0);
  const m = Number(parts[1] ?? 0);
  const period = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${m.toString().padStart(2, "0")} ${period}`;
}

export interface Progress {
  consumed: number;
  goal: number;
  /** True once a goal is set. */
  hasGoal: boolean;
  /** Grams still to eat. 0 once the goal is met or passed. */
  remaining: number;
  /** Grams past the goal. 0 while under. */
  over: number;
  /** 0..100, clamped, for the progress bar. 0 when no goal is set. */
  percent: number;
}

export function progressFor(consumed: number, goal: number): Progress {
  const eaten = sanitizeGrams(consumed);
  const target = sanitizeGrams(goal);
  const hasGoal = target > 0;
  return {
    consumed: eaten,
    goal: target,
    hasGoal,
    remaining: hasGoal ? round1(Math.max(0, target - eaten)) : 0,
    over: hasGoal ? round1(Math.max(0, eaten - target)) : 0,
    percent: hasGoal ? Math.min(100, Math.round((eaten / target) * 100)) : 0,
  };
}

/** Progress for each of the three macro goals. Alcohol is excluded by design. */
export function macroProgress(day: DayTotals, goals: Goals): Record<MacroKey, Progress> {
  return {
    protein: progressFor(day.protein, goals.protein),
    carbs: progressFor(day.carbs, goals.carbs),
    fat: progressFor(day.fat, goals.fat),
  };
}

/**
 * Parses a gram value typed into a field.
 * Returns null for empty, negative, non-numeric, or absurd input.
 */
export function parseGrams(raw: string): number | null {
  if (raw.trim() === "") return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0 || n > MAX_INPUT_GRAMS) return null;
  return round1(n);
}

/** What a +/- press should do with whatever is typed in an amount field. */
export type StepCommand = { kind: "ok"; grams: number } | { kind: "empty" } | { kind: "invalid" };

/**
 * Reads an amount field for a +/- press. An empty field is its own outcome, not a
 * hidden default step: the caller turns it into a no-op plus a hint, so a press can
 * never change a number the user did not type.
 */
export function stepCommand(raw: string): StepCommand {
  if (raw.trim() === "") return { kind: "empty" };
  const grams = parseGrams(raw);
  if (grams === null || grams === 0) return { kind: "invalid" };
  return { kind: "ok", grams };
}

/** Grams as a short string: `12` not `12.0`, `12.3` kept. */
export function formatGrams(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

/** The "consumed / goal" line for a macro or for calories. */
export function goalText(p: Progress, unit = "g"): string {
  if (!p.hasGoal) return `${formatGrams(p.consumed)} ${unit} · no goal set`;
  return `${formatGrams(p.consumed)} / ${formatGrams(p.goal)} ${unit}`;
}

/** The remaining-or-over line for a macro or for calories. */
export function remainderText(p: Progress, unit = "g"): string {
  if (!p.hasGoal) return "";
  if (p.over > 0) return `${formatGrams(p.over)} ${unit} over`;
  if (p.remaining === 0) return "goal met";
  return `${formatGrams(p.remaining)} ${unit} left`;
}

/**
 * The text equivalent of one bar, e.g. "Protein 120 of 160 g, 40 g left". The bar is a
 * `role="img"` element carrying this as its accessible name, so a screen reader hears
 * the numbers rather than a bare percentage.
 */
export function barLabel(name: string, p: Progress, unit = "g"): string {
  if (!p.hasGoal) return `${name} ${formatGrams(p.consumed)} ${unit}, no goal set`;
  const head = `${name} ${formatGrams(p.consumed)} of ${formatGrams(p.goal)} ${unit}`;
  if (p.over > 0) return `${head}, ${formatGrams(p.over)} ${unit} over`;
  if (p.remaining === 0) return `${head}, goal met`;
  return `${head}, ${formatGrams(p.remaining)} ${unit} left`;
}

/* ---------------------------------------------------------------------------
 * Per-page confirmations.
 * ------------------------------------------------------------------------ */

/** Display name for each tracked number, used in the confirmation sentences. */
export const AMOUNT_LABELS: Readonly<Record<AmountKey, string>> = Object.freeze({
  protein: "Protein",
  carbs: "Carbs",
  fat: "Fat",
  alcohol: "Alcohol",
});

/**
 * Grams per macro as a readable list: "40 g protein, 55 g carbs, 12 g fat". Alcohol is
 * appended only when there is some, so an ordinary food never mentions it.
 */
export function amountsText(amounts: DayTotals): string {
  const parts = MACRO_KEYS.map((key) => `${formatGrams(amounts[key])} g ${key}`);
  if (amounts.alcohol > 0) parts.push(`${formatGrams(amounts.alcohol)} g alcohol`);
  return parts.join(", ");
}

/**
 * Foods page: the receipt for a one-tap add.
 */
export function addedFoodText(item: SavedItem, day: DayTotals): string {
  return `Added ${item.name}: ${amountsText(item)}. Today ${calories(day)} kcal.`;
}

/** Foods page: a new food was stored. */
export function savedFoodText(name: string): string {
  return `Saved ${name}.`;
}

/** Foods page: a food was removed from the list. Today's numbers are untouched. */
export function deletedFoodText(name: string): string {
  return `Deleted ${name}. Today's numbers are unchanged.`;
}

/** Foods page: an edited food was stored. Meals and log entries keep their own copies. */
export function editedFoodText(name: string): string {
  return `Updated ${name}.`;
}

/** The five fields of a food form (new or edit), exactly as typed. */
export interface FoodDraft {
  name: string;
  protein: string;
  carbs: string;
  fat: string;
  alcohol: string;
}

/** The new-food and edit-food forms both reject a blank name with this sentence. */
export const FOOD_NAME_ERROR = "Give the food a name.";

/**
 * The one validation rule for a saved food, shared by create and edit. Name: trimmed and
 * capped like every stored name (sanitizeName), empty -> FOOD_NAME_ERROR. Each amount:
 * blank -> 0, otherwise parseGrams, unreadable -> amountFieldError(key). The first failure
 * wins, checked name first and then protein, carbs, fat, alcohol.
 */
export function parseFoodDraft(draft: FoodDraft): Omit<SavedItem, "id"> | string {
  const name = sanitizeName(draft.name);
  if (name === "") return FOOD_NAME_ERROR;
  const amounts = { protein: 0, carbs: 0, fat: 0, alcohol: 0 };
  for (const key of AMOUNT_KEYS) {
    const raw = draft[key];
    const grams = raw.trim() === "" ? 0 : parseGrams(raw);
    if (grams === null) return amountFieldError(key);
    amounts[key] = grams;
  }
  return { name, ...amounts };
}

/**
 * Replaces the saved food with this id, keeping its id and its position. An unknown id is a
 * no-op that returns `saved` itself, checked before validation. An invalid draft returns the
 * error sentence. Never mutates `saved` or any item in it; only the first item with the id
 * is replaced, because stored ids are not deduplicated.
 */
export function updateSavedItem(
  saved: SavedItem[],
  id: string,
  draft: FoodDraft,
): SavedItem[] | string {
  const at = saved.findIndex((s) => s.id === id);
  if (at === -1) return saved;
  const parsed = parseFoodDraft(draft);
  if (typeof parsed === "string") return parsed;
  return saved.map((s, i) => (i === at ? { id, ...parsed } : s));
}

/** Add page: the new running total for the number that was just changed. */
export function adjustedText(key: AmountKey, day: DayTotals): string {
  return `${AMOUNT_LABELS[key]} ${formatGrams(day[key])} g today. ${calories(day)} kcal.`;
}

/** Add page: confirmation for a unified form submission. */
export function addedAmountsText(entry: LogEntry, day: DayTotals): string {
  const parts: string[] = [];
  if (entry.protein > 0) parts.push(`P ${formatGrams(entry.protein)} g`);
  if (entry.carbs > 0) parts.push(`C ${formatGrams(entry.carbs)} g`);
  if (entry.fat > 0) parts.push(`F ${formatGrams(entry.fat)} g`);
  if (entry.alcohol > 0) parts.push(`A ${formatGrams(entry.alcohol)} g`);
  return `Added: ${parts.join(" ")}. Today ${calories(day)} kcal.`;
}

/** Today page: confirmation when a log entry is removed. */
export function removedEntryText(label: string, day: DayTotals): string {
  return `Removed ${label}. Today ${calories(day)} kcal.`;
}

/** Goals page: the four linked numbers as they stand after a write. */
export function goalsSavedText(goals: Goals): string {
  return `Goals saved: ${goalCalories(goals)} kcal, ${amountsText({ ...goals, alcohol: 0 })}.`;
}

/* ---------------------------------------------------------------------------
 * Connection notice. One strip serves all four pages, and these are the only words it
 * ever says. Kept here, with the other copy, so they are unit-testable in node.
 * ------------------------------------------------------------------------ */

/** The four things the connection notice can report. */
export type ConnectionState = "offline" | "checking" | "failed" | "restored";

const CONNECTION_TEXT: Readonly<Record<ConnectionState, string>> = Object.freeze({
  offline: "No connection. Entries still save on this phone.",
  checking: "Checking for a connection…",
  failed: "Still no connection. Entries still save on this phone.",
  restored: "Back online.",
});

/**
 * One line for the connection notice. Both "offline" and "failed" promise that nothing
 * is lost, because that is the only question a notice like this raises. "restored" says
 * nothing about reloading: the app keeps running, there is nothing for the user to do.
 */
export function connectionNoticeText(state: ConnectionState): string {
  return CONNECTION_TEXT[state];
}

/** Label for the Reconnect button. `true` while a check is in flight. */
export function reconnectButtonText(checking: boolean): string {
  return checking ? "Checking…" : "Reconnect";
}

/* ---------------------------------------------------------------------------
 * Rejected-field copy. The field is named the way its label names it ("Protein"), not
 * by its raw state key ("protein").
 * ------------------------------------------------------------------------ */

/** Foods page: what the meal builder says when it has no rows to show. */
export function builderEmptyText(savedCount: number, query: string): string {
  if (savedCount > 0 && query.trim() !== "") return "No foods match.";
  return "Save a few foods first, then group them here.";
}

/** An amount field on the Add page or the new-food form that could not be read. */
export function amountFieldError(key: AmountKey): string {
  return `${AMOUNT_LABELS[key]} must be grams between 0 and ${MAX_INPUT_GRAMS}.`;
}

/** A macro-goal field that could not be read. */
export function goalFieldError(key: MacroKey): string {
  return `${AMOUNT_LABELS[key]} goal must be grams between 0 and ${MAX_INPUT_GRAMS}.`;
}

/** The calorie-goal field that could not be read. */
export const CALORIE_GOAL_ERROR = `Calorie goal must be a whole number between 0 and ${MAX_GOAL_CALORIES}.`;

/* ---------------------------------------------------------------------------
 * Linked goals.
 * ------------------------------------------------------------------------ */

/** kcal implied by the three macro goals. Never stored, always derived. */
export function goalCalories(goals: Goals): number {
  const exact =
    sanitizeGrams(goals.protein) * KCAL_PER_GRAM.protein +
    sanitizeGrams(goals.carbs) * KCAL_PER_GRAM.carbs +
    sanitizeGrams(goals.fat) * KCAL_PER_GRAM.fat;
  return Math.round(exact);
}

/**
 * Goal grams are whole numbers, floored at 0 and capped at MAX_INPUT_GRAMS.
 */
export function normalizeGoals(goals: Goals): Goals {
  const whole = (value: number): number => {
    const n = Number.isFinite(value) ? value : 0;
    return Math.round(Math.max(0, Math.min(n, MAX_INPUT_GRAMS)));
  };
  return { protein: whole(goals.protein), carbs: whole(goals.carbs), fat: whole(goals.fat) };
}

/**
 * Each macro's share of the current goal calories.
 */
export function goalShares(goals: Goals): MacroShares {
  const kp = sanitizeGrams(goals.protein) * KCAL_PER_GRAM.protein;
  const kc = sanitizeGrams(goals.carbs) * KCAL_PER_GRAM.carbs;
  const kf = sanitizeGrams(goals.fat) * KCAL_PER_GRAM.fat;
  const total = kp + kc + kf;
  if (total <= 0) return { ...DEFAULT_GOAL_SHARES };
  return { protein: kp / total, carbs: kc / total, fat: kf / total };
}

/** A weight that is negative, NaN or absent contributes nothing. This is the 0-floor. */
function safeShare(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

/**
 * Allocates `target` kcal across the three macros in proportion to `shares` and returns
 * whole grams.
 */
export function splitCalories(shares: MacroShares, target: number): Goals {
  const total = Math.round(
    Math.max(0, Math.min(Number.isFinite(target) ? target : 0, MAX_GOAL_CALORIES)),
  );
  if (total === 0) return emptyGoals();

  let weights: MacroShares = {
    protein: safeShare(shares.protein),
    carbs: safeShare(shares.carbs),
    fat: safeShare(shares.fat),
  };
  let sum = weights.protein + weights.carbs + weights.fat;
  if (sum === 0) {
    weights = { ...DEFAULT_GOAL_SHARES };
    sum = 1;
  }

  const grams = (weight: number, kcalPerGram: number): number =>
    Math.max(0, Math.min(MAX_INPUT_GRAMS, Math.round((total * (weight / sum)) / kcalPerGram)));

  return {
    protein: grams(weights.protein, KCAL_PER_GRAM.protein),
    carbs: grams(weights.carbs, KCAL_PER_GRAM.carbs),
    fat: grams(weights.fat, KCAL_PER_GRAM.fat),
  };
}

/** Sets one macro goal in grams. The calorie goal follows from the result. */
export function setMacroGoal(goals: Goals, key: MacroKey, grams: number): Goals {
  return normalizeGoals({ ...goals, [key]: grams });
}

/**
 * Sets one macro goal (whole grams) while keeping goalCalories() as close as possible.
 *
 * The freed or required calories are split between the OTHER two macros in proportion to
 * their current share of goal calories. If both other macros have 0 goal, the split is
 * 50/50 in calories. No macro goes below 0. If the other two are both 0, the edited macro
 * is capped so it does not exceed the current calorie goal.
 *
 * Returns normalised Goals (all three whole-gram, floor 0, cap MAX_INPUT_GRAMS).
 */
export function setMacroGoalAnchored(goals: Goals, key: MacroKey, grams: number): Goals {
  const targetKcal = goalCalories(goals);
  if (targetKcal === 0) {
    // No calorie goal — just set the macro, same as setMacroGoal.
    return setMacroGoal(goals, key, grams);
  }

  const otherKeys = MACRO_KEYS.filter((k) => k !== key) as [MacroKey, MacroKey];
  const clampedGrams = Math.max(0, Math.min(Math.round(Number.isFinite(grams) ? grams : 0), MAX_INPUT_GRAMS));
  const editedKcal = clampedGrams * KCAL_PER_GRAM[key];

  // If the edited macro alone would exceed the calorie goal and the others are both 0,
  // cap the edited macro at what fits in the current calorie budget.
  if (editedKcal >= targetKcal) {
    const otherA = Math.round(sanitizeGrams(goals[otherKeys[0]]));
    const otherB = Math.round(sanitizeGrams(goals[otherKeys[1]]));
    if (otherA === 0 && otherB === 0) {
      const cappedGrams = Math.floor(targetKcal / KCAL_PER_GRAM[key]);
      return normalizeGoals({ ...goals, [key]: cappedGrams, [otherKeys[0]]: 0, [otherKeys[1]]: 0 });
    }
    // The other macros can absorb the excess by going to 0.
    return normalizeGoals({ ...goals, [key]: clampedGrams, [otherKeys[0]]: 0, [otherKeys[1]]: 0 });
  }

  const remainingKcal = targetKcal - editedKcal;

  // Share of the remaining kcal for each other macro, based on their current kcal.
  const shareA = Math.round(sanitizeGrams(goals[otherKeys[0]])) * KCAL_PER_GRAM[otherKeys[0]];
  const shareB = Math.round(sanitizeGrams(goals[otherKeys[1]])) * KCAL_PER_GRAM[otherKeys[1]];
  const totalShare = shareA + shareB;

  let allocA: number;
  let allocB: number;

  if (totalShare === 0) {
    // Both others have 0 goal. Split the remaining kcal 50/50 in calories.
    allocA = Math.max(0, Math.min(MAX_INPUT_GRAMS, Math.round(remainingKcal / 2 / KCAL_PER_GRAM[otherKeys[0]])));
    const usedByA = allocA * KCAL_PER_GRAM[otherKeys[0]];
    allocB = Math.max(0, Math.min(MAX_INPUT_GRAMS, Math.round((remainingKcal - usedByA) / KCAL_PER_GRAM[otherKeys[1]])));
  } else {
    const wA = shareA / totalShare;
    const wB = shareB / totalShare;
    allocA = Math.max(0, Math.min(MAX_INPUT_GRAMS, Math.round(remainingKcal * wA / KCAL_PER_GRAM[otherKeys[0]])));
    allocB = Math.max(0, Math.min(MAX_INPUT_GRAMS, Math.round(remainingKcal * wB / KCAL_PER_GRAM[otherKeys[1]])));
  }

  return normalizeGoals({ ...goals, [key]: clampedGrams, [otherKeys[0]]: allocA, [otherKeys[1]]: allocB });
}

/** Sets the calorie goal, re-deriving all three macro goals and preserving their ratio. */
export function setCalorieGoal(goals: Goals, target: number): Goals {
  return splitCalories(goalShares(goals), target);
}

/** One +/- tap on a macro goal: +/- GOAL_GRAM_STEP grams, no snapping to a multiple. */
export function stepMacroGoal(goals: Goals, key: MacroKey, sign: 1 | -1): Goals {
  const current = Math.round(sanitizeGrams(goals[key]));
  return setMacroGoal(goals, key, current + sign * GOAL_GRAM_STEP);
}

/**
 * One +/- tap on the calorie goal: +/- GOAL_CALORIE_STEP kcal of the derived total.
 */
export function stepCalorieGoal(goals: Goals, sign: 1 | -1): Goals {
  const current = goalCalories(goals);
  if (sign === 1 && current >= MAX_GOAL_CALORIES) return goals;
  const from = Math.min(current, MAX_GOAL_CALORIES);
  const next = setCalorieGoal(goals, from + sign * GOAL_CALORIE_STEP);
  return sign === 1 && goalCalories(next) < current ? goals : next;
}

/**
 * Parses a whole-kcal value typed into the calorie-goal field.
 */
export function parseCalories(raw: string): number | null {
  if (raw.trim() === "") return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0 || n > MAX_GOAL_CALORIES) return null;
  return Math.round(n);
}

/**
 * Today's calories against the derived calorie goal.
 */
export function calorieProgress(day: DayTotals, goals: Goals): Progress {
  return progressFor(calories(day), goalCalories(goals));
}

function sanitizeDay(value: unknown): DayTotals {
  const src = (value ?? {}) as Record<string, unknown>;
  return {
    protein: sanitizeGrams(src["protein"]),
    carbs: sanitizeGrams(src["carbs"]),
    fat: sanitizeGrams(src["fat"]),
    alcohol: sanitizeGrams(src["alcohol"]),
  };
}

function sanitizeName(value: unknown): string {
  return typeof value === "string" ? value.trim().slice(0, 80) : "";
}

function sanitizeSaved(value: unknown, index: number): SavedItem | null {
  if (typeof value !== "object" || value === null) return null;
  const src = value as Record<string, unknown>;
  const name = sanitizeName(src["name"]);
  if (name === "") return null;
  const id = typeof src["id"] === "string" && src["id"] !== "" ? src["id"] : `saved-${index}`;
  return { id, name, ...sanitizeDay(src) };
}

function sanitizeMeal(value: unknown, index: number): Meal | null {
  if (typeof value !== "object" || value === null) return null;
  const src = value as Record<string, unknown>;
  const name = sanitizeName(src["name"]);
  if (name === "") return null;
  const id = typeof src["id"] === "string" && src["id"] !== "" ? src["id"] : `meal-${index}`;
  const parts: MealPart[] = [];
  if (Array.isArray(src["parts"])) {
    for (const raw of src["parts"].slice(0, MAX_MEAL_PARTS)) {
      if (typeof raw !== "object" || raw === null) continue;
      const p = raw as Record<string, unknown>;
      const partName = sanitizeName(p["name"]);
      const servings = clampServings(p["servings"]);
      if (partName === "" || servings === 0) continue;
      parts.push({ name: partName, ...sanitizeDay(p), servings });
    }
  }
  return parts.length > 0 ? { id, name, parts } : null;
}

function sanitizeLogEntry(value: unknown): LogEntry | null {
  if (typeof value !== "object" || value === null) return null;
  const src = value as Record<string, unknown>;
  const id = typeof src["id"] === "string" && src["id"] !== "" ? src["id"] : null;
  if (id === null) return null;
  const time = typeof src["time"] === "string" ? src["time"] : "1970-01-01T00:00:00";
  const rawLabel = sanitizeName(src["label"]);
  const label = rawLabel !== "" ? rawLabel : "Unknown";
  return {
    id,
    time,
    label,
    protein: sanitizeGrams(src["protein"]),
    carbs: sanitizeGrams(src["carbs"]),
    fat: sanitizeGrams(src["fat"]),
    alcohol: sanitizeGrams(src["alcohol"]),
  };
}

function coerceSavedAndGoals(src: Record<string, unknown>, state: AppState): void {
  const saved = src["saved"];
  if (Array.isArray(saved)) {
    saved.forEach((raw, i) => {
      const item = sanitizeSaved(raw, i);
      if (item) state.saved.push(item);
    });
  }

  const meals = src["meals"];
  if (Array.isArray(meals)) {
    meals.forEach((raw, i) => {
      const meal = sanitizeMeal(raw, i);
      if (meal) state.meals.push(meal);
    });
  }

  const goals = src["goals"];
  if (typeof goals === "object" && goals !== null) {
    const g = goals as Record<string, unknown>;
    state.goals = {
      protein: sanitizeGrams(g["protein"]),
      carbs: sanitizeGrams(g["carbs"]),
      fat: sanitizeGrams(g["fat"]),
    };
  }
}

/** Rebuilds a valid v3 state from whatever was in storage. Never throws. */
export function coerceState(value: unknown): AppState {
  if (typeof value !== "object" || value === null) return emptyState();
  const src = value as Record<string, unknown>;
  const state = emptyState();

  const days = src["days"];
  if (typeof days === "object" && days !== null) {
    for (const [date, dayRaw] of Object.entries(days as Record<string, unknown>)) {
      if (!isDayKey(date)) continue;
      if (typeof dayRaw !== "object" || dayRaw === null) continue;
      const daySrc = dayRaw as Record<string, unknown>;
      const rawLog = daySrc["log"];
      const entries: LogEntry[] = [];
      if (Array.isArray(rawLog)) {
        rawLog.forEach((item) => {
          const e = sanitizeLogEntry(item);
          if (e) entries.push(e);
        });
      }
      state.days[date] = { log: entries };
    }
  }

  coerceSavedAndGoals(src, state);
  return state;
}

/**
 * Migrates the v1 flat `Entry[]` array into the v3 shape: every entry is folded
 * into its day's running totals and stored as a single "Earlier" log entry.
 */
export function migrateV1(value: unknown): AppState {
  const state = emptyState();
  if (!Array.isArray(value)) return state;

  // First pass: accumulate DayTotals per day (same as old v2 migration logic)
  const dayTotals: Record<string, DayTotals> = {};

  for (const raw of value) {
    if (typeof raw !== "object" || raw === null) continue;
    const entry = raw as Record<string, unknown>;
    const date = entry["date"];
    if (!isDayKey(date)) continue;
    const existing = dayTotals[date] ?? emptyDay();
    dayTotals[date] = {
      protein: round1(existing.protein + sanitizeGrams(entry["protein"])),
      carbs: round1(existing.carbs + sanitizeGrams(entry["carbs"])),
      fat: round1(existing.fat + sanitizeGrams(entry["fat"])),
      alcohol: existing.alcohol,
    };
  }

  // Second pass: convert each day total into a single "Earlier" log entry
  for (const [date, totals] of Object.entries(dayTotals)) {
    state.days[date] = {
      log: [{
        id: `earlier-${date}`,
        time: `${date}T00:00:00`,
        label: "Earlier",
        protein: totals.protein,
        carbs: totals.carbs,
        fat: totals.fat,
        alcohol: totals.alcohol,
      }],
    };
  }

  return state;
}

/**
 * Migrates a v2 state (days mapping to DayTotals) into the v3 shape.
 * Each day becomes a single "Earlier" log entry. Non-zero days only.
 */
export function migrateV2(raw: unknown): AppState {
  const state = emptyState();
  if (typeof raw !== "object" || raw === null) return state;
  const src = raw as Record<string, unknown>;

  const days = src["days"];
  if (typeof days === "object" && days !== null) {
    for (const [date, totalsRaw] of Object.entries(days as Record<string, unknown>)) {
      if (!isDayKey(date)) continue;
      const t = sanitizeDay(totalsRaw);
      // Skip completely empty days.
      if (t.protein === 0 && t.carbs === 0 && t.fat === 0 && t.alcohol === 0) continue;
      state.days[date] = {
        log: [{
          id: `earlier-${date}`,
          time: `${date}T00:00:00`,
          label: "Earlier",
          protein: t.protein,
          carbs: t.carbs,
          fat: t.fat,
          alcohol: t.alcohol,
        }],
      };
    }
  }

  coerceSavedAndGoals(src, state);
  return state;
}

/* ---------------------------------------------------------------------------
 * Macro split bar. Calories say how much; the split says how it divides.
 * The bar has two dividers at whole percents: protein | carbs at `a`, carbs | fat at `b`.
 * ------------------------------------------------------------------------ */

/** Divider positions in whole percents, 0 <= a <= b <= 100. */
export interface SplitHandles {
  a: number;
  b: number;
}

const clampPct = (n: number): number => Math.max(0, Math.min(100, Math.round(Number.isFinite(n) ? n : 0)));

/** Where the two dividers sit for the given goals (the default split when goals are empty). */
export function splitHandles(goals: Goals): SplitHandles {
  const s = goalShares(goals);
  const a = clampPct(s.protein * 100);
  return { a, b: Math.max(a, clampPct((s.protein + s.carbs) * 100)) };
}

/** Whole-percent shares the dividers describe. They always add to 100. */
export function splitPercents(h: SplitHandles): Record<MacroKey, number> {
  const a = clampPct(h.a);
  const b = Math.max(a, clampPct(h.b));
  return { protein: a, carbs: b - a, fat: 100 - b };
}

/** Moves one divider to `pct`. A divider can meet the other but never cross it. */
export function moveSplitHandle(h: SplitHandles, which: "a" | "b", pct: number): SplitHandles {
  const p = clampPct(pct);
  return which === "a" ? { a: Math.min(p, h.b), b: h.b } : { a: h.a, b: Math.max(p, h.a) };
}

/** Which divider a touch at `pct` grabs: the nearer one, or by side when they overlap. */
export function nearestSplitHandle(h: SplitHandles, pct: number): "a" | "b" {
  if (h.a === h.b) return pct <= h.a ? "a" : "b";
  return Math.abs(pct - h.a) <= Math.abs(pct - h.b) ? "a" : "b";
}

/**
 * Goals for `kcal` calories divided by the dividers. Calories are the caller's fixed target
 * (the value when the drag began), so a drag never drifts.
 */
export function goalsFromSplit(kcal: number, h: SplitHandles): Goals {
  const pct = splitPercents(h);
  return splitCalories({ protein: pct.protein / 100, carbs: pct.carbs / 100, fat: pct.fat / 100 }, kcal);
}


/* ---------------------------------------------------------------------------
 * Meals and search.
 * ------------------------------------------------------------------------ */

export const MAX_MEAL_PARTS = 30;
export const MAX_SERVINGS = 20;

/** Whole servings from 0 to MAX_SERVINGS; anything else is 0. */
export function clampServings(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(MAX_SERVINGS, Math.round(n)));
}

/** What one tap on the meal adds: every part times its servings. */
export function mealTotals(meal: Meal): DayTotals {
  const t: DayTotals = { protein: 0, carbs: 0, fat: 0, alcohol: 0 };
  for (const part of meal.parts) {
    for (const key of AMOUNT_KEYS) t[key] += part[key] * part.servings;
  }
  for (const key of AMOUNT_KEYS) t[key] = round1(t[key]);
  return t;
}

/** "Eggs ×2 · Toast" */
export function mealSummary(meal: Meal): string {
  return meal.parts.map((p) => (p.servings > 1 ? `${p.name} ×${p.servings}` : p.name)).join(" · ");
}

/**
 * Builds a meal from saved foods and how many servings of each. Foods with 0 servings are
 * left out. Returns an error message instead when the meal would be empty or unnamed.
 */
export function buildMeal(
  id: string,
  rawName: string,
  saved: readonly SavedItem[],
  servings: Readonly<Record<string, number>>,
): Meal | string {
  const name = sanitizeName(rawName);
  if (name === "") return "Give the meal a name.";
  const parts: MealPart[] = [];
  for (const item of saved) {
    const n = clampServings(servings[item.id] ?? 0);
    if (n === 0) continue;
    parts.push({ name: item.name, protein: item.protein, carbs: item.carbs, fat: item.fat, alcohol: item.alcohol, servings: n });
  }
  if (parts.length === 0) return "Pick at least one food for the meal.";
  if (parts.length > MAX_MEAL_PARTS) return `A meal can hold up to ${MAX_MEAL_PARTS} foods.`;
  return { id, name, parts };
}

/**
 * Case- and accent-insensitive match on every word of the query, in any order, so
 * "mcd sauce" finds "Sweet and sour sauce packet McDonald's". An empty query matches all.
 */
export function matchesSearch(text: string, query: string): boolean {
  const fold = (v: string): string => v.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const hay = fold(text);
  return fold(query)
    .split(/\s+/)
    .filter((w) => w !== "")
    .every((w) => hay.includes(w));
}

/**
 * Where keyboard focus goes after deleting row `deleted` from a filtered list. `visible`
 * holds every row's visibility *before* the delete, in list order, and `deleted` is an
 * index into that full list. The result is an index into the rows still visible after the
 * delete: the visible row that took the deleted one's place, the last visible row when
 * nothing visible followed it, or -1 when no visible row is left (focus the heading).
 * Hidden rows before the deleted one do not count, which is what keeps focus on the next
 * row the user can actually see while a search is active.
 */
export function focusIndexAfterDelete(visible: readonly boolean[], deleted: number): number {
  let before = 0;
  let left = 0;
  visible.forEach((shown, i) => {
    if (!shown || i === deleted) return;
    left += 1;
    if (i < deleted) before += 1;
  });
  return left === 0 ? -1 : Math.min(before, left - 1);
}

/** Foods page: a meal was stored. */
export function savedMealText(meal: Meal): string {
  return `Saved meal ${meal.name}: ${calories(mealTotals(meal))} kcal.`;
}

/** Foods page: a meal was added to today. */
export function addedMealText(meal: Meal, day: DayTotals): string {
  return `Added ${meal.name}: ${amountsText(mealTotals(meal))}. Today ${calories(day)} kcal.`;
}

/* ---------------------------------------------------------------------------
 * Past days. Today's page can show any earlier day: the same bars and log, read from
 * `state.days`. Dates stay local `yyyy-mm-dd` keys, and all arithmetic goes through a
 * local Date built from the parts, so a daylight-saving change cannot skip or repeat a day.
 * ------------------------------------------------------------------------ */

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

/** Parses a `yyyy-mm-dd` key into a local Date at noon, or null if it is not a real day. */
function dayDate(key: string): Date | null {
  if (!isDayKey(key)) return null;
  const [y, m, d] = key.split("-").map(Number) as [number, number, number];
  const date = new Date(y, m - 1, d, 12);
  // Rejects 2026-02-30 and friends, which Date would silently roll into March.
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d ? date : null;
}

/** True for a real calendar date written as `yyyy-mm-dd`. */
export function isRealDay(key: string): boolean {
  return dayDate(key) !== null;
}

/** The day `delta` days from `key`. An invalid key is returned unchanged. */
export function shiftDay(key: string, delta: number): string {
  const date = dayDate(key);
  if (date === null || !Number.isFinite(delta)) return key;
  date.setDate(date.getDate() + Math.trunc(delta));
  return localDay(date);
}

/**
 * The day a picker value or arrow press should land on: a real day no later than today.
 * Anything else (blank, malformed, future) falls back to `today`.
 */
export function clampViewDay(key: string, today: string): string {
  if (!isRealDay(key) || !isRealDay(today)) return today;
  return key > today ? today : key;
}

/** "Thu 4 Dec", with the year added when it is not the current one. */
export function shortDate(key: string, today: string): string {
  const date = dayDate(key);
  if (date === null) return key;
  const base = `${WEEKDAYS[date.getDay()]} ${date.getDate()} ${MONTHS[date.getMonth()]}`;
  return key.slice(0, 4) === today.slice(0, 4) ? base : `${base} ${date.getFullYear()}`;
}

/** The heading on the day page: "Today", "Yesterday", or the short date. */
export function dayTitle(key: string, today: string): string {
  if (key === today) return "Today";
  if (key === shiftDay(today, -1)) return "Yesterday";
  return shortDate(key, today);
}

/** The label above a day's log. */
export function dayLogHeading(key: string, today: string): string {
  if (key === today) return "Today's log";
  if (key === shiftDay(today, -1)) return "Yesterday's log";
  return `Log for ${shortDate(key, today)}`;
}

/** What the log says when a day has no entries. */
export function dayEmptyText(key: string, today: string): string {
  return key === today ? "No entries yet." : "Nothing logged this day.";
}

/** Announced after moving to another day, so a screen reader hears where it landed. */
export function dayShownText(key: string, today: string, day: DayTotals, entries: number): string {
  const what = entries === 0 ? "nothing logged" : `${entries} ${entries === 1 ? "entry" : "entries"}, ${calories(day)} kcal`;
  return `${dayTitle(key, today)}: ${what}.`;
}

/** Status after removing an entry from the day being shown. */
export function removedDayEntryText(label: string, key: string, today: string, day: DayTotals): string {
  return key === today ? removedEntryText(label, day) : `Removed ${label}. ${dayTitle(key, today)} ${calories(day)} kcal.`;
}


/* ---------------------------------------------------------------------------
 * Nutrition label reading. The photo is turned into text on the phone (src/scan.ts);
 * everything below works on that text only, so it is pure and tested in node.
 * ------------------------------------------------------------------------ */

/** What could be read off a label. null means "not found", never "zero". */
export interface LabelReading {
  protein: number | null;
  carbs: number | null;
  fat: number | null;
  /**
   * Dietary fibre that the label's carbohydrate figure includes: US labels ("Total
   * Carbohydrate") and Canadian ones. null when not read, or when the label's carbs already
   * leave fibre out (UK, EU, Australia), so nothing is taken off.
   */
  fiber: number | null;
  /** The label's own calorie line, used to check the macros, never stored. */
  calories: number | null;
}

/** kcal per gram of fibre, on average: gut bacteria ferment some of it, the rest passes. */
export const KCAL_PER_GRAM_FIBER = 2;

/**
 * The carbs to save for a label reading. Carbs count 4 kcal/g but fibre gives about 2, so
 * half the fibre is taken off and the calories worked out from the macros come out right.
 */
export function labelCarbs(r: LabelReading): number | null {
  if (r.carbs === null || r.fiber === null) return r.carbs;
  const off = r.fiber * (1 - KCAL_PER_GRAM_FIBER / KCAL_PER_GRAM.carbs);
  return Math.max(0, round1(r.carbs - off));
}

/** One number pulled from a line, with the alternative if it may be a misread "g". */
interface LabelNumber {
  value: number;
  /** The same number with a trailing 9 dropped: OCR often reads a bold "3g" as "39". */
  alt: number | null;
  hasUnit: boolean;
}

/*
 * Where the per-serving table ends. Everything after it is the footnote, and the 2006
 * style footnote repeats "Total Fat … 65g 80g" and "Total Carbohydrate 300g 375g", which
 * would otherwise be read when the real line was missed.
 */
const LABEL_FOOTNOTE = /calorie diet|daily values? (?:are|is) based|tells you how much|^\s*\*/i;

/** A gram amount, an optional "<", and whatever unit or % follows it. */
const LABEL_NUMBER = /(<\s*)?(?<![\d.,])(\d+(?:[.,]\d{1,2})?)(?![\d,])\s*(mcg|µg|mg|g|%)?/gi;

/** OCR reads a 0 in "0g" / "0mg" as the letter O, and a 1 in "1g" as l or I. */
function normaliseLabelLine(line: string): string {
  return line
    .replace(/(^|[\s(|])[Oo](?=\s?m?c?g\b)/g, "$10")
    .replace(/(^|[\s(|])[lI](?=\s?g\b)/g, "$11");
}

/** The first plain-gram number after `from`, skipping %DV, mg and mcg figures. */
function firstGrams(text: string): LabelNumber | null {
  for (const m of text.matchAll(LABEL_NUMBER)) {
    const unit = (m[3] ?? "").toLowerCase();
    if (unit !== "" && unit !== "g") continue;
    const raw = (m[2] ?? "").replace(",", ".");
    // "<1g" means some but under one gram; half is the honest middle.
    const value = m[1] ? Number(raw) / 2 : Number(raw);
    const hasUnit = unit === "g";
    const alt = !hasUnit && !m[1] && /\d9$/.test(raw) ? Number(raw.slice(0, -1)) : null;
    return { value, alt, hasUnit };
  }
  return null;
}

/** The text after the first match of `keyword` on the first line that has one. */
function afterKeyword(lines: readonly string[], keyword: RegExp, skip?: RegExp): string | null {
  for (const line of lines) {
    if (skip?.test(line)) continue;
    const m = keyword.exec(line);
    if (m) return line.slice(m.index + m[0].length);
  }
  return null;
}

function labelNumber(lines: readonly string[], keyword: RegExp, skip?: RegExp): LabelNumber | null {
  const rest = afterKeyword(lines, keyword, skip);
  return rest === null ? null : firstGrams(rest);
}

function labelCalories(lines: readonly string[]): number | null {
  for (const line of lines) {
    const kcal = /(\d+)\s*kcal/i.exec(line);
    if (kcal) return Number(kcal[1]);
    // Dot leaders and OCR junk can sit between the word and the number ("CALORIES.....ccoe 100").
    // "calor\w*" because the s is often misread ("Calorie, 230", "Calorjes 230").
    const m = /\bcalor\w*\b(?!\s*from)[^\d]{0,30}?(\d{1,4})(?![\d,%])/i.exec(line);
    if (m) return Number(m[1]);
  }
  return null;
}

/** Picks a reading or its alternative for each macro, whichever lands nearest `kcal`. */
function bestFit(nums: readonly (LabelNumber | null)[], kcal: number): number[] {
  const factors = [KCAL_PER_GRAM.protein, KCAL_PER_GRAM.carbs, KCAL_PER_GRAM.fat];
  let best: number[] = nums.map((n) => n?.value ?? 0);
  let bestGap = Infinity;
  const choices = nums.map((n) => (n === null ? [0] : n.alt === null ? [n.value] : [n.value, n.alt]));
  for (const p of choices[0] ?? [0])
    for (const c of choices[1] ?? [0])
      for (const f of choices[2] ?? [0]) {
        const gap = Math.abs(p * (factors[0] ?? 0) + c * (factors[1] ?? 0) + f * (factors[2] ?? 0) - kcal);
        if (gap < bestGap) {
          bestGap = gap;
          best = [p, c, f];
        }
      }
  return best;
}

/**
 * Reads protein, carbs, fat and calories out of OCR text from a Nutrition Facts label.
 *
 * The first matching line wins, because the per-serving column comes first on both
 * dual-column US labels and in a top-to-bottom read. Lines from the footnote on are
 * ignored. A unitless number ending in 9 may be a misread "g"; when the label's calorie
 * line was read, each macro takes whichever of the two readings fits it best, and
 * otherwise the alternative is used when the label's other numbers carry a "g" or the
 * literal reading is 100 g or more.
 * Never throws: text with nothing recognisable gives all nulls.
 */
export function readNutritionLabel(text: string): LabelReading {
  const all = text.split(/\r?\n/).map(normaliseLabelLine);
  const end = all.findIndex((line) => LABEL_FOOTNOTE.test(line));
  const lines = end === -1 ? all : all.slice(0, end);
  // The footnote table's "Less than 65g" rows, for labels whose footnote marker was lost.
  const footRow = /less\s*than\s*\d{2,}/i;

  // "Tota\S?" because OCR often turns the l of a bold "Total" into ")", "1" or "I".
  const protein = labelNumber(lines, /\bprotein\b/i, footRow);
  const totalCarbs = labelNumber(lines, /\btota\S?\s*carb\w*\.?/i, footRow);
  const carbs =
    totalCarbs ??
    labelNumber(lines, /\bcarb(?:ohydrates?|s)?\b\.?/i, /\bnet\s*carb|less\s*than\s*\d{2,}/i);
  // Only US ("Total Carbohydrate") and Canadian (bilingual "Glucides") carbs include fibre.
  const carbsIncludeFiber = totalCarbs !== null || lines.some((line) => /\bglucides\b/i.test(line));
  const fiberRead = carbsIncludeFiber
    ? (labelNumber(lines, /\bdietary\s*fib(?:er|re)s?\b/i, footRow) ??
      labelNumber(lines, /\bfib(?:er|re)s?\b/i, /soluble|less\s*than\s*\d{2,}/i))
    : null;
  const fat =
    labelNumber(lines, /\btota\S?\s*fat\b/i, footRow) ??
    // EU and Canadian labels just say "Fat"; anchor it to the line start (after any
    // leading %DV) so "Saturated Fat" and "Calories from Fat" never match.
    labelNumber(lines, /^[\W\d%|]*fat\b/i, footRow);
  const calories = labelCalories(lines);

  const nums = [protein, carbs, fat];
  let values: (number | null)[];
  if (calories !== null && nums.some((n) => n?.alt != null)) {
    const fit = bestFit(nums, calories);
    values = nums.map((n, i) => (n === null ? null : (fit[i] ?? n.value)));
  } else {
    // With no calorie line to check against, drop the 9 when the label's other numbers
    // carry a "g", or when the literal reading is 100 g or more: "Total Fat 289" is a
    // misread 28g far more often than a real 289 g serving.
    const unitsSeen = nums.some((n) => n?.hasUnit);
    values = nums.map((n) =>
      n === null ? null : n.alt !== null && (unitsSeen || n.value >= 100) ? n.alt : n.value,
    );
  }
  const clean = (n: number | null): number | null =>
    n === null || !Number.isFinite(n) || n < 0 || n > MAX_INPUT_GRAMS ? null : round1(n);
  const carbGrams = clean(values[1] ?? null);
  return {
    protein: clean(values[0] ?? null),
    carbs: carbGrams,
    fat: clean(values[2] ?? null),
    fiber: carbGrams === null ? null : fiberWithin(fiberRead, carbGrams, nums),
    calories: calories !== null && calories <= MAX_GOAL_CALORIES ? calories : null,
  };
}

/**
 * The fibre reading, with a misread "g" dropped by the same rule as the macros. Fibre is
 * part of the carbs, so a reading above them is a misread: the alternative is tried, and
 * if that is too big as well nothing is taken off.
 */
function fiberWithin(n: LabelNumber | null, carbs: number, macros: readonly (LabelNumber | null)[]): number | null {
  if (n === null) return null;
  const unitsSeen = n.hasUnit || macros.some((m) => m?.hasUnit);
  const first = n.alt !== null && (unitsSeen || n.value >= 100) ? n.alt : n.value;
  for (const v of [first, n.alt, n.value]) {
    if (v !== null && Number.isFinite(v) && v >= 0 && v <= carbs) return round1(v);
  }
  return null;
}

/** How many of protein, carbs and fat a reading found; used to pick the best photo angle. */
export function labelFound(r: LabelReading): number {
  return [r.protein, r.carbs, r.fat].filter((n) => n !== null).length;
}

/**
 * Whether a full reading agrees with the label's own calorie line. Labels round calories
 * to 5 or 10 and grams to 0.5 or 1, and count fibre at less than 4 kcal/g, so the margin
 * is generous; a misread digit ("8g" read as "87") lands far outside it.
 */
export function labelAgrees(r: LabelReading): boolean {
  if (labelFound(r) < 3 || r.calories === null) return false;
  const ours = calories({ protein: r.protein ?? 0, carbs: r.carbs ?? 0, fat: r.fat ?? 0, alcohol: 0 });
  return Math.abs(ours - r.calories) <= Math.max(25, r.calories * 0.15);
}

/**
 * Ranks readings of the same photo taken at different angles: more macros found is
 * better, and a full reading that matches the calorie line beats one that does not.
 */
export function labelScore(r: LabelReading): number {
  return labelFound(r) + (labelAgrees(r) ? 1 : 0);
}

/** A reading good enough to stop trying other angles. */
export function labelComplete(r: LabelReading): boolean {
  return labelFound(r) === 3 && (r.calories === null || labelAgrees(r));
}

/** Foods page, while the photo is being read. Text, never a spinner. */
export const SCAN_LOADING_TEXT = "Reading the label…";

/** Foods page, once the first read missed something and the photo is being turned. */
export const SCAN_RETRY_TEXT = "Reading the label… turning the photo a little and trying again.";

/** Foods page, when the reader itself failed to load or run. */
export const SCAN_FAILED_TEXT =
  "Could not read that photo. If you are offline, open the app once online first, then try again.";

/** Foods page, after a label was read: what was filled in, what was not, and a cross-check. */
export function labelReadText(r: LabelReading): string {
  const names = { protein: "protein", carbs: "carbs", fat: "fat" } as const;
  const keys = ["protein", "carbs", "fat"] as const;
  const found = keys.filter((k) => r[k] !== null);
  const missing = keys.filter((k) => r[k] === null);
  if (found.length === 0) {
    return "Could not find protein, carbs or fat in that photo. Try again closer, straight on and in good light, or type them in.";
  }
  const filled = found
    .map((k) => {
      if (k !== "carbs" || r.fiber === null || r.fiber === 0) return `${formatGrams(r[k] ?? 0)} g ${names[k]}`;
      const fill = labelCarbs(r) ?? 0;
      return `${formatGrams(fill)} g carbs (${formatGrams(r.carbs ?? 0)} g, less half of ${formatGrams(r.fiber)} g fiber)`;
    })
    .join(", ");
  let text = `Filled in ${filled}. Check them against the label, add a name, then save.`;
  if (missing.length > 0) text += ` Could not read ${missing.map((k) => names[k]).join(" or ")}; type it in.`;
  if (r.calories !== null && missing.length === 0) {
    const ours = calories({ protein: r.protein ?? 0, carbs: labelCarbs(r) ?? 0, fat: r.fat ?? 0, alcohol: 0 });
    const fiberNote = r.fiber !== null && r.fiber > 0 ? `, counting fiber at ${KCAL_PER_GRAM_FIBER} kcal/g` : "";
    text += labelAgrees(r)
      ? ` Label says ${r.calories} kcal; these make ${ours}${fiberNote}.`
      : ` Label says ${r.calories} kcal but these make ${ours}, so a number is probably misread.`;
  }
  return text;
}
