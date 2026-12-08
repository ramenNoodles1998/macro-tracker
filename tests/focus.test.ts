import { focusIndexAfterDelete } from "../src/macros";

describe("focusIndexAfterDelete", () => {
  it("with nothing hidden, focuses the row that took the deleted row's place", () => {
    expect(focusIndexAfterDelete([true, true, true, true], 1)).toBe(1);
    expect(focusIndexAfterDelete([true, true, true, true], 0)).toBe(0);
  });

  it("deleting the last row focuses the new last row", () => {
    expect(focusIndexAfterDelete([true, true, true], 2)).toBe(1);
  });

  it("does not count hidden rows above the deleted one (search active)", () => {
    // Oats hidden, Eggs (full index 1) deleted: Beer is visible index 0 afterwards.
    // Passing the full-list index 1 would have focused Chicken instead.
    expect(focusIndexAfterDelete([false, true, true, true], 1)).toBe(0);
    expect(focusIndexAfterDelete([false, false, true, true, true], 3)).toBe(1);
  });

  it("skips hidden rows after the deleted one", () => {
    expect(focusIndexAfterDelete([true, true, false, true], 1)).toBe(1);
    expect(focusIndexAfterDelete([true, true, false, false], 1)).toBe(0);
  });

  it("returns -1 when no visible row is left", () => {
    expect(focusIndexAfterDelete([true], 0)).toBe(-1);
    expect(focusIndexAfterDelete([false, true, false], 1)).toBe(-1);
    expect(focusIndexAfterDelete([], 0)).toBe(-1);
  });

  it("an unknown row index (-1) still yields a visible target", () => {
    expect(focusIndexAfterDelete([false, true, true], -1)).toBe(0);
  });
});
