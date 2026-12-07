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

export const STATE_VERSION = 2;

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

export interface AppState {
  version: typeof STATE_VERSION;
  /** Keyed by local date, `yyyy-mm-dd`. Past days are kept; there is no history UI. */
  days: Record<string, DayTotals>;
  saved: SavedItem[];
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

export function emptyGoals(): Goals {
  return { protein: 0, carbs: 0, fat: 0 };
}

export function emptyState(): AppState {
  return { version: STATE_VERSION, days: {}, saved: [], goals: emptyGoals() };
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

/** Today's numbers. An unseen date is all zeros, which is how the daily reset happens. */
export function dayFor(state: AppState, date: string): DayTotals {
  return { ...emptyDay(), ...state.days[date] };
}

/** Immutably stores a day's numbers. */
export function setDay(state: AppState, date: string, day: DayTotals): AppState {
  return { ...state, days: { ...state.days, [date]: day } };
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
 *
 * Today's running numbers live on the Today page, so an action taken on Add, Foods or
 * Goals changed nothing the user could see: the only feedback was on a page that is
 * `hidden` at the time. Each page therefore gets one short sentence of its own, which
 * doubles as its polite announcement. The copy lives here so it can be unit tested
 * without a DOM.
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
 * Foods page: the receipt for a one-tap add. Without it the tap produced no visible
 * change at all, and a second tap silently added the food twice.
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

/** Add page: the new running total for the number that was just changed. */
export function adjustedText(key: AmountKey, day: DayTotals): string {
  return `${AMOUNT_LABELS[key]} ${formatGrams(day[key])} g today. ${calories(day)} kcal.`;
}

/** Goals page: the four linked numbers as they stand after a write. */
export function goalsSavedText(goals: Goals): string {
  return `Goals saved: ${goalCalories(goals)} kcal, ${amountsText({ ...goals, alcohol: 0 })}.`;
}

/* ---------------------------------------------------------------------------
 * Linked goals.
 *
 * Four goal numbers are shown — calories, protein, carbs, fat — but only the three
 * macro grams are stored. The calorie goal is ALWAYS 4p + 4c + 9f, so the numbers
 * cannot drift apart and there is no second source of truth to migrate.
 * Alcohol is never part of a goal, though it still adds 7 kcal/g to the day.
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
 * Goal grams are whole numbers, floored at 0 and capped at MAX_INPUT_GRAMS. Whole grams
 * make `4p + 4c + 9f` an integer, which is what lets all four displayed numbers agree
 * exactly. A legacy one-decimal goal is normalised the first time a goal is edited.
 */
export function normalizeGoals(goals: Goals): Goals {
  const whole = (value: number): number => {
    const n = Number.isFinite(value) ? value : 0;
    return Math.round(Math.max(0, Math.min(n, MAX_INPUT_GRAMS)));
  };
  return { protein: whole(goals.protein), carbs: whole(goals.carbs), fat: whole(goals.fat) };
}

/**
 * Each macro's share of the current goal calories. Falls back to DEFAULT_GOAL_SHARES
 * when the three goals imply 0 kcal, which is how an all-zero state gets 30/40/30.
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
 * whole grams. Total for any input, including negative, NaN or all-zero shares.
 *
 * Normalising over the surviving (non-zero) weights *is* the proportional spill-over the
 * product asks for: whatever a clamped macro cannot take is divided among the others in
 * proportion to their own shares, and nothing is lost. One pass is enough, because after
 * the clamp every weight is >= 0 and the target is >= 0, so no allocation can be negative.
 *
 * The caller must display `goalCalories(result)`, not `target`: rounding each macro to a
 * whole gram can move the total by a few kcal, and four numbers that agree with each
 * other matter more than matching the keystroke exactly.
 */
export function splitCalories(shares: MacroShares, target: number): Goals {
  const total = Math.round(
    Math.max(0, Math.min(Number.isFinite(target) ? target : 0, MAX_GOAL_CALORIES)),
  );
  // A calorie goal of 0 means "no goals at all"; no macro keeps a leftover gram.
  if (total === 0) return emptyGoals();

  let weights: MacroShares = {
    protein: safeShare(shares.protein),
    carbs: safeShare(shares.carbs),
    fat: safeShare(shares.fat),
  };
  let sum = weights.protein + weights.carbs + weights.fat;
  if (sum === 0) {
    // Every macro clamped away. Fall back to the default ratio rather than returning zeros.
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
 *
 * Each macro gram field accepts up to MAX_INPUT_GRAMS, so the three goals can already
 * imply more kcal than MAX_GOAL_CALORIES, while splitCalories clamps its target to that
 * ceiling. Stepping up from above the ceiling would therefore snap the total *down* —
 * a "+" that lowers the goal, which it did from every state above 8000 kcal. Above the
 * ceiling "+" does nothing instead, and "-" steps down from the capped total so it
 * still subtracts rather than snapping sideways.
 */
export function stepCalorieGoal(goals: Goals, sign: 1 | -1): Goals {
  const current = goalCalories(goals);
  if (sign === 1 && current >= MAX_GOAL_CALORIES) return goals;
  const from = Math.min(current, MAX_GOAL_CALORIES);
  const next = setCalorieGoal(goals, from + sign * GOAL_CALORIE_STEP);
  // Whole-gram rounding can land a few kcal under the target. A "+" that reads as a
  // decrease is worse than one that does nothing.
  return sign === 1 && goalCalories(next) < current ? goals : next;
}

/**
 * Parses a whole-kcal value typed into the calorie-goal field. Unlike stepCommand, an
 * explicit "0" is accepted: it legitimately clears every goal.
 */
export function parseCalories(raw: string): number | null {
  if (raw.trim() === "") return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0 || n > MAX_GOAL_CALORIES) return null;
  return Math.round(n);
}

/**
 * Today's calories against the derived calorie goal. Today's kcal include alcohol, so a
 * drink can push the calorie bar over a goal the macro bars are still under — intended.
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

/** Rebuilds a valid state from whatever was in storage. Never throws. */
export function coerceState(value: unknown): AppState {
  if (typeof value !== "object" || value === null) return emptyState();
  const src = value as Record<string, unknown>;
  const state = emptyState();

  const days = src["days"];
  if (typeof days === "object" && days !== null) {
    for (const [date, totals] of Object.entries(days as Record<string, unknown>)) {
      if (!isDayKey(date)) continue;
      state.days[date] = sanitizeDay(totals);
    }
  }

  const saved = src["saved"];
  if (Array.isArray(saved)) {
    saved.forEach((raw, i) => {
      const item = sanitizeSaved(raw, i);
      if (item) state.saved.push(item);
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

  return state;
}

/**
 * Migrates the v1 flat `Entry[]` array into the new shape: every entry is folded
 * into its day's running totals. Unreadable entries are skipped, not fatal.
 * v1 had no alcohol and no goals, so those start empty.
 */
export function migrateV1(value: unknown): AppState {
  const state = emptyState();
  if (!Array.isArray(value)) return state;

  for (const raw of value) {
    if (typeof raw !== "object" || raw === null) continue;
    const entry = raw as Record<string, unknown>;
    const date = entry["date"];
    if (!isDayKey(date)) continue;
    const day = state.days[date] ?? emptyDay();
    state.days[date] = {
      protein: round1(day.protein + sanitizeGrams(entry["protein"])),
      carbs: round1(day.carbs + sanitizeGrams(entry["carbs"])),
      fat: round1(day.fat + sanitizeGrams(entry["fat"])),
      alcohol: day.alcohol,
    };
  }

  return state;
}
