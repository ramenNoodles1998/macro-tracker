export interface Entry {
  id: string;
  name: string;
  /** grams */
  protein: number;
  carbs: number;
  fat: number;
  /** ISO date, yyyy-mm-dd */
  date: string;
}

export interface Totals {
  protein: number;
  carbs: number;
  fat: number;
  calories: number;
}

/** Atwater factors: 4 kcal/g protein and carbs, 9 kcal/g fat. */
export function calories(e: Pick<Entry, "protein" | "carbs" | "fat">): number {
  return e.protein * 4 + e.carbs * 4 + e.fat * 9;
}

export function totalsFor(entries: Entry[], date: string): Totals {
  const t: Totals = { protein: 0, carbs: 0, fat: 0, calories: 0 };
  for (const e of entries) {
    if (e.date !== date) continue;
    t.protein += e.protein;
    t.carbs += e.carbs;
    t.fat += e.fat;
  }
  t.calories = calories(t);
  return t;
}

/** Parses a gram value from a form field. Rejects negatives, NaN, and absurd values. */
export function parseGrams(raw: string): number | null {
  if (raw.trim() === "") return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0 || n > 2000) return null;
  return Math.round(n * 10) / 10;
}
