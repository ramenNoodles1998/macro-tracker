import {
  KCAL_PER_GRAM,
  STANDARD_DRINK_GRAMS,
  addItem,
  adjust,
  calories,
  coerceState,
  dayFor,
  emptyDay,
  emptyState,
  formatGrams,
  goalText,
  localDay,
  macroProgress,
  migrateV1,
  parseGrams,
  progressFor,
  remainderText,
  setDay,
  stepCommand,
  type DayTotals,
} from "../src/macros";

const day = (o: Partial<DayTotals> = {}): DayTotals => ({ ...emptyDay(), ...o });

describe("calories", () => {
  it("uses 4/4/9 for the macros", () => {
    expect(calories(day({ protein: 10, carbs: 10, fat: 10 }))).toBe(170);
  });

  it("counts alcohol at 7 kcal/g", () => {
    expect(calories(day({ alcohol: 14 }))).toBe(98);
  });

  it("adds alcohol kcal on top of the macros", () => {
    expect(calories(day({ protein: 30, carbs: 50, fat: 20, alcohol: 28 }))).toBe(
      30 * 4 + 50 * 4 + 20 * 9 + 28 * 7,
    );
  });

  it("uses the documented factors", () => {
    expect(KCAL_PER_GRAM).toEqual({ protein: 4, carbs: 4, fat: 9, alcohol: 7 });
  });

  it("rounds to a whole kcal", () => {
    expect(calories(day({ protein: 0.1 }))).toBe(0);
    expect(calories(day({ fat: 0.5 }))).toBe(5);
  });
});

describe("adjust", () => {
  it("adds grams", () => {
    expect(adjust(day({ protein: 20 }), "protein", 10).protein).toBe(30);
  });

  it("subtracts grams", () => {
    expect(adjust(day({ carbs: 20 }), "carbs", -5).carbs).toBe(15);
  });

  it("never goes below zero when subtracting past empty", () => {
    expect(adjust(day({ fat: 3 }), "fat", -10).fat).toBe(0);
  });

  it("stays at zero when already empty", () => {
    expect(adjust(emptyDay(), "alcohol", -14).alcohol).toBe(0);
  });

  it("clamps every tracked number at zero", () => {
    let d = day({ protein: 1, carbs: 1, fat: 1, alcohol: 1 });
    for (const key of ["protein", "carbs", "fat", "alcohol"] as const) d = adjust(d, key, -999);
    expect(d).toEqual(emptyDay());
  });

  it("does not mutate the input", () => {
    const original = day({ protein: 10 });
    adjust(original, "protein", 5);
    expect(original.protein).toBe(10);
  });

  it("keeps one decimal place instead of drifting", () => {
    let d = emptyDay();
    for (let i = 0; i < 3; i++) d = adjust(d, "protein", 0.1);
    expect(d.protein).toBe(0.3);
  });

  it("ignores a non-finite delta", () => {
    expect(adjust(day({ protein: 5 }), "protein", Number.NaN).protein).toBe(5);
  });

  it("adds a standard drink as 14 g", () => {
    expect(adjust(emptyDay(), "alcohol", STANDARD_DRINK_GRAMS).alcohol).toBe(14);
  });
});

describe("addItem", () => {
  it("adds all four numbers at once", () => {
    const d = addItem(day({ protein: 10 }), { protein: 30, carbs: 40, fat: 5, alcohol: 14 });
    expect(d).toEqual({ protein: 40, carbs: 40, fat: 5, alcohol: 14 });
  });
});

describe("progressFor", () => {
  it("reports remaining while under the goal", () => {
    const p = progressFor(120, 150);
    expect(p).toMatchObject({ consumed: 120, goal: 150, hasGoal: true, remaining: 30, over: 0, percent: 80 });
  });

  it("reports over once past the goal", () => {
    const p = progressFor(170, 150);
    expect(p).toMatchObject({ remaining: 0, over: 20, percent: 100 });
  });

  it("is neither over nor remaining exactly at the goal", () => {
    expect(progressFor(150, 150)).toMatchObject({ remaining: 0, over: 0, percent: 100 });
  });

  it("treats a zero goal as no goal set", () => {
    expect(progressFor(80, 0)).toMatchObject({ hasGoal: false, remaining: 0, over: 0, percent: 0 });
  });

  it("clamps the bar at 100 percent", () => {
    expect(progressFor(600, 150).percent).toBe(100);
  });
});

