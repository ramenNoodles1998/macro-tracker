import {
  AMOUNT_KEYS,
  AMOUNT_LABELS,
  CALORIE_GOAL_ERROR,
  DEFAULT_GOAL_SHARES,
  GOAL_CALORIE_STEP,
  GOAL_GRAM_STEP,
  KCAL_PER_GRAM,
  MACRO_KEYS,
  MAX_GOAL_CALORIES,
  MAX_INPUT_GRAMS,
  STANDARD_DRINK_GRAMS,
  addItem,
  addedFoodText,
  addedAmountsText,
  addLogEntry,
  adjust,
  adjustedText,
  amountFieldError,
  amountsText,
  barLabel,
  builderEmptyText,
  calorieProgress,
  calories,
  coerceState,
  connectionNoticeText,
  dayDataFor,
  dayTotalsFor,
  deletedFoodText,
  emptyDay,
  emptyDayData,
  emptyState,
  formatGrams,
  formatLogTime,
  goalCalories,
  goalFieldError,
  goalShares,
  goalText,
  goalsSavedText,
  localDay,
  localISOTime,
  macroProgress,
  migrateV1,
  migrateV2,
  normalizeGoals,
  parseCalories,
  parseGrams,
  progressFor,
  reconnectButtonText,
  remainderText,
  removedEntryText,
  removeLogEntry,
  savedFoodText,
  setCalorieGoal,
  setDayData,
  setMacroGoal,
  setMacroGoalAnchored,
  splitCalories,
  stepCalorieGoal,
  stepCommand,
  stepMacroGoal,
  sumLog,
  type ConnectionState,
  type DayData,
  type DayTotals,
  type Goals,
  type LogEntry,
  type MacroShares,
} from "../src/macros";

const day = (o: Partial<DayTotals> = {}): DayTotals => ({ ...emptyDay(), ...o });

/** Goals shorthand: g(150, 200, 67) reads as protein / carbs / fat. */
const g = (protein: number, carbs: number, fat: number): Goals => ({ protein, carbs, fat });

/** Build a minimal LogEntry for test use. */
const logEntry = (o: Partial<LogEntry> & { id: string }): LogEntry => ({
  time: "2026-12-06T12:00:00",
  label: "Test",
  protein: 0,
  carbs: 0,
  fat: 0,
  alcohol: 0,
  ...o,
});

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

describe("sumLog", () => {
  it("returns emptyDay for an empty log", () => {
    expect(sumLog([])).toEqual(emptyDay());
  });

  it("returns the single entry's values as DayTotals", () => {
    const e = logEntry({ id: "a", protein: 30, carbs: 50, fat: 10, alcohol: 14 });
    expect(sumLog([e])).toEqual({ protein: 30, carbs: 50, fat: 10, alcohol: 14 });
  });

  it("sums multiple entries", () => {
    const entries = [
      logEntry({ id: "a", protein: 10, carbs: 20, fat: 5, alcohol: 0 }),
      logEntry({ id: "b", protein: 15, carbs: 30, fat: 8, alcohol: 7 }),
    ];
    expect(sumLog(entries)).toEqual({ protein: 25, carbs: 50, fat: 13, alcohol: 7 });
  });

  it("rounds to one decimal to avoid drift", () => {
    const entries = [
      logEntry({ id: "a", protein: 0.1 }),
      logEntry({ id: "b", protein: 0.2 }),
    ];
    expect(sumLog(entries).protein).toBe(0.3);
  });
});

describe("LogEntry CRUD", () => {
  it("dayDataFor returns emptyDayData for an unknown date", () => {
    expect(dayDataFor(emptyState(), "2026-12-06")).toEqual(emptyDayData());
  });

  it("dayDataFor returns the stored data for a known date", () => {
    const entry = logEntry({ id: "a", protein: 30 });
    const state = addLogEntry(emptyState(), "2026-12-06", entry);
    expect(dayDataFor(state, "2026-12-06").log).toHaveLength(1);
  });

  it("dayTotalsFor delegates to sumLog correctly", () => {
    const entry = logEntry({ id: "a", protein: 40, carbs: 55, fat: 12 });
    const state = addLogEntry(emptyState(), "2026-12-06", entry);
    expect(dayTotalsFor(state, "2026-12-06")).toEqual(day({ protein: 40, carbs: 55, fat: 12 }));
  });

  it("dayTotalsFor returns emptyDay for unknown date", () => {
    expect(dayTotalsFor(emptyState(), "2026-12-06")).toEqual(emptyDay());
  });

  it("addLogEntry is immutable and appends to the log", () => {
    const entryA = logEntry({ id: "a", protein: 10 });
    const entryB = logEntry({ id: "b", protein: 20 });
    const s1 = addLogEntry(emptyState(), "2026-12-06", entryA);
    const s2 = addLogEntry(s1, "2026-12-06", entryB);
    expect(s1.days["2026-12-06"]?.log).toHaveLength(1);
    expect(s2.days["2026-12-06"]?.log).toHaveLength(2);
    expect(s2.days["2026-12-06"]?.log[1]?.id).toBe("b");
  });

  it("addLogEntry puts the entry in the correct date bucket", () => {
    const entry = logEntry({ id: "a", protein: 10 });
    const state = addLogEntry(emptyState(), "2026-12-07", entry);
    expect(dayDataFor(state, "2026-12-06").log).toHaveLength(0);
    expect(dayDataFor(state, "2026-12-07").log).toHaveLength(1);
  });

  it("removeLogEntry is immutable and removes by id", () => {
    const entryA = logEntry({ id: "a", protein: 10 });
    const entryB = logEntry({ id: "b", protein: 20 });
    const s1 = addLogEntry(addLogEntry(emptyState(), "2026-12-06", entryA), "2026-12-06", entryB);
    const s2 = removeLogEntry(s1, "2026-12-06", "a");
    expect(s1.days["2026-12-06"]?.log).toHaveLength(2);
    expect(s2.days["2026-12-06"]?.log).toHaveLength(1);
    expect(s2.days["2026-12-06"]?.log[0]?.id).toBe("b");
  });

  it("removeLogEntry is a no-op for a missing id", () => {
    const entry = logEntry({ id: "a", protein: 10 });
    const s1 = addLogEntry(emptyState(), "2026-12-06", entry);
    const s2 = removeLogEntry(s1, "2026-12-06", "nonexistent");
    expect(s2.days["2026-12-06"]?.log).toHaveLength(1);
  });
});

