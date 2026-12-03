/**
 * The working behind a Pay figure: the visitor's own numbers and the steps
 * taken with them, such as "$800 × 52 ÷ 12". The offer worksheet computes
 * every figure by evaluating its working (see `offerWorkings` in
 * application-desk.ts), so the line shown under a figure is the calculation
 * that produced it, never a description written beside it.
 *
 * Steps run left to right. Only "+" is mixed with "×" and "÷", and it never
 * comes before them, so reading the line with the usual order of operations
 * gives the same number.
 */

/** A figure named in another figure's working: "base pay + $2,000". */
export type WorkingRef = 'base pay' | 'overtime';

export type WorkingTerm =
  /** An amount the visitor typed. `once` marks money paid one time only. */
  | { kind: 'money'; value: number; once?: boolean }
  /** Hours, weeks, 12 months, 52 weeks, time and a half. */
  | { kind: 'number'; value: number }
  /** A share typed as a percentage, of a figure above it: "5% of base pay". */
  | { kind: 'share'; percent: number; of: WorkingRef; base: number }
  /** A figure shown above, by its name. */
  | { kind: 'figure'; name: WorkingRef; value: number };

export interface WorkingStep {
  op: '×' | '÷' | '+';
  term: WorkingTerm;
}

export interface Working {
  start: WorkingTerm;
  steps: WorkingStep[];
}

export const working = (start: WorkingTerm, ...steps: WorkingStep[]): Working => ({
  start,
  steps,
});

export const times = (term: WorkingTerm): WorkingStep => ({ op: '×', term });
export const over = (term: WorkingTerm): WorkingStep => ({ op: '÷', term });
export const plus = (term: WorkingTerm): WorkingStep => ({ op: '+', term });
export const money = (value: number, once = false): WorkingTerm =>
  once ? { kind: 'money', value, once } : { kind: 'money', value };
export const count = (value: number): WorkingTerm => ({ kind: 'number', value });

/**
 * Exact arithmetic. Every number a working holds is one the visitor typed, a
 * fixed count such as 52, or a figure rounded to the cent, so each is the
 * decimal its shortest form spells ("601.8", "15.045"). Reading that form as a
 * fraction and working in fractions keeps $601.80 ÷ 40 at exactly $15.045,
 * where floating point gives $15.04499..., and the figure is rounded once, half
 * up, when it is shown.
 */
type Fraction = readonly [numerator: bigint, denominator: bigint];

const gcd = (a: bigint, b: bigint): bigint => {
  let [x, y] = [a < 0n ? -a : a, b < 0n ? -b : b];
  while (y) [x, y] = [y, x % y];
  return x;
};

function reduce([n, d]: Fraction): Fraction {
  const g = gcd(n, d) || 1n;
  return d < 0n ? [-n / g, -d / g] : [n / g, d / g];
}

/** The exact decimal a number's shortest form spells: 601.8 is 6018/10. */
function fraction(value: number): Fraction {
  const match = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/.exec(String(value));
  if (!match) throw new RangeError(`Not a finite number: ${value}`);
  const [, sign, whole, digits = '', exponentText = '0'] = match;
  const exponent = Number(exponentText) - digits.length;
  const n = BigInt(`${sign}${whole}${digits}`);
  return exponent >= 0 ? [n * 10n ** BigInt(exponent), 1n] : reduce([n, 10n ** BigInt(-exponent)]);
}

/** The double nearest an exact fraction, through a long decimal so nothing is lost twice. */
function toNumber([n, d]: Fraction): number {
  const negative = n < 0n;
  const abs = negative ? -n : n;
  const whole = abs / d;
  const places = 24;
  const scaled = ((abs % d) * 10n ** BigInt(places)) / d;
  const text = `${whole}.${scaled.toString().padStart(places, '0')}`;
  return Number(negative ? `-${text}` : text);
}

/**
 * A number rounded half up (away from zero) to `places`, as decimal digits
 * with no grouping: 15.045 to two places is "15.05". This is the one rounding
 * a figure gets.
 */
