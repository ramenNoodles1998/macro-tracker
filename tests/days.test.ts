import {
  clampViewDay,
  dayEmptyText,
  dayLogHeading,
  dayShownText,
  dayTitle,
  isRealDay,
  removedDayEntryText,
  shiftDay,
  shortDate,
} from "../src/macros";

const TODAY = "2026-12-07"; // a Monday

describe("shiftDay", () => {
  it("steps across month and year ends", () => {
    expect(shiftDay("2026-12-01", -1)).toBe("2026-11-30");
    expect(shiftDay("2026-01-01", -1)).toBe("2025-12-31");
    expect(shiftDay("2026-12-31", 1)).toBe("2027-01-01");
  });

  it("handles leap days", () => {
    expect(shiftDay("2028-03-01", -1)).toBe("2028-02-29");
    expect(shiftDay("2027-03-01", -1)).toBe("2027-02-28");
  });

  it("walks a whole year one day at a time without skipping or repeating (DST-safe)", () => {
    let key = "2026-01-01";
    const seen = new Set<string>();
    for (let i = 0; i < 365; i++) {
      seen.add(key);
      key = shiftDay(key, 1);
    }
    expect(seen.size).toBe(365);
    expect(key).toBe("2027-01-01");
  });

  it("returns an invalid key unchanged", () => {
    expect(shiftDay("nope", -1)).toBe("nope");
    expect(shiftDay("2026-02-30", 1)).toBe("2026-02-30");
    expect(shiftDay(TODAY, Number.NaN)).toBe(TODAY);
  });
});

describe("isRealDay", () => {
  it("accepts real dates and rejects impossible or malformed ones", () => {
    expect(isRealDay("2028-02-29")).toBe(true);
    expect(isRealDay("2027-02-29")).toBe(false);
    expect(isRealDay("2026-13-01")).toBe(false);
    expect(isRealDay("2026-1-01")).toBe(false);
    expect(isRealDay("")).toBe(false);
  });
});

describe("clampViewDay", () => {
  it("keeps a past day", () => {
    expect(clampViewDay("2026-11-02", TODAY)).toBe("2026-11-02");
  });

  it("never goes past today", () => {
    expect(clampViewDay("2026-12-08", TODAY)).toBe(TODAY);
    expect(clampViewDay("2030-01-01", TODAY)).toBe(TODAY);
  });

  it("falls back to today for blank or broken input", () => {
    expect(clampViewDay("", TODAY)).toBe(TODAY);
    expect(clampViewDay("2026-02-31", TODAY)).toBe(TODAY);
  });
});

describe("day labels", () => {
  it("names today and yesterday, and dates everything older", () => {
    expect(dayTitle(TODAY, TODAY)).toBe("Today");
    expect(dayTitle("2026-12-06", TODAY)).toBe("Yesterday");
    expect(dayTitle("2026-12-03", TODAY)).toBe("Thu 3 Dec");
  });

  it("adds the year only when it differs", () => {
    expect(shortDate("2026-01-05", TODAY)).toBe("Mon 5 Jan");
    expect(shortDate("2025-12-31", TODAY)).toBe("Wed 31 Dec 2025");
  });

  it("labels the log and its empty state for the day shown", () => {
    expect(dayLogHeading(TODAY, TODAY)).toBe("Today's log");
    expect(dayLogHeading("2026-12-06", TODAY)).toBe("Yesterday's log");
    expect(dayLogHeading("2026-12-01", TODAY)).toBe("Log for Tue 1 Dec");
    expect(dayEmptyText(TODAY, TODAY)).toBe("No entries yet.");
    expect(dayEmptyText("2026-12-01", TODAY)).toBe("Nothing logged this day.");
  });

  it("announces the day landed on, with its total", () => {
    const day = { protein: 100, carbs: 200, fat: 50, alcohol: 0 };
    expect(dayShownText("2026-12-06", TODAY, day, 3)).toBe("Yesterday: 3 entries, 1650 kcal.");
    expect(dayShownText("2026-12-06", TODAY, day, 1)).toBe("Yesterday: 1 entry, 1650 kcal.");
    expect(dayShownText("2026-12-01", TODAY, { protein: 0, carbs: 0, fat: 0, alcohol: 0 }, 0)).toBe(
      "Tue 1 Dec: nothing logged.",
    );
  });

  it("says which day lost an entry", () => {
    const day = { protein: 10, carbs: 0, fat: 0, alcohol: 0 };
    expect(removedDayEntryText("Eggs", TODAY, TODAY, day)).toBe("Removed Eggs. Today 40 kcal.");
    expect(removedDayEntryText("Eggs", "2026-12-06", TODAY, day)).toBe("Removed Eggs. Yesterday 40 kcal.");
  });
});
