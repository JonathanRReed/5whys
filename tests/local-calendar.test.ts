import { afterEach, expect, it } from 'vitest';
import { calendarDaysAgo, localDateOf } from '../src/lib/local-date';

const zone = process.env.TZ;
afterEach(() => {
  process.env.TZ = zone;
});

it.each(['America/Los_Angeles', 'Europe/London', 'Asia/Kolkata', 'Pacific/Kiritimati'])(
  'counts calendar days, not elapsed hours, in %s',
  (tz) => {
    process.env.TZ = tz;
    // Saved at 23:55, read ten minutes later.
    expect(calendarDaysAgo(new Date(2026, 10, 1, 23, 55), new Date(2026, 10, 2, 0, 5))).toBe(1);
    // Saved just after midnight, read late the same day.
    expect(calendarDaysAgo(new Date(2026, 10, 1, 0, 5), new Date(2026, 10, 1, 23, 45))).toBe(0);
    expect(calendarDaysAgo(new Date(2026, 10, 1, 12), new Date(2026, 10, 8, 9))).toBe(7);
  }
);

it('a fall-back day is still one day', () => {
  process.env.TZ = 'America/Los_Angeles';
  // 1 November 2026 has 25 hours in Los Angeles.
  expect(calendarDaysAgo(new Date(2026, 10, 1, 0, 5), new Date(2026, 10, 1, 23, 55))).toBe(0);
  expect(calendarDaysAgo(new Date(2026, 2, 7, 23, 30), new Date(2026, 2, 8, 23, 30))).toBe(1);
});

it('names a file by the local day of a stored time', () => {
  process.env.TZ = 'America/Los_Angeles';
  expect(localDateOf('2026-11-02T07:55:00.000Z')).toBe('2026-11-01');
  process.env.TZ = 'Asia/Kolkata';
  expect(localDateOf('2026-11-01T18:45:00.000Z')).toBe('2026-11-02');
  expect(localDateOf(null, new Date(2026, 0, 5))).toBe('2026-01-05');
  expect(localDateOf('not a date', new Date(2026, 0, 5))).toBe('2026-01-05');
});
