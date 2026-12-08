import {
  FOOD_NAME_ERROR,
  amountFieldError,
  buildMeal,
  coerceState,
  editedFoodText,
  emptyState,
  parseFoodDraft,
  updateSavedItem,
  type AppState,
  type FoodDraft,
  type SavedItem,
} from "../src/macros";

const a: SavedItem = { id: "a", name: "Oats", protein: 5, carbs: 27, fat: 3, alcohol: 0 };
const b: SavedItem = { id: "b", name: "Eggs", protein: 12, carbs: 1, fat: 10, alcohol: 0 };
const c: SavedItem = { id: "c", name: "Beer", protein: 1, carbs: 13, fat: 0, alcohol: 14 };

const draft = (over: Partial<FoodDraft> = {}): FoodDraft => ({
  name: "Eggs x3",
  protein: "18",
  carbs: "1.5",
  fat: "15",
  alcohol: "",
  ...over,
});

const REJECTIONS: [string, Partial<FoodDraft>, string][] = [
  ["a blank name", { name: "" }, FOOD_NAME_ERROR],
  ["a whitespace name", { name: "   " }, FOOD_NAME_ERROR],
  ["negative protein", { protein: "-1" }, amountFieldError("protein")],
  ["fat over 2000 g", { fat: "2000.1" }, amountFieldError("fat")],
  ["non-numeric carbs", { carbs: "abc" }, amountFieldError("carbs")],
  ["absurd alcohol", { alcohol: "1e9" }, amountFieldError("alcohol")],
];

describe("parseFoodDraft", () => {
  it("trims the name, reads every amount and treats blank as 0", () => {
    expect(parseFoodDraft(draft({ name: "  Eggs x3 ", alcohol: "" }))).toEqual({
      name: "Eggs x3",
      protein: 18,
      carbs: 1.5,
      fat: 15,
      alcohol: 0,
    });
  });

  it("caps the name at 80 characters, like every stored name", () => {
    const parsed = parseFoodDraft(draft({ name: "x".repeat(81) }));
    expect(typeof parsed !== "string" && parsed.name).toBe("x".repeat(80));
  });

  it("rounds to one decimal and accepts exactly 2000 g", () => {
    const parsed = parseFoodDraft(draft({ protein: "12.34", carbs: "2000" }));
    expect(parsed).toMatchObject({ protein: 12.3, carbs: 2000 });
  });

  it.each(REJECTIONS)("rejects %s", (_label, over, error) => {
    expect(parseFoodDraft(draft(over))).toBe(error);
  });

  it("reports the name before any amount, then amounts in field order", () => {
    expect(parseFoodDraft(draft({ name: "", protein: "-1" }))).toBe(FOOD_NAME_ERROR);
    expect(parseFoodDraft(draft({ protein: "-1", alcohol: "x" }))).toBe(amountFieldError("protein"));
  });
});

describe("updateSavedItem", () => {
  const saved = (): SavedItem[] => [{ ...a }, { ...b }, { ...c }];

  it("replaces the food in place, keeping its id and position", () => {
    const list = saved();
    const next = updateSavedItem(list, "b", draft());
    expect(next).not.toBe(list);
    if (typeof next === "string") throw new Error(next);
    expect(next).toHaveLength(3);
    expect(next[1]).toEqual({ id: "b", name: "Eggs x3", protein: 18, carbs: 1.5, fat: 15, alcohol: 0 });
    expect(next[0]).toBe(list[0]);
    expect(next[2]).toBe(list[2]);
    expect(next.map((s) => s.id)).toEqual(["a", "b", "c"]);
  });

  it("never mutates the input array or its items", () => {
    const list = saved();
    const before = structuredClone(list);
    updateSavedItem(list, "b", draft());
    expect(list).toEqual(before);
  });

  it.each(REJECTIONS)("returns the error for %s and leaves the list untouched", (_label, over, error) => {
    const list = saved();
    const before = structuredClone(list);
    expect(updateSavedItem(list, "b", draft(over))).toBe(error);
    expect(list).toEqual(before);
  });

  it("is a no-op for an unknown id, even with an invalid draft", () => {
    const list = saved();
    expect(updateSavedItem(list, "zzz", draft())).toBe(list);
    expect(updateSavedItem(list, "zzz", draft({ name: "" }))).toBe(list);
  });

  it("replaces only the first food when ids repeat", () => {
    const list = [{ ...b }, { ...b, name: "Eggs copy" }];
    const next = updateSavedItem(list, "b", draft());
    if (typeof next === "string") throw new Error(next);
    expect(next[0]?.name).toBe("Eggs x3");
    expect(next[1]).toBe(list[1]);
  });

  it("keeps the 0 floor and the 2000 g cap through an edit", () => {
    const next = updateSavedItem(saved(), "a", draft({ protein: "0", fat: "2000" }));
    if (typeof next === "string") throw new Error(next);
    expect(next[0]).toMatchObject({ protein: 0, fat: 2000 });
    expect(updateSavedItem(saved(), "a", draft({ fat: "-0.1" }))).toBe(amountFieldError("fat"));
    expect(updateSavedItem(saved(), "a", draft({ fat: "2001" }))).toBe(amountFieldError("fat"));
  });

  it("leaves meals and every day's log alone, and the stored shape unchanged", () => {
    const meal = buildMeal("m1", "Breakfast", [a, b], { a: 1, b: 2 });
    if (typeof meal === "string") throw new Error(meal);
    const state: AppState = {
      ...emptyState(),
      saved: [a, b, c],
      meals: [meal],
      days: {
        "2026-12-07": {
          log: [{ id: "l1", time: "2026-12-07T08:00:00", label: b.name, protein: 12, carbs: 1, fat: 10, alcohol: 0 }],
        },
      },
    };
    const mealsBefore = structuredClone(state.meals);
    const daysBefore = structuredClone(state.days);
    const saved = updateSavedItem(state.saved, "b", draft());
    if (typeof saved === "string") throw new Error(saved);
    const next: AppState = { ...state, saved };
    expect(next.meals).toEqual(mealsBefore);
    expect(next.days).toEqual(daysBefore);
    expect(next.meals[0]?.parts.find((p) => p.name === "Eggs")?.protein).toBe(12);
    const reloaded = coerceState(JSON.parse(JSON.stringify(next)));
    expect(reloaded.saved[1]).toEqual({ id: "b", name: "Eggs x3", protein: 18, carbs: 1.5, fat: 15, alcohol: 0 });
  });
});

describe("editedFoodText", () => {
  it("names the food that was updated", () => {
    expect(editedFoodText("Oats")).toBe("Updated Oats.");
  });
});
