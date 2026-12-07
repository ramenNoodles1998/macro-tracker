import {
  buildMeal,
  calories,
  clampServings,
  coerceState,
  matchesSearch,
  mealSummary,
  mealTotals,
  type SavedItem,
} from "../src/macros";

const eggs: SavedItem = { id: "e", name: "Eggs", protein: 12, carbs: 1, fat: 10, alcohol: 0 };
const toast: SavedItem = { id: "t", name: "Toast", protein: 4, carbs: 15, fat: 1.5, alcohol: 0 };
const beer: SavedItem = { id: "b", name: "Beer", protein: 1, carbs: 13, fat: 0, alcohol: 14 };

describe("meals", () => {
  it("builds a meal from servings and leaves out foods with 0", () => {
    const meal = buildMeal("m1", " Breakfast ", [eggs, toast, beer], { e: 2, t: 1 });
    expect(meal).toEqual({
      id: "m1",
      name: "Breakfast",
      parts: [
        { name: "Eggs", protein: 12, carbs: 1, fat: 10, alcohol: 0, servings: 2 },
        { name: "Toast", protein: 4, carbs: 15, fat: 1.5, alcohol: 0, servings: 1 },
      ],
    });
  });

  it("totals every part times its servings", () => {
    const meal = buildMeal("m1", "Breakfast", [eggs, toast], { e: 2, t: 1 });
    if (typeof meal === "string") throw new Error(meal);
    expect(mealTotals(meal)).toEqual({ protein: 28, carbs: 17, fat: 21.5, alcohol: 0 });
    expect(calories(mealTotals(meal))).toBe(Math.round(28 * 4 + 17 * 4 + 21.5 * 9));
    expect(mealSummary(meal)).toBe("Eggs ×2 · Toast");
  });

  it("counts alcohol toward the meal", () => {
    const meal = buildMeal("m", "Pub", [beer], { b: 3 });
    if (typeof meal === "string") throw new Error(meal);
    expect(mealTotals(meal).alcohol).toBe(42);
  });

  it("refuses an unnamed or empty meal", () => {
    expect(buildMeal("m", "  ", [eggs], { e: 1 })).toBe("Give the meal a name.");
    expect(buildMeal("m", "Nothing", [eggs], {})).toBe("Pick at least one food for the meal.");
    expect(buildMeal("m", "Nothing", [eggs], { e: 0 })).toBe("Pick at least one food for the meal.");
  });

  it("keeps servings whole and between 0 and 20", () => {
    expect([clampServings(-3), clampServings(2.4), clampServings(99), clampServings("x")]).toEqual([0, 2, 20, 0]);
  });

  it("copies the foods, so deleting a saved food does not change the meal", () => {
    const saved = [eggs];
    const meal = buildMeal("m", "Eggs only", saved, { e: 1 });
    saved.length = 0;
    expect(typeof meal !== "string" && meal.parts[0]?.name).toBe("Eggs");
  });
});

describe("meals in storage", () => {
  it("defaults to no meals for state saved before meals existed", () => {
    expect(coerceState({ version: 3, days: {}, saved: [eggs], goals: { protein: 0, carbs: 0, fat: 0 } }).meals).toEqual([]);
  });

  it("round-trips meals and drops broken ones", () => {
    const meal = buildMeal("m1", "Breakfast", [eggs, toast], { e: 2, t: 1 });
    const state = coerceState({
      version: 3,
      days: {},
      saved: [],
      goals: {},
      meals: [meal, { id: "x", name: "", parts: [] }, { id: "y", name: "No parts", parts: [{ name: "Eggs", servings: 0 }] }, "junk"],
    });
    expect(state.meals).toEqual([meal]);
  });
});

describe("search", () => {
  it("matches every word in any order, ignoring case and accents", () => {
    const name = "Sweet and sour sauce packet McDonald's";
    expect(matchesSearch(name, "mcd sauce")).toBe(true);
    expect(matchesSearch(name, "SWEET")).toBe(true);
    expect(matchesSearch(name, "ketchup")).toBe(false);
    expect(matchesSearch("Crème brûlée", "creme brulee")).toBe(true);
  });

  it("an empty query matches everything", () => {
    expect(matchesSearch("Eggs", "")).toBe(true);
    expect(matchesSearch("Eggs", "   ")).toBe(true);
  });
});
