import { describe, expect, it } from 'vitest';
import {
  createEmptyDesk,
  OVERTIME_MULTIPLIER,
  offerEquivalents,
} from '../src/lib/application-desk';
import { readPostingPay } from '../src/lib/pay/posting-pay';
import { LARGEST_AMOUNT, parseAmount } from '../src/lib/pay-input';

const SEPARATOR =
  'Base pay was not understood. Use a point for cents, such as 26.50, and commas only between thousands, such as 62,000.';

describe('separate numeric fragments are refused, not joined', () => {
  it('refuses two numbers separated by a space', () => {
    expect(parseAmount('31 25', { label: 'Base pay' })).toEqual({
      ok: false,
      value: null,
      error: SEPARATOR,
    });
  });

  it('refuses a currency sign written twice', () => {
    expect(parseAmount('$12$34', { label: 'Base pay' })).toMatchObject({
      ok: false,
      error: 'Base pay has more than one currency sign in it.',
    });
  });

  it('refuses a currency sign inside an amount, and keeps one at either end', () => {
    expect(parseAmount('12$34', { label: 'Base pay' })).toMatchObject({
      ok: false,
      error: 'Base pay has a currency sign inside the number. Put it before or after the amount.',
    });
    expect(parseAmount('$1234')).toEqual({ ok: true, value: 1234 });
    expect(parseAmount('1234$')).toEqual({ ok: true, value: 1234 });
    expect(parseAmount('€ 62 000')).toMatchObject({ ok: true, value: 62000 });
    expect(parseAmount('62k€')).toMatchObject({ ok: true, value: 62000 });
  });

  it('does not call a sign with words before it a sign inside the number', () => {
    for (const typed of ['US$62,000', 'about $20', 'CA$25']) {
      const result = parseAmount(typed, { label: 'Base pay' });
      expect(result.ok).toBe(false);
      expect(result).not.toMatchObject({
        error: 'Base pay has a currency sign inside the number. Put it before or after the amount.',
      });
    }
  });

  it('refuses a percentage split by a space', () => {
    const result = parseAmount('1 2 %', { label: 'Bonus', percentOf: 65000 });
    expect(result.ok).toBe(false);
  });

  it('still reads thousands grouped with spaces', () => {
    expect(parseAmount('62 000')).toEqual({ ok: true, value: 62000 });
    expect(parseAmount('1 250 000')).toEqual({ ok: true, value: 1250000 });
    expect(parseAmount('  $ 65 000  ')).toEqual({ ok: true, value: 65000 });
    expect(parseAmount('62 000')).toEqual({ ok: true, value: 62000 });
    expect(parseAmount('5 %', { percentOf: 65000 })).toMatchObject({ ok: true, percent: 5 });
    expect(parseAmount('12 %', { percentOf: 65000 })).toMatchObject({ ok: true, percent: 12 });
    expect(parseAmount('$ 21')).toEqual({ ok: true, value: 21 });
  });
});

describe('the posting pay reader', () => {
  it('reads a schedule up to the worksheet maximum of 100 hours', () => {
    expect(readPostingPay('Hours: 100 hours per week.')?.hoursPerWeek).toBe(100);
    const both = readPostingPay('Salary: $45,000 per year. Expected schedule 100 hours per week.');
    expect(both).toMatchObject({ basePay: 45000, payPeriod: 'year', hoursPerWeek: 100 });
  });

  it('still refuses a schedule past 100 hours', () => {
    expect(readPostingPay('Hours: 101 hours per week.')).toBeNull();
    expect(readPostingPay('Hours: 168 hours per week.')).toBeNull();
  });
});

describe('amounts too large to work out exactly', () => {
  it('refuses an amount whose yearly figure could not be held exactly', () => {
    expect(parseAmount('9007199254740991', { label: 'Base pay' })).toMatchObject({
      ok: false,
      error: 'Base pay is too large to work out.',
    });
  });

  it('keeps every conversion of the largest accepted amount exact', () => {
    expect(parseAmount(String(LARGEST_AMOUNT))).toEqual({ ok: true, value: LARGEST_AMOUNT });
    const figures = offerEquivalents({
      ...createEmptyDesk().offer,
      basePay: LARGEST_AMOUNT,
      payPeriod: 'hour',
      hoursPerWeek: 100,
      weeksPerYear: 52,
      overtimeHoursPerWeek: 60,
      guaranteedBonus: LARGEST_AMOUNT,
      variablePay: LARGEST_AMOUNT,
    });
    expect(Number.isSafeInteger(figures.annualBase)).toBe(true);
    expect(Number.isSafeInteger(figures.overtimeAnnual)).toBe(true);
    expect(Number.isSafeInteger(figures.annualWithVariable)).toBe(true);
    expect(BigInt(figures.annualBase ?? 0)).toBe(BigInt(LARGEST_AMOUNT) * 5200n);
  });

  it('gives overtime the same base check as regular pay', () => {
    const figures = offerEquivalents({
      ...createEmptyDesk().offer,
      basePay: -20,
      payPeriod: 'hour',
      hoursPerWeek: 40,
      weeksPerYear: 52,
      overtimeHoursPerWeek: 5,
    });
    expect(figures.annualBase).toBeNull();
    expect(figures.overtimeAnnual).toBe(0);
    const ordinary = offerEquivalents({
      ...createEmptyDesk().offer,
      basePay: 20,
      payPeriod: 'hour',
      hoursPerWeek: 40,
      weeksPerYear: 52,
      overtimeHoursPerWeek: 5,
    });
    expect(ordinary.overtimeAnnual).toBe(20 * OVERTIME_MULTIPLIER * 5 * 52);
  });
});