describe("localISOTime and formatLogTime", () => {
  it("localISOTime formats as YYYY-MM-DDTHH:MM:SS", () => {
    expect(localISOTime(new Date(2026, 11, 6, 18, 30, 0))).toBe("2026-12-06T18:30:00");
  });

  it("localISOTime pads single-digit time parts", () => {
    expect(localISOTime(new Date(2026, 11, 6, 9, 5, 7))).toBe("2026-12-06T09:05:07");
  });

  it("formatLogTime 6:30 PM", () => {
    expect(formatLogTime("2026-12-06T18:30:00")).toBe("6:30 PM");
  });

  it("formatLogTime 12:00 AM midnight", () => {
    expect(formatLogTime("2026-12-06T00:00:00")).toBe("12:00 AM");
  });

  it("formatLogTime 12:00 PM noon", () => {
    expect(formatLogTime("2026-12-06T12:00:00")).toBe("12:00 PM");
  });

  it("formatLogTime 11:59 PM", () => {
    expect(formatLogTime("2026-12-06T23:59:00")).toBe("11:59 PM");
  });

  it("formatLogTime 1:05 AM pads minutes", () => {
    expect(formatLogTime("2026-12-06T01:05:00")).toBe("1:05 AM");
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
    const entry = logEntry({ id: "a", protein: 120, alcohol: 14 });
    const state = addLogEntry(emptyState(), yesterday, entry);

    expect(dayTotalsFor(state, today)).toEqual(emptyDay());
    expect(dayTotalsFor(state, yesterday)).toEqual(day({ protein: 120, alcohol: 14 }));
  });

  it("does not disturb other days when today changes", () => {
    const yesterday = "2026-12-05";
    const today = "2026-12-06";
    const eYest = logEntry({ id: "a", carbs: 200 });
    const eToday = logEntry({ id: "b", carbs: 50 });
    let state = addLogEntry(emptyState(), yesterday, eYest);
    state = addLogEntry(state, today, eToday);

    expect(dayTotalsFor(state, yesterday)).toEqual(day({ carbs: 200 }));
    expect(dayTotalsFor(state, today)).toEqual(day({ carbs: 50 }));
  });

  it("fills in missing fields for a day with partial log entries", () => {
    const entry = logEntry({ id: "a", protein: 10 });
    const state = addLogEntry(emptyState(), "2026-12-06", entry);
    expect(dayTotalsFor(state, "2026-12-06")).toEqual(day({ protein: 10 }));
  });

  it("puts a write on the day key read at write time, leaving the old day intact", () => {
    const before = localDay(new Date(2026, 11, 6, 23, 59, 59));
    const after = localDay(new Date(2026, 11, 7, 0, 0, 1));
    const eBefore = logEntry({ id: "x", protein: 120 });
    let state = addLogEntry(emptyState(), before, eBefore);

    // Simulate what commitAdd does: read the new day key (after midnight)
    const eAfter = logEntry({ id: "y", protein: 25 });
    state = addLogEntry(state, after, eAfter);

    expect(dayTotalsFor(state, after)).toEqual(day({ protein: 25 }));
    expect(dayTotalsFor(state, before)).toEqual(day({ protein: 120 }));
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
  it("folds v1 entries into per-day log entries (DayData shape)", () => {
    const v1 = [
      { id: "a", name: "Eggs", protein: 12, carbs: 1, fat: 10, date: "2026-12-06" },
      { id: "b", name: "Rice", protein: 4, carbs: 45, fat: 1, date: "2026-12-06" },
      { id: "c", name: "Steak", protein: 40, carbs: 0, fat: 20, date: "2026-12-05" },
    ];
    const state = migrateV1(v1);

    expect(state.version).toBe(3);
    // days now contain DayData with a log
    expect(dayTotalsFor(state, "2026-12-06")).toEqual({ protein: 16, carbs: 46, fat: 11, alcohol: 0 });
    expect(dayTotalsFor(state, "2026-12-05")).toEqual({ protein: 40, carbs: 0, fat: 20, alcohol: 0 });
  });

  it("stores each day as a single Earlier log entry", () => {
    const v1 = [
      { id: "a", name: "Eggs", protein: 12, carbs: 1, fat: 10, date: "2026-12-06" },
    ];
    const state = migrateV1(v1);
    const data = dayDataFor(state, "2026-12-06");
    expect(data.log).toHaveLength(1);
    expect(data.log[0]?.label).toBe("Earlier");
    expect(data.log[0]?.id).toBe("earlier-2026-12-06");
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
    expect(dayTotalsFor(state, "2026-12-06").alcohol).toBe(0);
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
    expect(Object.keys(state.days)).toEqual(["2026-12-06"]);
    expect(dayTotalsFor(state, "2026-12-06")).toEqual({ protein: 10, carbs: 0, fat: 0, alcohol: 0 });
  });

  it("skips non-object members", () => {
    const state = migrateV1([null, 7, "x", { id: "a", name: "y", protein: 5, carbs: 0, fat: 0, date: "2026-12-06" }]);
    expect(dayTotalsFor(state, "2026-12-06").protein).toBe(5);
  });

  it("treats missing, negative and non-numeric macros as zero", () => {
    const state = migrateV1([
      { id: "a", name: "x", protein: -10, carbs: "abc", date: "2026-12-06" },
      { id: "b", name: "y", protein: 20, date: "2026-12-06" },
    ]);
    expect(dayTotalsFor(state, "2026-12-06")).toEqual({ protein: 20, carbs: 0, fat: 0, alcohol: 0 });
  });
});

describe("migrateV2", () => {
  it("converts a v2 day (plain DayTotals) into a single Earlier log entry", () => {
    const v2 = {
      version: 2,
      days: { "2026-12-06": { protein: 112, carbs: 180, fat: 61, alcohol: 0 } },
      saved: [],
      goals: { protein: 150, carbs: 200, fat: 55 },
    };
    const state = migrateV2(v2);
    expect(state.version).toBe(3);
    const data = dayDataFor(state, "2026-12-06");
    expect(data.log).toHaveLength(1);
    expect(data.log[0]?.label).toBe("Earlier");
    expect(data.log[0]?.protein).toBe(112);
    expect(data.log[0]?.id).toBe("earlier-2026-12-06");
    // Goals and saved carry over
    expect(state.goals).toEqual({ protein: 150, carbs: 200, fat: 55 });
  });

  it("skips all-zero days", () => {
    const v2 = {
      version: 2,
      days: { "2026-12-06": { protein: 0, carbs: 0, fat: 0, alcohol: 0 } },
      saved: [],
      goals: { protein: 0, carbs: 0, fat: 0 },
    };
    const state = migrateV2(v2);
    expect(Object.keys(state.days)).toHaveLength(0);
  });

  it("handles multiple days", () => {
    const v2 = {
      version: 2,
      days: {
        "2026-12-05": { protein: 40, carbs: 0, fat: 20, alcohol: 0 },
        "2026-12-06": { protein: 16, carbs: 46, fat: 11, alcohol: 0 },
      },
      saved: [],
      goals: { protein: 0, carbs: 0, fat: 0 },
    };
    const state = migrateV2(v2);
    expect(Object.keys(state.days).sort()).toEqual(["2026-12-05", "2026-12-06"]);
    expect(dayTotalsFor(state, "2026-12-05")).toEqual({ protein: 40, carbs: 0, fat: 20, alcohol: 0 });
  });

  it("returns emptyState for non-object input", () => {
    expect(migrateV2(null)).toEqual(emptyState());
    expect(migrateV2([])).toEqual(emptyState());
    expect(migrateV2("bad")).toEqual(emptyState());
  });

  it("drops bad day keys", () => {
    const v2 = {
      days: { "not-a-date": { protein: 10, carbs: 0, fat: 0, alcohol: 0 } },
      saved: [],
      goals: { protein: 0, carbs: 0, fat: 0 },
    };
    expect(Object.keys(migrateV2(v2).days)).toHaveLength(0);
  });

  it("copies saved items", () => {
    const v2 = {
      version: 2,
      days: {},
      saved: [{ id: "s1", name: "Chicken", protein: 40, carbs: 0, fat: 5, alcohol: 0 }],
      goals: { protein: 0, carbs: 0, fat: 0 },
    };
    const state = migrateV2(v2);
    expect(state.saved).toHaveLength(1);
    expect(state.saved[0]?.name).toBe("Chicken");
  });
});

describe("coerceState", () => {
  it("round-trips a valid v3 state", () => {
    const state = {
      version: 3,
      days: {
        "2026-12-06": {
          log: [{ id: "a", time: "2026-12-06T12:00:00", label: "Eggs", protein: 10, carbs: 20, fat: 5, alcohol: 0 }],
        },
      },
      saved: [{ id: "s1", name: "Eggs", protein: 12, carbs: 1, fat: 10, alcohol: 0 }],
      goals: { protein: 150, carbs: 200, fat: 60 },
    };
    const coerced = coerceState(state);
    expect(dayTotalsFor(coerced, "2026-12-06")).toEqual({ protein: 10, carbs: 20, fat: 5, alcohol: 0 });
    expect(coerced.saved).toHaveLength(1);
    expect(coerced.goals).toEqual({ protein: 150, carbs: 200, fat: 60 });
  });

  it.each([[null], [undefined], ["[]"], [7], [[]]])("returns empty state for %s", (input) =>
    expect(coerceState(input)).toEqual(emptyState()),
  );

  it("drops bad day keys", () => {
    const state = coerceState({
      days: { "not-a-date": { log: [] }, "2026-12-06": { log: [] } },
      saved: [],
      goals: { protein: 0, carbs: 0, fat: 0 },
    });
    expect(Object.keys(state.days)).toEqual(["2026-12-06"]);
  });

  it("drops saved items without a name", () => {
    const state = coerceState({
      days: {},
      saved: [{ id: "a", name: "" }, null, { id: "b", name: "Rice", carbs: 45 }],
      goals: { protein: "abc", carbs: -5, fat: 60 },
    });
    expect(state.saved).toEqual([{ id: "b", name: "Rice", protein: 0, carbs: 45, fat: 0, alcohol: 0 }]);
    expect(state.goals).toEqual({ protein: 0, carbs: 0, fat: 60 });
  });

  it("drops log entries without an id", () => {
    const state = coerceState({
      days: {
        "2026-12-06": {
          log: [
            { id: "", time: "2026-12-06T12:00:00", label: "Bad", protein: 10, carbs: 0, fat: 0, alcohol: 0 },
            { id: "good", time: "2026-12-06T13:00:00", label: "Good", protein: 20, carbs: 0, fat: 0, alcohol: 0 },
          ],
        },
      },
      saved: [],
      goals: { protein: 0, carbs: 0, fat: 0 },
    });
    expect(dayDataFor(state, "2026-12-06").log).toHaveLength(1);
    expect(dayTotalsFor(state, "2026-12-06").protein).toBe(20);
  });
});

/* ---------------------------------------------------------------------------
 * Linked goals. The worked examples E1-E9 from the plan are reproduced verbatim:
 * every expectation below was computed from the algorithm by hand first.
 * ------------------------------------------------------------------------ */

describe("goal constants", () => {
  it("defaults to a 30/40/30 split that sums to 1", () => {
    expect(DEFAULT_GOAL_SHARES).toEqual({ protein: 0.3, carbs: 0.4, fat: 0.3 });
    const sum = DEFAULT_GOAL_SHARES.protein + DEFAULT_GOAL_SHARES.carbs + DEFAULT_GOAL_SHARES.fat;
    expect(sum).toBeCloseTo(1, 10);
  });

  it("caps calories where the gram cap would bite, so the two clamps never fight", () => {
    expect(MAX_GOAL_CALORIES / KCAL_PER_GRAM.carbs).toBe(MAX_INPUT_GRAMS);
  });

  it("steps by 5 g and 50 kcal", () => {
    expect(GOAL_GRAM_STEP).toBe(5);
    expect(GOAL_CALORIE_STEP).toBe(50);
  });
});

describe("goalCalories", () => {
  it("is always 4p + 4c + 9f", () => {
    expect(goalCalories(g(150, 200, 67))).toBe(2003);
  });

  it("is 0 when nothing is set", () => {
    expect(goalCalories(g(0, 0, 0))).toBe(0);
  });

  it("treats a negative or non-finite stored goal as 0", () => {
    expect(goalCalories(g(-5, 200, 0))).toBe(800);
    expect(goalCalories(g(Number.NaN, 0, 0))).toBe(0);
  });

  it("never counts alcohol: a day full of it does not move the goal", () => {
    const goals = g(0, 0, 0);
    expect(goalCalories(goals)).toBe(0);
    expect(calories(day({ alcohol: 100 }))).toBe(700);
  });
});

describe("normalizeGoals", () => {
  it("rounds to whole grams so 4p + 4c + 9f is always an integer", () => {
    expect(normalizeGoals(g(150.4, 200.5, 66.6))).toEqual(g(150, 201, 67));
    expect(Number.isInteger(goalCalories(normalizeGoals(g(150.4, 200.5, 66.6))))).toBe(true);
  });

  it("floors at 0 and caps at the per-field gram ceiling", () => {
    expect(normalizeGoals(g(-40, 5000, Number.NaN))).toEqual(g(0, MAX_INPUT_GRAMS, 0));
  });
});

describe("goalShares", () => {
  it("splits by each macro's share of goal calories", () => {
    const shares = goalShares(g(150, 200, 67));
    expect(shares.protein).toBeCloseTo(600 / 2003, 6);
    expect(shares.carbs).toBeCloseTo(800 / 2003, 6);
    expect(shares.fat).toBeCloseTo(603 / 2003, 6);
    expect(shares.protein + shares.carbs + shares.fat).toBeCloseTo(1, 10);
  });

  it("falls back to the default ratio when the goals imply no calories", () => {
    expect(goalShares(g(0, 0, 0))).toEqual({ protein: 0.3, carbs: 0.4, fat: 0.3 });
  });

  it("gives a macro at 0 a share of 0", () => {
    const shares = goalShares(g(0, 200, 60));
    expect(shares.protein).toBe(0);
    expect(shares.carbs).toBeCloseTo(0.5970149, 6);
    expect(shares.fat).toBeCloseTo(0.4029851, 6);
  });
});

describe("splitCalories", () => {
  it("E1: 2000 kcal on the default ratio is 150 / 200 / 67", () => {
    expect(splitCalories(DEFAULT_GOAL_SHARES, 2000)).toEqual(g(150, 200, 67));
  });

  it("E5: a negative share clamps to 0 and the others absorb it", () => {
    expect(splitCalories({ protein: -0.5, carbs: 0.3, fat: 0.2 }, 1000)).toEqual(g(0, 150, 44));
    expect(goalCalories(splitCalories({ protein: -0.5, carbs: 0.3, fat: 0.2 }, 1000))).toBe(996);
  });

  it("E6: every share clamped away falls back to 30/40/30", () => {
    const want = g(135, 180, 60);
    expect(splitCalories({ protein: 0, carbs: 0, fat: 0 }, 1800)).toEqual(want);
    expect(splitCalories({ protein: -1, carbs: -1, fat: -1 }, 1800)).toEqual(want);
    expect(
      splitCalories({ protein: Number.NaN, carbs: Number.NaN, fat: Number.NaN }, 1800),
    ).toEqual(want);
    expect(goalCalories(want)).toBe(1800);
  });

  it("a target of 0 clears every macro, leaving no leftover gram", () => {
    expect(splitCalories(goalShares(g(150, 200, 67)), 0)).toEqual(g(0, 0, 0));
  });

  it.each([-500, Number.NaN, Number.POSITIVE_INFINITY])("clamps a target of %s to 0", (target) => {
    expect(splitCalories(DEFAULT_GOAL_SHARES, target)).toEqual(g(0, 0, 0));
  });

  it("treats an absurd target as the cap and never exceeds the gram ceiling", () => {
    const capped = splitCalories(DEFAULT_GOAL_SHARES, 99_999);
    expect(capped).toEqual(splitCalories(DEFAULT_GOAL_SHARES, MAX_GOAL_CALORIES));
    for (const value of [capped.protein, capped.carbs, capped.fat]) {
      expect(value).toBeLessThanOrEqual(MAX_INPUT_GRAMS);
    }
  });

  it("normalises shares that do not sum to 1", () => {
    expect(splitCalories({ protein: 3, carbs: 4, fat: 3 }, 2000)).toEqual(
      splitCalories(DEFAULT_GOAL_SHARES, 2000),
    );
  });

  it("does not mutate the shares it is given", () => {
    const shares: MacroShares = { protein: 0.3, carbs: 0.4, fat: 0.3 };
    splitCalories(shares, 2000);
    expect(shares).toEqual({ protein: 0.3, carbs: 0.4, fat: 0.3 });
  });
});

describe("setCalorieGoal", () => {
  it("E1: from all zeros it uses the default ratio and reports the rounded total", () => {
    const next = setCalorieGoal(g(0, 0, 0), 2000);
    expect(next).toEqual(g(150, 200, 67));
    // Typed 2000, shown 2003: whole-gram rounding, and the four numbers agree with each other.
    expect(goalCalories(next)).toBe(2003);
  });

  it("E2: raising the target preserves the macro ratio", () => {
    const next = setCalorieGoal(g(150, 200, 67), 2500);
    expect(next).toEqual(g(187, 250, 84));
    expect(goalCalories(next)).toBe(2504);
    // The ratio is preserved to within whole-gram rounding: 748/2504 = 29.87 % against
    // the old 600/2003 = 29.96 %.
    expect(Math.abs((next.protein * 4) / goalCalories(next) - 600 / 2003)).toBeLessThan(0.002);
  });

  it("E3: lowering the target can land exactly on it", () => {
    const next = setCalorieGoal(g(187, 250, 84), 1200);
    expect(next).toEqual(g(90, 120, 40));
    expect(goalCalories(next)).toBe(1200);
  });

  it("E4: a macro already at 0 stays at 0 and the others take the whole target", () => {
    const next = setCalorieGoal(g(0, 200, 60), 2000);
    expect(next).toEqual(g(0, 299, 90));
    expect(goalCalories(next)).toBe(2006);
  });

  it("E9: a target of 0 turns every goal off", () => {
    expect(setCalorieGoal(g(150, 200, 67), 0)).toEqual(g(0, 0, 0));
    expect(goalCalories(setCalorieGoal(g(150, 200, 67), 0))).toBe(0);
  });

  it.each([0, 1, 7, 50, 999, 2000, 2003, 8000])(
    "holds the invariants at a target of %i kcal",
    (target) => {
      for (const start of [g(0, 0, 0), g(150, 200, 67), g(0, 200, 60), g(1, 1, 1)]) {
        const next = setCalorieGoal(start, target);
        for (const value of [next.protein, next.carbs, next.fat]) {
          expect(value).toBeGreaterThanOrEqual(0);
          expect(Number.isInteger(value)).toBe(true);
        }
        // Three half-gram roundings are worth 8.5 kcal, so 11 is a safe bound.
        expect(Math.abs(goalCalories(next) - target)).toBeLessThanOrEqual(11);
      }
    },
  );

  it("does not mutate the goals it is given", () => {
    const start = g(150, 200, 67);
    setCalorieGoal(start, 2500);
    expect(start).toEqual(g(150, 200, 67));
  });
});

describe("setMacroGoal", () => {
  it("rounds the new value to whole grams", () => {
    expect(setMacroGoal(g(0, 0, 0), "protein", 150.6).protein).toBe(151);
  });

  it("clamps at 0 and leaves the other macros alone", () => {
    expect(setMacroGoal(g(150, 200, 67), "protein", -40)).toEqual(g(0, 200, 67));
  });

  it("clamps at the per-field gram ceiling", () => {
    expect(setMacroGoal(g(150, 200, 67), "carbs", 5000).carbs).toBe(MAX_INPUT_GRAMS);
  });

  it("normalises the untouched macros too, so a legacy fractional goal is cleaned up", () => {
    expect(setMacroGoal(g(150.4, 200.5, 67), "fat", 70)).toEqual(g(150, 201, 70));
  });

  it("recomputes the calorie goal from the result", () => {
    expect(goalCalories(setMacroGoal(g(150, 200, 67), "protein", 187))).toBe(2151);
  });

  it("E9: setting one macro to 0 leaves the others and their calories", () => {
    const next = setMacroGoal(g(150, 200, 67), "carbs", 0);
    expect(next).toEqual(g(150, 0, 67));
    expect(goalCalories(next)).toBe(1203);
  });

  it("does not mutate the goals it is given", () => {
    const start = g(150, 200, 67);
    setMacroGoal(start, "protein", 10);
    expect(start).toEqual(g(150, 200, 67));
  });
});

describe("setMacroGoalAnchored", () => {
  it("keeps the calorie goal fixed when editing protein up", () => {
    // Start: p=150, c=200, f=67 → 2003 kcal
    // Edit protein to 200 (800 kcal). Remaining: 1203 kcal for carbs+fat.
    const start = g(150, 200, 67);
    const result = setMacroGoalAnchored(start, "protein", 200);
    expect(result.protein).toBe(200);
    // Other two absorb remaining proportionally
    expect(result.carbs).toBeGreaterThanOrEqual(0);
    expect(result.fat).toBeGreaterThanOrEqual(0);
    // Calorie total should be close to original 2003
    const drift = Math.abs(goalCalories(result) - goalCalories(start));
    expect(drift).toBeLessThanOrEqual(11);
    // Input not mutated
    expect(start).toEqual(g(150, 200, 67));
  });

  it("keeps the calorie goal fixed when editing carbs down", () => {
    const start = g(150, 200, 67);
    const result = setMacroGoalAnchored(start, "carbs", 100);
    expect(result.carbs).toBe(100);
    expect(result.protein).toBeGreaterThan(150); // protein grows to absorb freed kcal
    const drift = Math.abs(goalCalories(result) - goalCalories(start));
    expect(drift).toBeLessThanOrEqual(11);
  });

  it("sets edited macro to 0, others absorb the full calorie target", () => {
    const start = g(150, 200, 67);
    const result = setMacroGoalAnchored(start, "protein", 0);
    expect(result.protein).toBe(0);
    // carbs and fat should absorb the original calorie total
    const drift = Math.abs(goalCalories(result) - goalCalories(start));
    expect(drift).toBeLessThanOrEqual(11);
  });

  it("caps the edited macro when both others are 0 and calorie goal is set", () => {
    // start: protein=150, carbs=0, fat=0 → 600 kcal
    // Try to set protein to 300 (1200 kcal) → exceeds 600, should cap at floor(600/4) = 150
    const start = g(150, 0, 0);
    const result = setMacroGoalAnchored(start, "protein", 300);
    expect(result.protein).toBe(150); // capped at 150 = floor(600/4)
    expect(result.carbs).toBe(0);
    expect(result.fat).toBe(0);
  });

  it("when targetKcal is 0, behaves like setMacroGoal (no anchoring)", () => {
    const start = g(0, 0, 0);
    const result = setMacroGoalAnchored(start, "protein", 150);
    expect(result.protein).toBe(150);
    // No anchoring possible when calorie goal is 0
    expect(result.carbs).toBe(0);
    expect(result.fat).toBe(0);
  });

  it("when both others are 0 and remainingKcal > 0, splits 50/50 in calories", () => {
    // Start: protein=0, carbs=0, fat=100 → 900 kcal (fat only)
    // Set fat to 50 (450 kcal). Remaining: 450 kcal for protein and carbs.
    // Both others are 0, so split 50/50: 225 kcal each → protein = round(225/4) = 56, carbs = round(225/4) = 56
    const start = g(0, 0, 100);
    const result = setMacroGoalAnchored(start, "fat", 50);
    expect(result.fat).toBe(50);
    expect(result.protein).toBeGreaterThan(0);
    expect(result.carbs).toBeGreaterThan(0);
    const drift = Math.abs(goalCalories(result) - goalCalories(start));
    expect(drift).toBeLessThanOrEqual(11);
  });

  it("all values are non-negative whole grams", () => {
    const cases: [Goals, "protein" | "carbs" | "fat", number][] = [
      [g(150, 200, 67), "protein", 200],
      [g(150, 200, 67), "carbs", 50],
      [g(150, 200, 67), "fat", 100],
      [g(0, 0, 0), "protein", 100],
      [g(150, 0, 0), "protein", 300],
    ];
    for (const [goals, key, grams] of cases) {
      const result = setMacroGoalAnchored(goals, key, grams);
      for (const v of [result.protein, result.carbs, result.fat]) {
        expect(v).toBeGreaterThanOrEqual(0);
        expect(Number.isInteger(v)).toBe(true);
      }
    }
  });

  it("does not mutate the goals it is given", () => {
    const start = g(150, 200, 67);
    setMacroGoalAnchored(start, "protein", 200);
    expect(start).toEqual(g(150, 200, 67));
  });
});

describe("stepMacroGoal", () => {
  it("E8: a step never goes below 0 and never spills onto the others", () => {
    const next = stepMacroGoal(g(3, 200, 60), "protein", -1);
    expect(next).toEqual(g(0, 200, 60));
    expect(goalCalories(next)).toBe(1340);
  });

  it("adds exactly 5 g", () => {
    expect(stepMacroGoal(g(150, 200, 67), "carbs", 1).carbs).toBe(205);
  });

  it("does not snap to a multiple of 5", () => {
    expect(stepMacroGoal(g(152, 0, 0), "protein", 1).protein).toBe(157);
  });
});

describe("stepCalorieGoal", () => {
  it("E7: a +50 tap can deliver +54 once the grams are rounded", () => {
    const next = stepCalorieGoal(g(150, 200, 67), 1);
    expect(next).toEqual(g(154, 205, 69));
    expect(goalCalories(next)).toBe(2057);
  });

  it("cannot be stepped below zero", () => {
    expect(stepCalorieGoal(g(0, 0, 0), -1)).toEqual(g(0, 0, 0));
  });

  it("steps up from nothing using the default ratio", () => {
    const next = stepCalorieGoal(g(0, 0, 0), 1);
    expect(next).toEqual(g(4, 5, 2));
    expect(goalCalories(next)).toBe(54);
  });
});

describe("parseCalories", () => {
  it.each([
    ["", null],
    ["   ", null],
    ["-1", null],
    ["abc", null],
    ["8001", null],
    ["0", 0],
    ["2000", 2000],
    ["2000.6", 2001],
    ["8000", 8000],
  ])("%s -> %s", (raw, want) => expect(parseCalories(raw)).toBe(want));
});

describe("calorieProgress", () => {
  it("measures today's kcal against the derived goal", () => {
    const p = calorieProgress(day({ protein: 112, carbs: 180, fat: 61 }), g(150, 200, 55));
    expect(p).toEqual({
      consumed: 1717,
      goal: 1895,
      hasGoal: true,
      remaining: 178,
      over: 0,
      percent: 91,
    });
  });

  it("counts alcohol in what was consumed, though never in the goal", () => {
    expect(calorieProgress(day({ alcohol: 100 }), g(150, 200, 55)).consumed).toBe(700);
  });

  it("reports no goal when all three macro goals are 0", () => {
    const p = calorieProgress(day({ protein: 50 }), g(0, 0, 0));
    expect(p.hasGoal).toBe(false);
    expect(p.remaining).toBe(0);
    expect(p.over).toBe(0);
    expect(p.percent).toBe(0);
  });

  it("caps the bar at 100 % while still reporting the whole overage", () => {
    const p = calorieProgress(day({ protein: 300, carbs: 300, fat: 100 }), g(150, 200, 55));
    expect(p.consumed).toBe(3300);
    expect(p.over).toBe(1405);
    expect(p.percent).toBe(100);
  });
});

describe("goalText and remainderText with a unit", () => {
  it("labels calories", () => {
    expect(goalText(progressFor(1717, 2003), "kcal")).toBe("1717 / 2003 kcal");
    expect(goalText(progressFor(1717, 0), "kcal")).toBe("1717 kcal · no goal set");
    expect(remainderText(progressFor(1717, 2003), "kcal")).toBe("286 kcal left");
    expect(remainderText(progressFor(2100, 2003), "kcal")).toBe("97 kcal over");
  });

  it("still defaults to grams", () => {
    expect(goalText(progressFor(120, 150))).toBe("120 / 150 g");
    expect(remainderText(progressFor(120, 150))).toBe("30 g left");
  });
});

describe("barLabel", () => {
  it("reads out the numbers, not a percentage", () => {
    expect(barLabel("Protein", progressFor(120, 160))).toBe("Protein 120 of 160 g, 40 g left");
  });

  it("says over, so the hatch and the colour are never the only signal", () => {
    expect(barLabel("Fat", progressFor(61, 55))).toBe("Fat 61 of 55 g, 6 g over");
  });

  it("says when the goal is met", () => {
    expect(barLabel("Carbs", progressFor(200, 200))).toBe("Carbs 200 of 200 g, goal met");
  });

  it("says when no goal is set", () => {
    expect(barLabel("Protein", progressFor(112, 0))).toBe("Protein 112 g, no goal set");
  });

  it("takes a unit for the calorie bar", () => {
    expect(barLabel("Calories", progressFor(1717, 2003), "kcal")).toBe(
      "Calories 1717 of 2003 kcal, 286 kcal left",
    );
  });

  it("keeps a one-decimal total short", () => {
    expect(barLabel("Fat", progressFor(12.3, 55))).toBe("Fat 12.3 of 55 g, 42.7 g left");
  });
});

/*
 * The region above the calorie cap. Each gram field accepts up to MAX_INPUT_GRAMS, so
 * three macro goals can imply far more than MAX_GOAL_CALORIES while splitCalories
 * clamps its target to it. Stepping up used to snap the total down to the cap, so "+"
 * lowered the goal from every state above 8000 kcal.
 */
describe("stepCalorieGoal above the calorie cap", () => {
  const over = g(300, 1200, 300);

  it("the state is reachable: 8700 kcal from three in-range gram fields", () => {
    expect(goalCalories(over)).toBe(8700);
    for (const value of [over.protein, over.carbs, over.fat]) {
      expect(value).toBeLessThanOrEqual(MAX_INPUT_GRAMS);
    }
    expect(goalCalories(over)).toBeGreaterThan(MAX_GOAL_CALORIES);
  });

  it('"+" is a no-op above the cap instead of dropping the goal by 700 kcal', () => {
    const next = stepCalorieGoal(over, 1);
    expect(next).toBe(over);
    expect(next).toEqual(g(300, 1200, 300));
    expect(goalCalories(next)).toBe(8700);
  });

  it('"-" still subtracts, stepping down from the capped total', () => {
    const next = stepCalorieGoal(over, -1);
    expect(next).toEqual(g(274, 1097, 274));
    expect(goalCalories(next)).toBe(MAX_GOAL_CALORIES - GOAL_CALORIE_STEP);
  });

  it('"+" is a no-op at exactly the cap, while "-" moves off it', () => {
    const atCap = g(2000, 0, 0);
    expect(goalCalories(atCap)).toBe(MAX_GOAL_CALORIES);
    expect(stepCalorieGoal(atCap, 1)).toBe(atCap);
    expect(goalCalories(stepCalorieGoal(atCap, -1))).toBeLessThan(MAX_GOAL_CALORIES);
  });

  it('"+" never lowers the goal and "-" never raises it, from any reachable state', () => {
    const states = [
      g(0, 0, 0),
      g(1, 1, 1),
      g(150, 200, 67),
      g(0, 200, 60),
      g(1990, 0, 0),
      g(2000, 0, 0),
      g(0, 0, 889),
      g(300, 1200, 300),
      g(2000, 2000, 2000),
    ];
    for (const start of states) {
      const before = goalCalories(start);
      expect(goalCalories(stepCalorieGoal(start, 1))).toBeGreaterThanOrEqual(before);
      expect(goalCalories(stepCalorieGoal(start, -1))).toBeLessThanOrEqual(before);
    }
  });
});

/*
 * Per-page confirmations. Today's numbers are painted on the Today page, which is
 * display:none while Add, Foods or Goals is open, so these sentences are the only
 * feedback those pages have for a successful action.
 */
describe("confirmation copy", () => {
  it("lists the three macros, in order", () => {
    expect(amountsText(day({ protein: 40, carbs: 55, fat: 12 }))).toBe(
      "40 g protein, 55 g carbs, 12 g fat",
    );
  });

  it("mentions alcohol only when there is some", () => {
    expect(amountsText(day({ protein: 40, alcohol: 14 }))).toBe(
      "40 g protein, 0 g carbs, 0 g fat, 14 g alcohol",
    );
  });

  it("keeps a one-decimal gram short", () => {
    expect(amountsText(day({ protein: 12.3 }))).toBe("12.3 g protein, 0 g carbs, 0 g fat");
  });

  it("names the food that was added and today's new kcal", () => {
    const item = { id: "1", name: "Chicken bowl", protein: 40, carbs: 55, fat: 12, alcohol: 0 };
    expect(addedFoodText(item, day({ protein: 40, carbs: 55, fat: 12 }))).toBe(
      "Added Chicken bowl: 40 g protein, 55 g carbs, 12 g fat. Today 488 kcal.",
    );
  });

  it("confirms a saved food and a deleted one", () => {
    expect(savedFoodText("Oats")).toBe("Saved Oats.");
    expect(deletedFoodText("Oats")).toBe("Deleted Oats. Today's numbers are unchanged.");
  });

  it("reads back the number that an Add-page tap changed", () => {
    expect(adjustedText("protein", day({ protein: 25 }))).toBe("Protein 25 g today. 100 kcal.");
    expect(adjustedText("alcohol", day({ alcohol: 14 }))).toBe("Alcohol 14 g today. 98 kcal.");
  });

  it("reads back all four linked goal numbers", () => {
    expect(goalsSavedText(g(150, 200, 67))).toBe(
      "Goals saved: 2003 kcal, 150 g protein, 200 g carbs, 67 g fat.",
    );
  });

  it("never mentions an alcohol goal, because there is none", () => {
    expect(goalsSavedText(g(150, 200, 67))).not.toContain("alcohol");
  });

  it("addedAmountsText shows only non-zero macros and always shows kcal", () => {
    const entry = logEntry({ id: "a", protein: 40, carbs: 55, fat: 12 });
    const d = day({ protein: 40, carbs: 55, fat: 12 });
    expect(addedAmountsText(entry, d)).toContain("488 kcal");
    expect(addedAmountsText(entry, d)).toContain("P 40 g");
    expect(addedAmountsText(entry, d)).not.toContain("A ");
  });

  it("addedAmountsText with all macros", () => {
    const entry = logEntry({ id: "a", protein: 10, carbs: 20, fat: 5, alcohol: 14 });
    const d = day({ protein: 10, carbs: 20, fat: 5, alcohol: 14 });
    const text = addedAmountsText(entry, d);
    expect(text).toContain("A 14 g");
    expect(text).toContain("kcal");
  });

  it("removedEntryText shows label and today's new kcal", () => {
    const d = day({ protein: 40, carbs: 55, fat: 12 });
    expect(removedEntryText("Chicken bowl", d)).toBe("Removed Chicken bowl. Today 488 kcal.");
  });
});

/*
 * The connection notice is one strip over all four pages, so its four sentences are the
 * whole vocabulary of the feature. They are pure functions here precisely so they can be
 * checked in node: vitest has no DOM, and the strip itself lives in index.html.
 */
describe("connection notice copy", () => {
  const STATES: ConnectionState[] = ["offline", "checking", "failed", "restored"];

  it.each([
    ["offline", "No connection. Entries still save on this phone."],
    ["checking", "Checking for a connection…"],
    ["failed", "Still no connection. Entries still save on this phone."],
    ["restored", "Back online."],
  ] as [ConnectionState, string][])("says exactly one line for %s", (state, text) => {
    expect(connectionNoticeText(state)).toBe(text);
  });

  it("promises nothing is lost in both of the states that mean no connection", () => {
    expect(connectionNoticeText("offline")).toContain("still save on this phone");
    expect(connectionNoticeText("failed")).toContain("still save on this phone");
  });

  it("never tells the user to reload, because reconnecting needs no reload", () => {
    expect(connectionNoticeText("restored")).not.toMatch(/reload|refresh/i);
  });

  it.each(STATES)("gives %s a trimmed sentence that ends in a full stop or ellipsis", (state) => {
    const text = connectionNoticeText(state);
    expect(text.length).toBeGreaterThan(0);
    expect(text).toBe(text.trim());
    expect(/[.…]$/.test(text)).toBe(true);
  });

  it.each(STATES)("keeps %s short enough for two lines in the strip", (state) => {
    // The text column is about 193px at 375px once the fixed-width button is taken off,
    // which is 28 characters a line at 0.85rem. Three lines would make the strip 82px.
    expect(connectionNoticeText(state).length).toBeLessThanOrEqual(56);
  });

  it("labels the button by whether a check is running", () => {
    expect(reconnectButtonText(false)).toBe("Reconnect");
    expect(reconnectButtonText(true)).toBe("Checking…");
  });

  it("is pure: the same state gives the same sentence every time", () => {
    expect(connectionNoticeText("offline")).toBe(connectionNoticeText("offline"));
    expect(reconnectButtonText(true)).toBe(reconnectButtonText(true));
  });
});

describe("rejected-field copy", () => {
  it.each(AMOUNT_KEYS)("names the %s field the way its label names it", (key) => {
    const text = amountFieldError(key);
    expect(text.startsWith(AMOUNT_LABELS[key])).toBe(true);
    expect(text).toBe(`${AMOUNT_LABELS[key]} must be grams between 0 and 2000.`);
    // The raw state key is lowercase; the sentence must not start with it.
    expect(text.startsWith(key)).toBe(false);
  });

  it.each(MACRO_KEYS)("names the %s goal field the same way", (key) => {
    expect(goalFieldError(key)).toBe(`${AMOUNT_LABELS[key]} goal must be grams between 0 and 2000.`);
  });

  it("states the calorie goal's real bounds", () => {
    expect(CALORIE_GOAL_ERROR).toBe("Calorie goal must be a whole number between 0 and 8000.");
    expect(CALORIE_GOAL_ERROR).toContain(String(MAX_GOAL_CALORIES));
  });
});

describe("meal builder empty state", () => {
  it.each([
    [0, "", "Save a few foods first, then group them here."],
    [0, "egg", "Save a few foods first, then group them here."],
    [3, "", "Save a few foods first, then group them here."],
    [3, "egg", "No foods match."],
    [3, "   ", "Save a few foods first, then group them here."],
  ] as [number, string, string][])(
    "with %i saved foods and query %j says the right thing",
    (savedCount, query, expected) => {
      expect(builderEmptyText(savedCount, query)).toBe(expected);
    },
  );
});
