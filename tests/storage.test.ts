import { emptyState, setDay, type AppState, type DayTotals } from "../src/macros";
import { CORRUPT_KEY, STATE_KEY, V1_KEY, loadState, saveState } from "../src/storage";

class MemoryStorage implements Storage {
  private map = new Map<string, string>();

  get length(): number {
    return this.map.size;
  }

  clear(): void {
    this.map.clear();
  }

  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }

  key(index: number): string | null {
    return [...this.map.keys()][index] ?? null;
  }

  removeItem(key: string): void {
    this.map.delete(key);
  }

  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
}

const V1_ENTRIES = [
  { id: "a", name: "Eggs", protein: 12, carbs: 1, fat: 10, date: "2026-12-06" },
  { id: "b", name: "Rice", protein: 4, carbs: 45, fat: 1, date: "2026-12-06" },
  { id: "c", name: "Steak", protein: 40, carbs: 0, fat: 20, date: "2026-12-05" },
];

const day = (o: Partial<DayTotals> = {}): DayTotals => ({ protein: 0, carbs: 0, fat: 0, alcohol: 0, ...o });

let store: MemoryStorage;

beforeEach(() => {
  store = new MemoryStorage();
});

describe("loadState on a fresh install", () => {
  it("returns empty state when storage is empty", () => {
    expect(loadState(store)).toEqual(emptyState());
  });

  it("writes nothing when there is nothing to migrate", () => {
    loadState(store);
    expect(store.getItem(STATE_KEY)).toBeNull();
  });
});

describe("loadState v1 migration", () => {
  beforeEach(() => {
    store.setItem(V1_KEY, JSON.stringify(V1_ENTRIES));
  });

  it("migrates v1 entries into per-day totals", () => {
    const state = loadState(store);
    expect(state.days["2026-12-06"]).toEqual(day({ protein: 16, carbs: 46, fat: 11 }));
    expect(state.days["2026-12-05"]).toEqual(day({ protein: 40, fat: 20 }));
  });

  it("leaves the raw v1 payload untouched as the backup", () => {
    const original = store.getItem(V1_KEY);
    loadState(store);
    expect(store.getItem(V1_KEY)).toBe(original);
    expect(store.getItem(V1_KEY)).toBe(JSON.stringify(V1_ENTRIES));
  });

  it("persists the migrated state under the v2 key", () => {
    loadState(store);
    const stored = JSON.parse(store.getItem(STATE_KEY) ?? "null") as AppState;
    expect(stored.version).toBe(2);
    expect(stored.days["2026-12-06"]).toEqual(day({ protein: 16, carbs: 46, fat: 11 }));
  });

  it("does not run twice or double-count on reload", () => {
    const first = loadState(store);
    const second = loadState(store);
    expect(second).toEqual(first);
    expect(second.days["2026-12-06"]?.protein).toBe(16);
  });

  it("does not re-migrate once a day has been edited down", () => {
    loadState(store);
    saveState(setDay(emptyState(), "2026-12-06", day({ protein: 0 })), store);
    expect(loadState(store).days["2026-12-06"]).toEqual(day({ protein: 0 }));
  });

  it("never re-migrates over existing v2 data", () => {
    const current = setDay(emptyState(), "2026-12-06", day({ protein: 99 }));
    store.setItem(STATE_KEY, JSON.stringify(current));
    const state = loadState(store);
    expect(state.days["2026-12-06"]).toEqual(day({ protein: 99 }));
    expect(store.getItem(V1_KEY)).not.toBeNull();
  });
});

describe("loadState with malformed storage", () => {
  it("survives unparsable v2 JSON", () => {
    store.setItem(STATE_KEY, "{not json");
    expect(loadState(store)).toEqual(emptyState());
  });

  it("parks an unparsable v2 payload for recovery instead of dropping it", () => {
    store.setItem(STATE_KEY, '{"days":{"2026-12-06":{"protein":120');
    loadState(store);
    expect(store.getItem(CORRUPT_KEY)).toBe('{"days":{"2026-12-06":{"protein":120');
  });

  it("survives a v2 record of the wrong type and keeps it", () => {
    store.setItem(STATE_KEY, '"hello"');
    expect(loadState(store)).toEqual(emptyState());
    expect(store.getItem(CORRUPT_KEY)).toBe('"hello"');
  });

  it("falls back to migrating v1 when v2 is unreadable", () => {
    store.setItem(STATE_KEY, "{broken");
    store.setItem(V1_KEY, JSON.stringify(V1_ENTRIES));
    const state = loadState(store);
    expect(state.days["2026-12-06"]).toEqual(day({ protein: 16, carbs: 46, fat: 11 }));
    expect(store.getItem(CORRUPT_KEY)).toBe("{broken");
    expect(store.getItem(V1_KEY)).toBe(JSON.stringify(V1_ENTRIES));
  });

  it("does not create a corrupt record for readable state", () => {
    saveState(setDay(emptyState(), "2026-12-06", day({ protein: 10 })), store);
    loadState(store);
    expect(store.getItem(CORRUPT_KEY)).toBeNull();
  });

  it("survives unparsable v1 JSON and leaves it in place for recovery", () => {
    store.setItem(V1_KEY, "[{broken");
    expect(loadState(store)).toEqual(emptyState());
    expect(store.getItem(V1_KEY)).toBe("[{broken");
  });

  it("survives a v1 record that is not an array", () => {
    store.setItem(V1_KEY, '{"entries":[]}');
    expect(loadState(store)).toEqual(emptyState());
  });

  it("treats an empty v1 array as a clean start", () => {
    store.setItem(V1_KEY, "[]");
    expect(loadState(store)).toEqual(emptyState());
  });

  it("returns empty state when storage throws", () => {
    const hostile: Storage = {
      ...store,
      getItem() {
        throw new Error("blocked");
      },
    } as unknown as Storage;
    expect(loadState(hostile)).toEqual(emptyState());
  });
});

describe("saveState", () => {
  it("round-trips through storage", () => {
    const state = setDay(emptyState(), "2026-12-06", day({ protein: 30, alcohol: 14 }));
    saveState(state, store);
    expect(loadState(store)).toEqual(state);
  });

  it("uses a versioned key", () => {
    saveState(emptyState(), store);
    expect(store.getItem(STATE_KEY)).not.toBeNull();
    expect(STATE_KEY).toBe("macro-tracker:state:v2");
  });

  it("swallows storage failures instead of breaking the page", () => {
    const full: Storage = {
      setItem() {
        throw new Error("quota exceeded");
      },
    } as unknown as Storage;
    expect(() => saveState(emptyState(), full)).not.toThrow();
  });
});
