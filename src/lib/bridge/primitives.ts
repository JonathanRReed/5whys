/** Shared defensive JSON / shape helpers for cross-tool localStorage readers. */

export function readJson<T>(key: string): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);

/** The objects in a stored list; anything that is not a list is an empty one. */
export const records = (value: unknown): Record<string, unknown>[] =>
  Array.isArray(value) ? value.filter(isRecord) : [];

export const textOr = <T>(value: unknown, fallback: T): string | T =>
  typeof value === 'string' ? value : fallback;

export const numberOr = <T>(value: unknown, fallback: T): number | T =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

/** A stored time in milliseconds, only when a Date can hold it. */
export const timeOr = <T>(value: unknown, fallback: T): number | T => {
  const at = numberOr(value, null);
  return at !== null && Math.abs(at) <= 8.64e15 ? at : fallback;
};
