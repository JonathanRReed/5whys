/** Today as YYYY-MM-DD on the visitor's own calendar, for naming a downloaded file. */
export function localDate(when: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${when.getFullYear()}-${pad(when.getMonth() + 1)}-${pad(when.getDate())}`;
}

/** The local calendar date of a stored time, or of `now` when it is missing or unreadable. */
export function localDateOf(
  stamp: string | number | null | undefined,
  now: Date = new Date()
): string {
  const when = stamp === null || stamp === undefined ? now : new Date(stamp);
  return localDate(Number.isNaN(when.getTime()) ? now : when);
}

/** Whole local calendar days from `then` to `now`: 1 for 23:55 last night, read at 00:05. */
export function calendarDaysAgo(then: Date, now: Date = new Date()): number {
  const day = (when: Date) => Date.UTC(when.getFullYear(), when.getMonth(), when.getDate());
  return Math.round((day(now) - day(then)) / 86_400_000);
}
