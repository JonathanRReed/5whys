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

export function termValue(term: WorkingTerm): number {
  return term.kind === 'share' ? (term.percent / 100) * term.base : term.value;
}

/** The number a working comes to. This is how the worksheet computes each figure. */
export function evaluateWorking(w: Working): number {
  let result = termValue(w.start);
  for (const { op, term } of w.steps) {
    const value = termValue(term);
    if (op === '×') result *= value;
    else if (op === '÷') result /= value;
    else result += value;
  }
  return result;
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
