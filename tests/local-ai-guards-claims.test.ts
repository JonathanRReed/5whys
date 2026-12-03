import { describe, expect, it } from 'vitest';
import { createProviderRegistry, rewriteBullet } from '../src/lib/local-ai';
import { findInventedClaims, looksLikeRating } from '../src/lib/local-ai/guards';

const ordinary = 'Reviewed 10 grant forms each week.';
const claimed = (original: string, rewrite: string) =>
  findInventedClaims(original, rewrite).map((claim) => claim.text);

describe('a rewrite keeps every quantity as the visitor wrote it', () => {
  it.each([
    ['Cut review time by 10 hours.', 'Cut review time by 10 minutes.'],
    [ordinary, 'Reviewed 10 grant forms each day.'],
    ['Reviewed 10 reports and 20 invoices.', 'Reviewed 20 reports and 10 invoices.'],
    [ordinary, 'Reviewed 10x more grant forms each week.'],
    [ordinary, 'Reviewed 10× more grant forms each week.'],
    [ordinary, 'Reviewed １２ grant forms each week.'],
    [ordinary, 'Reviewed ١٢ grant forms each week.'],
    [ordinary, 'Reviewed one grant form each week.'],
  ])('flags %s -> %s', (original, rewrite) => {
    const claims = findInventedClaims(original, rewrite);
    expect(claims.length).toBeGreaterThan(0);
    for (const claim of claims) expect(rewrite.slice(claim.start, claim.end)).toBe(claim.text);
  });

  it('strikes the changed words, as written', () => {
    expect(claimed(ordinary, 'Reviewed １２ grant forms each week.')).toEqual(['１２']);
    expect(claimed('Cut review time by 10 hours.', 'Cut review time by 10 minutes.')).toEqual([
      '10',
    ]);
  });

  it('still reads "one" as a pronoun where it is one', () => {
    expect(claimed(ordinary, 'Reviewed grant forms, one of the weekly tasks.')).toEqual([]);
    expect(claimed(ordinary, 'Reviewed 10 grant forms each week, one at a time.')).toEqual([]);
  });
});

describe('a rewrite names no one and nothing the visitor did not', () => {
  it('flags a known tool written in lower case', () => {
    expect(claimed(ordinary, 'Reviewed grant forms in quickbase.')).toEqual(['quickbase']);
    expect(claimed(ordinary, 'Reviewed grant forms in airtable.')).toEqual(['airtable']);
  });

  it('does not check a script without capitals for names, a known limit', () => {
    // Without a dictionary a new name cannot be told from a reworded phrase.
    expect(claimed(ordinary, 'Reviewed grant forms at 岩田商事.')).toEqual([]);
    expect(claimed('Reviewed forms at 岩田商事.', 'Reviewed forms for 岩田商事.')).toEqual([]);
  });

  it('flags a new name that opens the sentence', () => {
    expect(claimed(ordinary, 'Acme grant forms were reviewed weekly.')).toContain('Acme');
    expect(claimed(ordinary, 'Grant forms were reviewed each week.')).toEqual([]);
  });

  it('flags a full name put together from two people', () => {
    expect(
      claimed('Reviewed forms for Sarah Lee and Mateo Garcia.', 'Reviewed forms for Sarah Garcia.')
    ).toEqual(['Sarah Garcia']);
    expect(
      claimed(
        'Reviewed forms for Sarah Lee and Mateo Garcia.',
        'Reviewed forms for Mateo Garcia and Sarah Lee.'
      )
    ).toEqual([]);
  });
});

describe('faithful rewrites stay clean', () => {
  it.each([
    [ordinary, 'Reviewed 10 grant forms each week.'],
    [ordinary, 'Each week, reviewed 10 grant forms.'],
    [ordinary, 'Reviewed ten grant forms each week.'],
    ['Reviewed ten grant forms.', 'Reviewed 10 grant forms.'],
    ['Reduced errors by 8%.', 'Reduced errors eight percent.'],
    ['Reduced errors by 8%.', 'Reduced errors by 8 percent.'],
    ['Reduced errors by eight percent.', 'Reduced errors by 8%.'],
    ['Saved $400 on paper.', 'Saved 400 dollars on paper.'],
    [ordinary, 'Reviewed １０ grant forms each week.'],
    ['Reviewed 2000000 reports.', 'Reviewed 2M reports.'],
    ['Reviewed 5,000 records.', 'Reviewed 5k records.'],
    ['Reviewed 1.5 million records.', 'Reviewed 1.5M records.'],
    ['Used Microsoft Excel to review grant forms.', 'Reviewed grant forms in Excel.'],
    [ordinary, 'Reviewed 10 grant forms weekly.'],
    ['Cut review time by 10 hours a week.', 'Cut weekly review time by 10 hours.'],
    ['Reviewed 10 reports and 20 invoices.', 'Reviewed 20 invoices and 10 reports.'],
  ])('%s -> %s', (original, rewrite) => {
    expect(claimed(original, rewrite)).toEqual([]);
  });
});

describe('a model never scores', () => {
  it.each(['A+', 'B', 'Grade: A-', 'A+.'])('rejects %s as a rewrite', (text) => {
    expect(looksLikeRating(text)).toBe(true);
  });

  it('keeps a line that mentions a grade level', () => {
    expect(looksLikeRating('Graded A-level essays for the tutoring center.')).toBe(false);
    expect(looksLikeRating('Reviewed 10 grant forms each week.')).toBe(false);
  });

  it('falls back to the rules when a model returns a letter grade', async () => {
    const registry = createProviderRegistry([
      {
        id: 'grader',
        source: 'browser-model',
        isReady: async () => true,
        generate: async () => 'A+',
        dispose: () => {},
      },
    ]);
    const result = await rewriteBullet({ line: ordinary }, { registry });
    expect(result.source).toBe('rules');
    expect(result.value.rewrite).not.toBe('A+');
  });
});