describe("macroProgress", () => {
  it("covers the three macro goals and ignores alcohol", () => {
    const p = macroProgress(day({ protein: 100, carbs: 200, fat: 40, alcohol: 28 }), {
      protein: 150,
      carbs: 180,
      fat: 60,
    });
    expect(p.protein.remaining).toBe(50);
    expect(p.carbs.over).toBe(20);
    expect(p.fat.remaining).toBe(20);
    expect(Object.keys(p)).toEqual(["protein", "carbs", "fat"]);
  });
});

describe("goal labels", () => {
  it("shows consumed over goal", () => {
    expect(goalText(progressFor(120, 150))).toBe("120 / 150 g");
  });

  it("says when no goal is set", () => {
    expect(goalText(progressFor(120, 0))).toBe("120 g · no goal set");
  });

  it("names the remainder, the overage and the met goal", () => {
    expect(remainderText(progressFor(120, 150))).toBe("30 g left");
    expect(remainderText(progressFor(170, 150))).toBe("20 g over");
    expect(remainderText(progressFor(150, 150))).toBe("goal met");
    expect(remainderText(progressFor(10, 0))).toBe("");
  });
});

describe("formatGrams", () => {
  it.each([
    [12, "12"],
    [12.3, "12.3"],
    [0, "0"],
  ])("%s -> %s", (n, want) => expect(formatGrams(n)).toBe(want));
});

describe("localDay", () => {
  it("formats as local yyyy-mm-dd", () => {
    expect(localDay(new Date(2026, 11, 6, 13, 30))).toBe("2026-12-06");
  });

  it("uses the local date late at night, not UTC", () => {
    expect(localDay(new Date(2026, 11, 6, 23, 59))).toBe("2026-12-06");
  });
});

describe("daily rollover", () => {
  it("starts a new day at zero and keeps the previous day's totals", () => {
    const yesterday = localDay(new Date(2026, 11, 5, 12, 0));
    const today = localDay(new Date(2026, 11, 6, 12, 0));
    const state = setDay(emptyState(), yesterday, day({ protein: 120, alcohol: 14 }));

    expect(dayFor(state, today)).toEqual(emptyDay());
    expect(dayFor(state, yesterday)).toEqual(day({ protein: 120, alcohol: 14 }));
  });

  it("does not disturb other days when today changes", () => {
    const yesterday = "2026-12-05";
    const today = "2026-12-06";
    let state = setDay(emptyState(), yesterday, day({ carbs: 200 }));
    state = setDay(state, today, day({ carbs: 50 }));

    expect(state.days[yesterday]).toEqual(day({ carbs: 200 }));
    expect(state.days[today]).toEqual(day({ carbs: 50 }));
  });

  it("fills in missing fields for a partially stored day", () => {
    const state = { ...emptyState(), days: { "2026-12-06": { protein: 10 } as DayTotals } };
    expect(dayFor(state, "2026-12-06")).toEqual(day({ protein: 10 }));
  });

  it("puts a write on the day key read at write time, leaving the old day intact", () => {
    const before = localDay(new Date(2026, 11, 6, 23, 59, 59));
    const after = localDay(new Date(2026, 11, 7, 0, 0, 1));
    let state = setDay(emptyState(), before, day({ protein: 120 }));

    // What commit() does once the clock has crossed midnight: read the day key, then
    // apply the change to that day rather than to a cached one.
    state = setDay(state, after, adjust(dayFor(state, after), "protein", 25));

    expect(state.days[after]).toEqual(day({ protein: 25 }));
    expect(state.days[before]).toEqual(day({ protein: 120 }));
  });
});

describe("parseGrams", () => {
  it.each([
    ["", null],
    ["-1", null],
    ["abc", null],
    ["2001", null],
    ["12.34", 12.3],
    ["0", 0],
    ["150", 150],
  ])("%s -> %s", (raw, want) => expect(parseGrams(raw as string)).toBe(want));
});

describe("stepCommand", () => {
  it("reports an empty field as empty, so a press is a no-op with a hint", () => {
    expect(stepCommand("")).toEqual({ kind: "empty" });
    expect(stepCommand("   ")).toEqual({ kind: "empty" });
  });

  it("uses the typed amount", () => {
    expect(stepCommand("25")).toEqual({ kind: "ok", grams: 25 });
    expect(stepCommand("0.5")).toEqual({ kind: "ok", grams: 0.5 });
  });

  it("rejects junk, negatives, oversized values and an explicit zero", () => {
    for (const raw of ["abc", "-3", "2001", "0"]) expect(stepCommand(raw)).toEqual({ kind: "invalid" });
  });
});

