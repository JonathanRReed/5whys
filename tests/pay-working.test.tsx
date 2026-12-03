import { render, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import PayTool, { type FigureRow, offerFigureRows } from '../src/components/pay/PayTool';
import {
  APPLICATION_DESK_KEY,
  createEmptyDesk,
  normalizeDesk,
  type OfferWorksheet,
  PAY_PERIODS,
  type PayPeriod,
} from '../src/lib/application-desk';
import { APPLICATIONS_KEY } from '../src/lib/applications';

/**
 * Reads a working line the way a visitor would, with nothing from the code
 * that produced it: numbers as printed, × and ÷ before +, "base pay" and
 * "overtime" as the lines above. A range line ("$44,000 to $48,000, each
 * ÷ 52") is worked once for each end.
 */
const SYMBOL = /[$€£₹₦¥]/g;
const num = (text: string) => Number(text.replace(SYMBOL, '').replace(/,/g, ''));

type Lines = Record<string, number[]>;

function evaluateTerm(term: string, refs: Lines, end: number): number {
  const share = term.match(/^([\d.]+)% of (base pay|overtime)$/);
  if (share) return (Number(share[1]) / 100) * refs[share[2]][end];
  if (term in refs) return refs[term][end];
  const value = num(term.replace(/ once$/, ''));
  if (!Number.isFinite(value)) throw new Error(`Cannot read "${term}"`);
  return value;
}

function evaluateProduct(product: string, refs: Lines, end: number): number {
  const parts = product.trim().split(' ');
  // Terms can hold spaces ("5% of base pay", "$5,000 once"), so read
  // operator by operator.
  const terms: string[] = [];
  const ops: string[] = [];
  let current: string[] = [];
  for (const part of parts) {
    if (part === '×' || part === '÷') {
      terms.push(current.join(' '));
      ops.push(part);
      current = [];
    } else current.push(part);
  }
  terms.push(current.join(' '));
  let result = evaluateTerm(terms[0], refs, end);
  ops.forEach((op, index) => {
    const value = evaluateTerm(terms[index + 1], refs, end);
    result = op === '×' ? result * value : result / value;
  });
  return result;
}

function evaluateExpression(expression: string, refs: Lines, end: number): number {
  return expression
    .split(' + ')
    .map((sum) => evaluateProduct(sum, refs, end))
    .reduce((total, value) => total + value);
}

/** The value of each end a line shows, from its working alone. */
function evaluateLine(working: string, typed: number[], refs: Lines): number[] {
  if (working === 'as written') return typed;
  const range = working.match(/^(.+?) to (.+?), each (.+)$/);
  if (range) {
    return [range[1], range[2]].map((start, end) =>
      evaluateExpression(`${start} ${range[3]}`, refs, end)
    );
  }
  return typed.map((_, end) => evaluateExpression(working, refs, end));
}

/** The number or numbers a figure shows: "$44,000 to $48,000 a year" is [44000, 48000]. */
const shownNumbers = (value: string) =>
  [...value.matchAll(/[$€£₹₦¥]([\d,]+(?:\.\d+)?)/g)].map((match) => match[1]);

const asShown = (value: number, cents: boolean) =>
  new Intl.NumberFormat('en-US', {
    minimumFractionDigits: cents ? 2 : 0,
    maximumFractionDigits: cents ? 2 : 0,
  }).format(value);

/** Checks every line of the worksheet: the working, worked by hand, gives the figure shown. */
function expectWorkingsMatch(offer: OfferWorksheet) {
  const rows = offerFigureRows(offer);
  const typed = [offer.basePay ?? 0, ...(offer.basePayTo !== undefined ? [offer.basePayTo] : [])];
  const refs: Lines = {};
  const byTerm = (term: string) => rows.find((row) => row.term === term);
  const ordered: FigureRow[] = [
    ...rows.filter((row) => row.term === 'Total base pay' || row.term.startsWith('Overtime')),
    ...rows.filter((row) => row.term !== 'Total base pay' && !row.term.startsWith('Overtime')),
  ];
  for (const row of ordered) {
    if (row.value === 'Needs more detail') {
      expect(row.arithmetic).toBe(false);
      continue;
    }
    expect(row.working, `${row.term} has a working`).not.toBe('');
    const values = evaluateLine(row.working, typed, refs);
    if (row.term === 'Total base pay') refs['base pay'] = values;
    if (row.term.startsWith('Overtime')) refs.overtime = values;
    const cents = row.term === 'An hour';
    expect(
      values.map((value) => asShown(value, cents)),
      `${row.term}: ${row.working} for ${JSON.stringify(offer)}`
    ).toEqual(shownNumbers(row.value));
  }
  return { rows, byTerm };
}

const sheet = (changes: Partial<OfferWorksheet>): OfferWorksheet => ({
  ...createEmptyDesk().offer,
  ...changes,
});

const BASE: Record<PayPeriod, number> = { hour: 17.25, week: 800, month: 3000, year: 62_000 };
const TOP: Record<PayPeriod, number> = { hour: 19.5, week: 950, month: 3400, year: 68_500 };

describe('the working under each Pay figure', () => {
  it('evaluates to the figure shown, for every period, hours and weeks', () => {
    let checked = 0;
    for (const payPeriod of PAY_PERIODS) {
      for (const hoursPerWeek of [40, 37.5, 20, 12.25]) {
        for (const weeksPerYear of [52, 50, 12, 10]) {
          for (const ranged of [false, true]) {
            for (const extras of [
              {},
              { guaranteedBonus: 2000 },
              { guaranteedBonus: 3100, percentOfBase: { guaranteedBonus: 5 } },
              { variablePay: 3000, oneTimeBonus: 5000 },
              { variablePay: 1, percentOfBase: { variablePay: 7.5 }, oneTimeBonus: 1500.5 },
            ]) {
              const offer = sheet({
                basePay: BASE[payPeriod],
                ...(ranged ? { basePayTo: TOP[payPeriod] } : {}),
                payPeriod,
                hoursPerWeek,
                weeksPerYear,
                overtimeHoursPerWeek: payPeriod === 'hour' ? 5 : null,
                ...extras,
              });
              const { rows } = expectWorkingsMatch(offer);
              checked += rows.length;
            }
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(1000);
  });

  it('writes the 50-week case as the total and the monthly rate, not a month of a year', () => {
    const { byTerm } = expectWorkingsMatch(
      sheet({ basePay: 800, payPeriod: 'week', hoursPerWeek: 40, weeksPerYear: 50 })
    );
    expect(byTerm('Total base pay')).toMatchObject({
      value: '$40,000 over 50 weeks',
      working: '$800 × 50',
    });
    expect(byTerm('A month')).toBeUndefined();
    expect(byTerm('A month of work')).toMatchObject({
      value: '$3,467 a month',
      working: '$800 × 52 ÷ 12',
    });
    expect(byTerm('An hour')).toMatchObject({ value: '$20.00 an hour', working: '$800 ÷ 40' });
    expect(byTerm('A week')?.working).toBe('as written');
  });

  it('shows the hourly working of a salary with the visitor’s own numbers', () => {
    const { byTerm } = expectWorkingsMatch(
      sheet({ basePay: 62_000, payPeriod: 'year', hoursPerWeek: 40, weeksPerYear: 52 })
    );
    expect(byTerm('An hour')).toMatchObject({
      value: '$29.81 an hour',
      working: '$62,000 ÷ 52 ÷ 40',
      arithmetic: true,
    });
    expect(byTerm('A month')).toMatchObject({ value: '$5,167 a month', working: '$62,000 ÷ 12' });
    expect(byTerm('Total base pay')).toMatchObject({ working: 'as written', arithmetic: false });
  });

  it('writes a range once, with both ends and the steps they share', () => {
    const { byTerm } = expectWorkingsMatch(
      sheet({
        basePay: 44_000,
        basePayTo: 48_000,
        payPeriod: 'year',
        hoursPerWeek: 40,
        weeksPerYear: 52,
        guaranteedBonus: 2200,
        percentOfBase: { guaranteedBonus: 5 },
      })
    );
    expect(byTerm('An hour')).toMatchObject({
      value: '$21.15 to $23.08 an hour',
      working: '$44,000 to $48,000, each ÷ 52 ÷ 40',
    });
    expect(byTerm('With the guaranteed bonus')).toMatchObject({
      value: '$46,200 to $50,400 a year',
      working: 'base pay + 5% of base pay',
    });
  });

  it('works out overtime, the extras and the one-time bonus from the lines above', () => {
    const { byTerm } = expectWorkingsMatch(
      sheet({
        basePay: 20,
        payPeriod: 'hour',
        hoursPerWeek: 40,
        weeksPerYear: 50,
        overtimeHoursPerWeek: 5,
        guaranteedBonus: 1000,
        variablePay: 500,
        oneTimeBonus: 2000,
      })
    );
    expect(byTerm('Overtime, if you work it')?.working).toBe('$20 × 1.5 × 5 × 50');
    expect(byTerm('With the guaranteed bonus')?.working).toBe('base pay + $1,000');
    expect(byTerm('With the one-time bonus')?.working).toBe('base pay + $1,000 + $2,000 once');
    expect(byTerm('If the overtime and variable pay come through')?.working).toBe(
      'base pay + $1,000 + $500 + overtime'
    );
  });

  it('names the inputs a blank figure is waiting on, and assumes none', () => {
    const { byTerm } = expectWorkingsMatch(
      sheet({ basePay: 62_000, payPeriod: 'year', hoursPerWeek: null, weeksPerYear: null })
    );
    expect(byTerm('An hour')).toMatchObject({
      value: 'Needs more detail',
      working: 'needs hours a week and weeks a year',
    });
    expect(byTerm('A week')).toMatchObject({
      value: 'Needs more detail',
      working: 'needs weeks a year',
    });
    expect(byTerm('A month')?.working).toBe('$62,000 ÷ 12');
    const hourly = expectWorkingsMatch(
      sheet({ basePay: 20, payPeriod: 'hour', hoursPerWeek: 40, weeksPerYear: null })
    ).byTerm;
    expect(hourly('Total base pay')?.working).toBe('needs weeks a year');
    expect(hourly('A month')?.working).toBe('$20 × 40 × 52 ÷ 12');
    const unpaid = expectWorkingsMatch(
      sheet({ basePay: 20, payPeriod: null, hoursPerWeek: 40, weeksPerYear: 52 })
    ).byTerm;
    expect(unpaid('A week')?.working).toBe('needs how often it is paid');
    // Before anything is typed, the figures are blank and say nothing more.
    const empty = offerFigureRows(sheet({}));
    expect(empty.every((row) => row.working === '')).toBe(true);
  });

  it('keeps every digit of the visitor’s numbers in the working', () => {
    const { byTerm } = expectWorkingsMatch(
      sheet({ basePay: 26.5, payPeriod: 'hour', hoursPerWeek: 37.5, weeksPerYear: 48 })
    );
    expect(byTerm('Total base pay')?.working).toBe('$26.50 × 37.5 × 48');
  });

  it('writes the working in the currency typed', () => {
    const { byTerm } = expectWorkingsMatch(
      sheet({
        basePay: 45_000,
        payPeriod: 'year',
        hoursPerWeek: 40,
        weeksPerYear: 52,
        currency: '€',
      })
    );
    expect(byTerm('An hour')?.working).toBe('€45,000 ÷ 52 ÷ 40');
  });
});

describe('the working on the page', () => {
  beforeEach(() => localStorage.clear());

  it('sits in the figure’s own entry of the list, after the figure', async () => {
    localStorage.setItem(
      APPLICATIONS_KEY,
      JSON.stringify({
        version: 1,
        activeId: 'a',
        applications: [
          {
            id: 'a',
            title: 'Front desk',
            company: '',
            deadline: null,
            roleId: null,
            sentOn: null,
            createdAt: 1,
            updatedAt: 1,
          },
        ],
      })
    );
    const desk = createEmptyDesk(1);
    desk.offer = sheet({ basePay: 800, payPeriod: 'week', hoursPerWeek: 40, weeksPerYear: 50 });
    localStorage.setItem(
      APPLICATION_DESK_KEY,
      JSON.stringify({ version: 1, desks: { a: normalizeDesk(desk, 1) } })
    );
    render(<PayTool />);
    const results = document.querySelector('[data-guide="offer-results"]') as HTMLElement;
    const list = results.querySelector('dl') as HTMLElement;
    const month = (await within(list).findByText('A month of work')).parentElement as HTMLElement;
    const [figure, working] = [...month.querySelectorAll('dd')];
    expect(figure.textContent).toBe('$3,467 a month');
    // An operator is held to the number after it with a no-break space.
    expect(working.textContent).toBe('Worked out as $800 ×\u00a052 ÷\u00a012');
    expect(
      [...list.querySelectorAll('dl > div > *')].every((el) => /^D[TD]$/.test(el.tagName))
    ).toBe(true);
    expect(results).toHaveTextContent('A month counts 52 weeks over 12 months.');
  });
});
