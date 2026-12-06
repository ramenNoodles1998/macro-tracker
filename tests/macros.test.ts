import { calories, parseGrams, totalsFor, type Entry } from "../src/macros";

const e = (o: Partial<Entry>): Entry => ({ id: "1", name: "x", protein: 0, carbs: 0, fat: 0, date: "2026-12-06", ...o });

describe("calories", () => {
  it("uses 4/4/9", () => expect(calories({ protein: 10, carbs: 10, fat: 10 })).toBe(170));
});

describe("totalsFor", () => {
  it("sums only the given date", () => {
    const t = totalsFor([e({ protein: 20 }), e({ protein: 5, date: "2026-12-05" })], "2026-12-06");
    expect(t).toEqual({ protein: 20, carbs: 0, fat: 0, calories: 80 });
  });
});

describe("parseGrams", () => {
  it.each([["", null], ["-1", null], ["abc", null], ["2001", null], ["12.34", 12.3], ["0", 0]])("%s -> %s", (raw, want) =>
    expect(parseGrams(raw)).toBe(want));
});
