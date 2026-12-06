import type { Entry } from "./macros";

const KEY = "macro-tracker:entries:v1";

export function loadEntries(store: Storage = localStorage): Entry[] {
  try {
    const raw = store.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as Entry[]) : [];
  } catch {
    return [];
  }
}

export function saveEntries(entries: Entry[], store: Storage = localStorage): void {
  store.setItem(KEY, JSON.stringify(entries));
}