describe("migrateV1", () => {
  it("folds v1 entries into per-day totals", () => {
    const v1 = [
      { id: "a", name: "Eggs", protein: 12, carbs: 1, fat: 10, date: "2026-12-06" },
      { id: "b", name: "Rice", protein: 4, carbs: 45, fat: 1, date: "2026-12-06" },
      { id: "c", name: "Steak", protein: 40, carbs: 0, fat: 20, date: "2026-12-05" },
    ];
    const state = migrateV1(v1);

    expect(state.version).toBe(2);
    expect(state.days["2026-12-06"]).toEqual({ protein: 16, carbs: 46, fat: 11, alcohol: 0 });
    expect(state.days["2026-12-05"]).toEqual({ protein: 40, carbs: 0, fat: 20, alcohol: 0 });
  });

  it("keeps every v1 day, so nothing is dropped", () => {
    const v1 = [
      { id: "a", name: "x", protein: 1, carbs: 0, fat: 0, date: "2026-12-01" },
      { id: "b", name: "y", protein: 1, carbs: 0, fat: 0, date: "2026-12-02" },
      { id: "c", name: "z", protein: 1, carbs: 0, fat: 0, date: "2026-12-03" },
    ];
    expect(Object.keys(migrateV1(v1).days).sort()).toEqual(["2026-12-01", "2026-12-02", "2026-12-03"]);
  });

  it("starts alcohol, goals and saved foods empty", () => {
    const state = migrateV1([{ id: "a", name: "x", protein: 10, carbs: 0, fat: 0, date: "2026-12-06" }]);
    expect(state.days["2026-12-06"]?.alcohol).toBe(0);
    expect(state.goals).toEqual({ protein: 0, carbs: 0, fat: 0 });
    expect(state.saved).toEqual([]);
  });

  it("returns empty state for an empty array", () => {
    expect(migrateV1([])).toEqual(emptyState());
  });

  it.each([[null], [undefined], [42], ["nonsense"], [{}], [{ entries: [] }]])(
    "returns empty state for malformed input %s",
    (input) => expect(migrateV1(input)).toEqual(emptyState()),
  );

  it("skips entries with a missing or malformed date", () => {
    const state = migrateV1([
      { id: "a", name: "x", protein: 10, carbs: 0, fat: 0 },
      { id: "b", name: "y", protein: 10, carbs: 0, fat: 0, date: "06/12/2026" },
      { id: "c", name: "z", protein: 10, carbs: 0, fat: 0, date: "2026-12-06" },
    ]);
    expect(state.days).toEqual({ "2026-12-06": { protein: 10, carbs: 0, fat: 0, alcohol: 0 } });
  });

  it("skips non-object members", () => {
    const state = migrateV1([null, 7, "x", { id: "a", name: "y", protein: 5, carbs: 0, fat: 0, date: "2026-12-06" }]);
    expect(state.days["2026-12-06"]?.protein).toBe(5);
  });

  it("treats missing, negative and non-numeric macros as zero", () => {
    const state = migrateV1([
      { id: "a", name: "x", protein: -10, carbs: "abc", date: "2026-12-06" },
      { id: "b", name: "y", protein: 20, date: "2026-12-06" },
    ]);
    expect(state.days["2026-12-06"]).toEqual({ protein: 20, carbs: 0, fat: 0, alcohol: 0 });
  });
});

describe("coerceState", () => {
  it("round-trips a valid state", () => {
    const state = {
      version: 2,
      days: { "2026-12-06": { protein: 10, carbs: 20, fat: 5, alcohol: 14 } },
      saved: [{ id: "s1", name: "Eggs", protein: 12, carbs: 1, fat: 10, alcohol: 0 }],
      goals: { protein: 150, carbs: 200, fat: 60 },
    };
    expect(coerceState(state)).toEqual(state);
  });

  it.each([[null], [undefined], ["[]"], [7], [[]]])("returns empty state for %s", (input) =>
    expect(coerceState(input)).toEqual(emptyState()),
  );

  it("drops bad day keys and saved items without a name", () => {
    const state = coerceState({
      days: { "not-a-date": { protein: 10 }, "2026-12-06": { protein: 10 } },
      saved: [{ id: "a", name: "" }, null, { id: "b", name: "Rice", carbs: 45 }],
      goals: { protein: "abc", carbs: -5, fat: 60 },
    });
    expect(Object.keys(state.days)).toEqual(["2026-12-06"]);
    expect(state.saved).toEqual([{ id: "b", name: "Rice", protein: 0, carbs: 45, fat: 0, alcohol: 0 }]);
    expect(state.goals).toEqual({ protein: 0, carbs: 0, fat: 60 });
  });
});