export function roundedDigits(value: number, places: number): string {
  const [n, d] = fraction(value);
  const scale = 10n ** BigInt(places);
  const abs = n < 0n ? -n : n;
  const units = (2n * abs * scale + d) / (2n * d);
  const text = units.toString().padStart(places + 1, '0');
  const digits = places ? `${text.slice(0, -places)}.${text.slice(-places)}` : text;
  return n < 0n && units > 0n ? `-${digits}` : digits;
}

/** A figure as the page shows it to the cent, half up: 32493.745 is 32493.75. */
export const toCents = (value: number): number => Number(roundedDigits(value, 2));

function exactTerm(term: WorkingTerm): Fraction {
  if (term.kind !== 'share') return fraction(term.value);
  const [pn, pd] = fraction(term.percent);
  const [bn, bd] = fraction(term.base);
  return reduce([pn * bn, 100n * pd * bd]);
}

const termNumber = (term: WorkingTerm) =>
  term.kind === 'share' ? (term.percent / 100) * term.base : term.value;

export function termValue(term: WorkingTerm): number {
  return Number.isFinite(termNumber(term)) ? toNumber(exactTerm(term)) : termNumber(term);
}

/**
 * The number a working comes to. This is how the worksheet computes each
 * figure. A working that cannot come to a number (a division by zero, or a
 * term too large to count) comes to Infinity or NaN, which the worksheet
 * shows as missing.
 */
export function evaluateWorking(w: Working): number {
  const terms = [w.start, ...w.steps.map((step) => step.term)];
  if (
    !terms.every((term) => Number.isFinite(termNumber(term))) ||
    w.steps.some(({ op, term }) => op === '÷' && termNumber(term) === 0)
  ) {
    let result = termNumber(w.start);
    for (const { op, term } of w.steps) {
      const value = termNumber(term);
      result = op === '×' ? result * value : op === '÷' ? result / value : result + value;
    }
    return result;
  }
  let [n, d] = exactTerm(w.start);
  for (const { op, term } of w.steps) {
    const [tn, td] = exactTerm(term);
    if (op === '×') [n, d] = reduce([n * tn, d * td]);
    else if (op === '÷') [n, d] = reduce([n * td, d * tn]);
    else [n, d] = reduce([n * td + tn * d, d * td]);
  }
  return toNumber([n, d]);
}

/**
 * Every digit the number has, up to ten places, so the line can be checked
 * by hand: 37.5 hours stays 37.5, and $26.5 is written $26.50.
 */
const numberText = (value: number, cents = false) => {
  const fraction = !Number.isInteger(value);
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: cents && fraction ? 2 : 0,
    maximumFractionDigits: 10,
  }).format(value);
};

function termText(term: WorkingTerm, symbol: string): string {
  switch (term.kind) {
    case 'money':
      return `${symbol}${numberText(term.value, true)}${term.once ? ' once' : ''}`;
    case 'number':
      return numberText(term.value);
    case 'share':
      return `${numberText(term.percent)}% of ${term.of}`;
    case 'figure':
      return term.name;
  }
}

const stepsText = (steps: readonly WorkingStep[], symbol: string) =>
  steps.map(({ op, term }) => `${op} ${termText(term, symbol)}`).join(' ');

/** A figure that is the number as typed. */
export const AS_WRITTEN = 'as written';

/** "$800 × 52 ÷ 12", or "as written" for a figure that is the visitor's own number. */
export function workingText(w: Working, symbol = '$'): string {
  if (w.steps.length === 0 && w.start.kind === 'money') return AS_WRITTEN;
  return [termText(w.start, symbol), stepsText(w.steps, symbol)].filter(Boolean).join(' ');
}

/**
 * The working for a figure given as a range, written once: "$44,000 to
 * $48,000, each ÷ 52 ÷ 40". Both ends always take the same steps, because
 * only the base pay differs between them.
 */
export function rangeWorkingText(low: Working, high: Working | null, symbol = '$'): string {
  const lowText = workingText(low, symbol);
  if (!high) return lowText;
  const highText = workingText(high, symbol);
  if (lowText === highText) return lowText;
  const steps = stepsText(low.steps, symbol);
  if (steps === stepsText(high.steps, symbol)) {
    return `${termText(low.start, symbol)} to ${termText(high.start, symbol)}, each ${steps}`;
  }
  return `${lowText}, and ${highText}`;
}
