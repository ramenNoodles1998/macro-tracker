/**
 * Pure logic for the macro counter. No DOM, no storage access.
 *
 * Product principle: extremely simple. One screen, four running numbers
 * (protein, carbs, fat, alcohol), three goals, a list of saved items. Nothing else.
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

/** The three tracked macros. Alcohol is deliberately not one of them. */
export type MacroKey = "protein" | "carbs" | "fat";

/** Everything that contributes kcal. */
export type AmountKey = MacroKey | "alcohol";

export const MACRO_KEYS: readonly MacroKey[] = ["protein", "carbs", "fat"];
export const AMOUNT_KEYS: readonly AmountKey[] = ["protein", "carbs", "fat", "alcohol"];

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

/** The "consumed / goal" line for a macro. */
export function goalText(p: Progress): string {
  if (!p.hasGoal) return `${formatGrams(p.consumed)} g · no goal set`;
  return `${formatGrams(p.consumed)} / ${formatGrams(p.goal)} g`;
}

/** The remaining-or-over line for a macro. */
export function remainderText(p: Progress): string {
  if (!p.hasGoal) return "";
  if (p.over > 0) return `${formatGrams(p.over)} g over`;
  if (p.remaining === 0) return "goal met";
  return `${formatGrams(p.remaining)} g left`;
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
