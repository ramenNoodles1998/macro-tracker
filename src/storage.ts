import { coerceState, emptyState, migrateV1, type AppState } from "./macros";

/**
 * v1: a flat `Entry[]`. After migration this key is left exactly as it was — an old
 * key is the backup, not garbage. Nothing in the app ever writes or removes it.
 */
export const V1_KEY = "macro-tracker:entries:v1";
/** v2: the whole app state in one record. */
export const STATE_KEY = "macro-tracker:state:v2";
/** An unreadable v2 payload is parked here verbatim so it can be recovered by hand. */
export const CORRUPT_KEY = "macro-tracker:state:v2:corrupt";

function parse(raw: string | null): unknown {
  if (raw === null) return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Loads the app state, migrating v1 data on first run.
 *
 * The presence of the v2 record is what prevents a second migration, so totals can
 * never be double-counted. The v1 data is never modified or deleted, which means a
 * failed migration is always recoverable. A v2 record that cannot be read is copied
 * to `CORRUPT_KEY` before it is replaced, so a truncated write does not silently
 * destroy the current day.
 */
export function loadState(store: Storage = localStorage): AppState {
  try {
    const currentRaw = store.getItem(STATE_KEY);
    if (currentRaw !== null) {
      const parsed = parse(currentRaw);
      if (isRecord(parsed)) return coerceState(parsed);
      store.setItem(CORRUPT_KEY, currentRaw);
    }

    const legacy = store.getItem(V1_KEY);
    if (legacy === null) return emptyState();

    const migrated = migrateV1(parse(legacy));
    saveState(migrated, store);
    return migrated;
  } catch {
    return emptyState();
  }
}

/** Persists the state. A full or blocked store must not break the UI. */
export function saveState(state: AppState, store: Storage = localStorage): void {
  try {
    store.setItem(STATE_KEY, JSON.stringify(state));
  } catch {
    /* ignore: the in-memory state stays correct for this session */
  }
}
