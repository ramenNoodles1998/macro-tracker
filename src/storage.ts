import { coerceState, emptyState, migrateV1, type AppState } from "./macros";

/**
 * v1: a flat `Entry[]`. After migration this key is left exactly as it was — an old
 * key is the backup, not garbage. Nothing in the app ever writes or removes it.
 */
export const V1_KEY = "macro-tracker:entries:v1";
/** v2: the whole app state in one record. */
export const STATE_KEY = "macro-tracker:state:v2";

function parse(raw: string | null): unknown {
  if (raw === null) return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

/**
 * Loads the app state, migrating v1 data on first run.
 *
 * The presence of the v2 record is what prevents a second migration, so totals can
 * never be double-counted. The v1 data is never modified or deleted, which means a
 * failed migration is always recoverable.
 */
export function loadState(store: Storage = localStorage): AppState {
  try {
    const current = store.getItem(STATE_KEY);
    if (current !== null) return coerceState(parse(current));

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
