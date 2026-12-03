import { describe, expect, it } from 'vitest';
import { findNumbers, scoreParts } from '../src/lib/resume-game/scoring';

/** action / work / result / measure, as the page shows them. */
const parts = (line: string) => Object.values(scoreParts(line)).map((part) => part.points);
const measures = (line: string) =>
  findNumbers(line)
    .filter((n) => n.kind === 'measure')
    .map((n) => n.text);

describe('phone numbers and dates are not measures', () => {
  it.each([
    'Updated (312)555-0198 hotline listing in the clinic directory.',
    'Updated 3125550198 hotline listing in the clinic directory.',
    'Updated +44 20 7946 0958 hotline listing in the clinic directory.',
    'Updated 312-555-0198 hotline listing in the clinic directory.',
    'Printed 2025-03-14 orientation badges.',
    'Printed 03-14-2025 orientation badges.',
    'Printed 2025/03/14 orientation badges.',
  ])('%s earns no measure points', (line) => {
    expect(measures(line)).toEqual([]);
    expect(scoreParts(line).measure.points).toBe(0);
  });

  it('reads a year followed by a comma as a year', () => {
    for (const line of [
      'In 2024, managed the front desk.',
      'Since 2023, managed the front desk.',
      'Managed the front desk in 2022, 2023, and 2024.',
    ]) {
      expect(measures(line)).toEqual([]);
      expect(scoreParts(line).measure.points).toBe(0);
    }
    // The comma that ends a count is not part of it either.
    expect(measures('Sold 2,000 tickets, the most in the club.')).toEqual(['2,000 tickets']);
    expect(measures('Raised $1,450, all of it for the pantry.')).toEqual(['$1,450']);
  });

  it('still counts an ordinary number beside them', () => {
    expect(measures('Answered 40 calls a night on the (312)555-0198 hotline.')).toEqual([
      '40 calls',
    ]);
    expect(measures('Raised $1,450 for the campus food pantry.')).toEqual(['$1,450']);
    expect(measures('Cut wait times by 15%.')).toEqual(['15%']);
  });
});

describe('a change that did not happen earns nothing', () => {
  it('reads "Cut waiting time targets were discussed" as a subject, not an action', () => {
    const [action, , result] = parts(
      'Cut waiting time targets were discussed during the planning meeting.'
    );
    expect(result).toBe(0);
    expect(action).toBeLessThan(20);
  });

  it('reads "Stock market weekly price reports" as a noun phrase', () => {
    expect(parts('Stock market weekly price reports.')).toEqual([0, 10, 0, 0]);
  });

  it('still scores the verbs those words can be', () => {
    expect(parts('Stock weekly orders in the campus pharmacy.')).toEqual([20, 25, 0, 0]);
    expect(parts('Cut merchandise returns by 0.5% during the quarter.')).toEqual([20, 10, 40, 15]);
    expect(parts('Reduced average intake wait time by 24%.')).toEqual([20, 25, 40, 15]);
  });
});

describe('what the rubric already promises', () => {
  it('gives a later verb after an opening time phrase the later-verb points', () => {
    expect(parts('During the fall term, I reconciled county grant invoices before close.')).toEqual(
      [10, 25, 0, 0]
    );
  });

  it('gives a present-tense "so" clause the aim points', () => {
    expect(
      parts('Prepared weekly festival outreach materials so the office runs smoothly.')
    ).toEqual([20, 25, 15, 0]);
  });

  it('counts full-width and Arabic-Indic digits as the digits they are', () => {
    expect(parts('Completed ２０ support calls during evening shifts.')).toEqual([20, 25, 0, 15]);
    expect(parts('Completed ٢٠ support calls during evening shifts.')).toEqual([20, 25, 0, 15]);
    expect(measures('Completed ٢٠ support calls during evening shifts.')).toEqual(['٢٠ support']);
  });

  it('scores a line that starts with an emoji or bullet glyph on the words after it', () => {
    expect(parts('🧮 Reconciled county grant invoices before close.')).toEqual([20, 25, 0, 0]);
    expect(parts('✅ Reconciled county grant invoices before close.')).toEqual([20, 25, 0, 0]);
    expect(parts('➤ Reconciled county grant invoices before close.')).toEqual([20, 25, 0, 0]);
    expect(parts('<b>Reconciled county grant invoices before close.</b>')).toEqual([0, 10, 0, 0]);
  });
});

describe('a noun reading needs the noun', () => {
  it('scores "File names and addresses" as the verb File', () => {
    expect(parts('File names and addresses by postcode for the volunteer directory.')[0]).toBe(20);
    expect(parts('File names were standardized across the shared drive.')[0]).toBeLessThan(20);
  });

  it('reads "File" as a noun when the line’s verb comes later, in passive form', () => {
    expect(parts('File names and addresses were standardized.')[0]).toBeLessThan(20);
    expect(parts('File names and addresses by postcode for the volunteer directory.')[0]).toBe(20);
  });

  it('reads a year after "for" as a date, even before a plural noun', () => {
    expect(measures('Designed signs for 2026 elections.')).toEqual([]);
    expect(scoreParts('Designed signs for 2026 elections.').measure.points).toBe(0);
    expect(measures('Designed a filing workflow for 2026 invoices.')).toEqual([]);
    expect(measures('Prepared invoice summaries for the 2024 season.')).toEqual([]);
    expect(measures('Mentored first-year students for 2026 graduates.')).toEqual([]);
  });
});
