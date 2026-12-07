import {
  goalCalories,
  goalsFromSplit,
  moveSplitHandle,
  nearestSplitHandle,
  splitHandles,
  splitPercents,
  BODYBUILDING_SPLIT,
} from "../src/macros";

describe("macro split bar", () => {
  it("places the dividers from the goals' calorie shares", () => {
    // 150 g P = 600, 200 g C = 800, 60 g F = 540 -> 1940 kcal: 31% / 41% / 28%
    expect(splitHandles({ protein: 150, carbs: 200, fat: 60 })).toEqual({ a: 31, b: 72 });
  });

  it("uses the default 30 / 40 / 30 split when there are no goals", () => {
    expect(splitHandles({ protein: 0, carbs: 0, fat: 0 })).toEqual({ a: 30, b: 70 });
  });

  it("turns dividers into percents that always add to 100", () => {
    expect(splitPercents({ a: 30, b: 70 })).toEqual({ protein: 30, carbs: 40, fat: 30 });
    expect(splitPercents({ a: 0, b: 100 })).toEqual({ protein: 0, carbs: 100, fat: 0 });
    expect(splitPercents({ a: 80, b: 20 })).toEqual({ protein: 80, carbs: 0, fat: 20 });
  });

  it("never lets a divider cross the other or leave 0-100", () => {
    expect(moveSplitHandle({ a: 30, b: 70 }, "a", 90)).toEqual({ a: 70, b: 70 });
    expect(moveSplitHandle({ a: 30, b: 70 }, "b", 10)).toEqual({ a: 30, b: 30 });
    expect(moveSplitHandle({ a: 30, b: 70 }, "a", -20)).toEqual({ a: 0, b: 70 });
    expect(moveSplitHandle({ a: 30, b: 70 }, "b", 140)).toEqual({ a: 30, b: 100 });
    expect(moveSplitHandle({ a: 30, b: 70 }, "a", 33.6)).toEqual({ a: 34, b: 70 });
  });

  it("grabs the nearer divider, and picks by side when they overlap", () => {
    expect(nearestSplitHandle({ a: 30, b: 70 }, 40)).toBe("a");
    expect(nearestSplitHandle({ a: 30, b: 70 }, 60)).toBe("b");
    expect(nearestSplitHandle({ a: 50, b: 50 }, 40)).toBe("a");
    expect(nearestSplitHandle({ a: 50, b: 50 }, 60)).toBe("b");
  });

  it("keeps calories at the target while the split changes", () => {
    for (const h of [{ a: 30, b: 70 }, { a: 40, b: 75 }, { a: 10, b: 90 }, { a: 25, b: 25 }]) {
      const g = goalsFromSplit(2000, h);
      expect(Math.abs(goalCalories(g) - 2000)).toBeLessThanOrEqual(10);
    }
  });

  it("gives whole grams matching the split", () => {
    expect(goalsFromSplit(2000, { a: 30, b: 70 })).toEqual({ protein: 150, carbs: 200, fat: 67 });
    expect(goalsFromSplit(2000, { a: 0, b: 100 })).toEqual({ protein: 0, carbs: 500, fat: 0 });
  });

  it("is path independent: the same dividers give the same goals however you got there", () => {
    let h = { a: 30, b: 70 };
    for (const p of [35, 50, 10, 64, 40]) h = moveSplitHandle(h, "a", p);
    expect(goalsFromSplit(1940, h)).toEqual(goalsFromSplit(1940, { a: 40, b: 70 }));
  });

  it("has nothing to split at 0 kcal", () => {
    expect(goalsFromSplit(0, { a: 30, b: 70 })).toEqual({ protein: 0, carbs: 0, fat: 0 });
  });
});

describe("bodybuilding preset", () => {
  it("is 40 / 40 / 20 of calories", () => {
    expect(splitPercents(BODYBUILDING_SPLIT)).toEqual({ protein: 40, carbs: 40, fat: 20 });
  });
  it("turns 2500 kcal into 250 g protein, 250 g carbs, 56 g fat", () => {
    const g = goalsFromSplit(2500, BODYBUILDING_SPLIT);
    expect(g).toEqual({ protein: 250, carbs: 250, fat: 56 });
    expect(Math.abs(goalCalories(g) - 2500)).toBeLessThanOrEqual(10);
  });
});
