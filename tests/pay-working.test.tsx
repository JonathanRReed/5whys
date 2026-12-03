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
 * "overtime" as the figures printed on those lines. A range line ("$44,000
 * to $48,000, each ÷ 52") is worked once for each end. The arithmetic is
 * exact, in fractions, and rounded half up only to compare with the figure.
 */
const SYMBOL = /[$€£₹₦¥]/g;

/** An exact fraction, numerator over a positive denominator. */
type Q = readonly [bigint, bigint];
const gcd = (a: bigint, b: bigint): bigint => (b === 0n ? (a < 0n ? -a : a) : gcd(b, a % b));
const norm = ([n, d]: Q): Q => {
  const g = gcd(n, d) || 1n;
  return d < 0n ? [-n / g, -d / g] : [n / g, d / g];
};
const add = (a: Q, b: Q): Q => norm([a[0] * b[1] + b[0] * a[1], a[1] * b[1]]);
const mul = (a: Q, b: Q): Q => norm([a[0] * b[0], a[1] * b[1]]);
const div = (a: Q, b: Q): Q => norm([a[0] * b[1], a[1] * b[0]]);
/** "32,493.75" or "$17.33" as an exact fraction. */
function num(text: string): Q {
  const plain = text.replace(SYMBOL, '').replace(/,/g, '');
  if (!/^\d+(\.\d+)?$/.test(plain)) throw new Error(`Cannot read "${text}"`);
  const [whole, fraction = ''] = plain.split('.');
  return norm([BigInt(whole + fraction), 10n ** BigInt(fraction.length)]);
}
/** Rounded half up to `places`, written without grouping: "34118" or "15.05". */
function rounded([n, d]: Q, places: number): string {
  const scale = 10n ** BigInt(places);
  const units = (2n * n * scale + d) / (2n * d);
  const text = units.toString().padStart(places + 1, '0');
  return places ? `${text.slice(0, -places)}.${text.slice(-places)}` : text;
}

type Lines = Record<string, Q[]>;

function evaluateTerm(term: string, refs: Lines, end: number): Q {
  const share = term.match(/^([\d.]+)% of (base pay|overtime)$/);
  if (share) return mul(div(num(share[1]), [100n, 1n]), refs[share[2]][end]);
  if (term in refs) return refs[term][end];
  return num(term.replace(/ once$/, ''));
}

function evaluateProduct(product: string, refs: Lines, end: number): Q {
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
    result = op === '×' ? mul(result, value) : div(result, value);
  });
  return result;
}

function evaluateExpression(expression: string, refs: Lines, end: number): Q {
  return expression
    .split(' + ')
    .map((sum) => evaluateProduct(sum, refs, end))
    .reduce((total, value) => add(total, value));
}

/** The value of each end a line shows, from its working alone. */
function evaluateLine(working: string, typed: string[], refs: Lines): Q[] {
  if (working === 'as written') return typed.map(num);
  const range = working.match(/^(.+?) to (.+?), each (.+)$/);
  if (range) {
    return [range[1], range[2]].map((start, end) =>
      evaluateExpression(`${start} ${range[3]}`, refs, end)
    );
  }
  return typed.map((_, end) => evaluateExpression(working, refs, end));
}

/** The number or numbers a figure shows: "$44,000 to $48,000 a year" is ["44000", "48000"]. */
const shownNumbers = (value: string) =>
  [...value.matchAll(/[$€£₹₦¥]([\d,]+(?:\.\d+)?)/g)].map((match) => match[1].replace(/,/g, ''));

/**
 * Checks every line of the worksheet from the page text alone: the working,
 * worked by hand from the numbers printed, gives the figure printed.
 */
function expectWorkingsMatch(offer: OfferWorksheet) {
  const rows = offerFigureRows(offer);
  const typed = [offer.basePay, ...(offer.basePayTo !== undefined ? [offer.basePayTo] : [])].map(
    (value) => String(value ?? 0)
  );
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
    const shown = shownNumbers(row.value);
    // A figure "as written" is the number typed, to the digit: read back from
    // the figure printed, it equals the typed amount exactly, not once rounded.
    if (row.working === 'as written') {
      expect(shown.map(num), `${row.term} as written for ${JSON.stringify(offer)}`).toEqual(
        typed.map(num)
      );
    }
    const values = evaluateLine(row.working, typed, refs);
    // A line that other lines name is read back exactly as printed.
    if (row.term === 'Total base pay') refs['base pay'] = shown.map(num);
    if (row.term.startsWith('Overtime')) refs.overtime = shown.map(num);
    expect(
      values.map((value, end) => rounded(value, shown[end]?.split('.')[1]?.length ?? 0)),
      `${row.term}: ${row.working} for ${JSON.stringify(offer)}`
    ).toEqual(shown);
    if (row.term === 'An hour') expect(shown.every((text) => /\.\d\d$/.test(text))).toBe(true);
  }
  return { rows, byTerm };
}

const sheet = (changes: Partial<OfferWorksheet>): OfferWorksheet => ({
  ...createEmptyDesk().offer,
  ...changes,
});

const BASE: Record<PayPeriod, number> = { hour: 17.33, week: 601.8, month: 3000, year: 31_293.6 };
const TOP: Record<PayPeriod, number> = { hour: 19.5, week: 950, month: 3400, year: 68_500 };

describe('the working under each Pay figure', () => {
  it('evaluates to the figure shown, for every period, hours and weeks', () => {
    let checked = 0;
    for (const payPeriod of PAY_PERIODS) {
      for (const hoursPerWeek of [40, 37.5, 20, 12.25]) {
        for (const weeksPerYear of [52, 50, 12, 10]) {
          for (const ranged of [false, true]) {
            for (const extras of [
              { guaranteedBonus: 1, percentOfBase: { guaranteedBonus: 5 }, variablePay: 333.33 },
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

  it('rounds an exact half cent up, as the working reads', () => {
    const weekly = expectWorkingsMatch(
      sheet({ basePay: 601.8, payPeriod: 'week', hoursPerWeek: 40, weeksPerYear: 52 })
    ).byTerm;
    expect(weekly('An hour')).toMatchObject({ value: '$15.05 an hour', working: '$601.80 ÷ 40' });
    expect(weekly('A week')).toMatchObject({ value: '$601.80 a week', working: 'as written' });
    const yearly = expectWorkingsMatch(
      sheet({ basePay: 31_293.6, payPeriod: 'year', hoursPerWeek: 40, weeksPerYear: 52 })
    ).byTerm;
    expect(yearly('An hour')).toMatchObject({
      value: '$15.05 an hour',
      working: '$31,293.60 ÷ 52 ÷ 40',
    });
  });

  it('prints base pay and overtime to the cent when the lines below build on them', () => {
    const { byTerm } = expectWorkingsMatch(
      sheet({
        basePay: 17.33,
        payPeriod: 'hour',
        hoursPerWeek: 37.5,
        weeksPerYear: 50,
        overtimeHoursPerWeek: 5,
        guaranteedBonus: 1625,
        percentOfBase: { guaranteedBonus: 5 },
      })
    );
    expect(byTerm('Total base pay')).toMatchObject({
      value: '$32,493.75 over 50 weeks',
      working: '$17.33 × 37.5 × 50',
    });
    expect(byTerm('With the guaranteed bonus')).toMatchObject({
      value: '$34,118 over 50 weeks',
      working: 'base pay + 5% of base pay',
    });
    expect(byTerm('Overtime, if you work it')).toMatchObject({
      value: '$6,498.75 over 50 weeks',
      working: '$17.33 × 1.5 × 5 × 50',
    });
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
