/** How Pay writes money, shared with the dashboard so a figure reads the same in both. */
import { roundedDigits } from './pay-working';

export const NEEDS_MORE = 'Needs more detail';

/**
 * An amount rounded once, half up, from its exact value: $15.045 is $15.05.
 * Intl reads the rounded digits as a decimal string, so it rounds nothing.
 */
const amountText = (value: number, cents = false) => {
  const places = cents ? 2 : 0;
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: places,
    maximumFractionDigits: places,
  }).format(roundedDigits(value, places) as `${number}`);
};

/**
 * An amount in the currency typed with the base pay, followed by what it is
 * for: "an hour", "a week", "a year", or "over 10 weeks".
 */
export const money = (value: number | null, per: string, symbol = '$', cents = false) =>
  value === null ? NEEDS_MORE : `${symbol}${amountText(value, cents)} ${per}`;

/**
 * True when an amount, rounded to the cent, is not a whole number of
 * dollars. Base pay and overtime are then printed to the cent, because the
 * lines below are worked from them.
 */
export const hasCents = (...values: Array<number | null | undefined>) =>
  values.some((value) => typeof value === 'number' && !roundedDigits(value, 2).endsWith('.00'));

/**
 * An amount, or both ends of a range when the posting gave one: "$21.15 to
 * $23.08 an hour". The top is shown only when it is known and higher.
 */
export const moneyRange = (
  low: number | null,
  high: number | null | undefined,
  per: string,
  symbol = '$',
  cents = false
) =>
  low === null
    ? NEEDS_MORE
    : typeof high === 'number' && high > low
      ? `${symbol}${amountText(low, cents)} to ${symbol}${amountText(high, cents)} ${per}`
      : money(low, per, symbol, cents);
