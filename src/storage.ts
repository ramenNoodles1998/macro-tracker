import { coerceState, emptyState, migrateV1, migrateV2, type AppState } from "./macros";

/**
 * v1: a flat `Entry[]`. After migration this key is left exactly as it was — an old
 * key is the backup, not garbage. Nothing in the app ever writes or removes it.
 */
export const V1_KEY = "macro-tracker:entries:v1";
/** v2: the previous whole app state; now a read-only backup after v3 migration. */
export const V2_KEY = "macro-tracker:state:v2";
/** v3: the current whole app state in one record. */
export const STATE_KEY = "macro-tracker:state:v3";
/** An unreadable v3 payload is parked here verbatim so it can be recovered by hand. */
export const CORRUPT_KEY = "macro-tracker:state:v3:corrupt";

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
 * Loads the app state, migrating v2 or v1 data on first run.
 *
 * Priority: v3 > v2 > v1 > empty.
 * The presence of the v3 record prevents any migration from running again.
 * v2 and v1 keys are never modified or deleted.
 */
export function loadState(store: Storage = localStorage): AppState {
  try {
    // Step 1: Try the v3 key.
    const currentRaw = store.getItem(STATE_KEY);
    if (currentRaw !== null) {
      const parsed = parse(currentRaw);
      if (isRecord(parsed)) return coerceState(parsed);
      // Corrupt v3 — park it and fall through to v2 migration.
      store.setItem(CORRUPT_KEY, currentRaw);
    }

    // Step 2: Try the v2 key (migration from previous version).
    const v2Raw = store.getItem(V2_KEY);
    if (v2Raw !== null) {
      const parsedV2 = parse(v2Raw);
      const migrated = migrateV2(parsedV2);
      saveState(migrated, store);
      return migrated;
    }

    // Step 3: Try the v1 key (original flat entry array).
    const v1Raw = store.getItem(V1_KEY);
    if (v1Raw !== null) {
      const migrated = migrateV1(parse(v1Raw));
      saveState(migrated, store);
      return migrated;
    }

    return emptyState();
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
