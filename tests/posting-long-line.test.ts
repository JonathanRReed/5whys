import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parsePosting } from '../src/lib/posting';
import { extractTermsWithClauses } from '../src/lib/posting/match';
import { SAMPLE_POSTING } from '../src/lib/posting/sample';

// A posting pasted as one long paragraph used to freeze the tab: the term
// extractor compared every keyword hit with every token.
const TOKENS = 100_000;
const longLines: [string, string][] = [
  ['one keyword', 'python '.repeat(TOKENS)],
  ['one word', 'form '.repeat(TOKENS)],
  ['capitalized list', 'Excel, '.repeat(TOKENS)],
  ['clauses', 'Python and SQL; '.repeat(TOKENS / 3)],
  ['duties', 'Manage budgets and track invoices, '.repeat(TOKENS / 5)],
];

/** The faster of up to two runs, so a busy test machine does not fail a linear parse. */
function timed(run: () => void): number {
  let best = Number.POSITIVE_INFINITY;
  for (let attempt = 0; attempt < 2 && best >= 2000; attempt++) {
    const started = performance.now();
    run();
    best = Math.min(best, performance.now() - started);
  }
  return best;
}

describe('a posting pasted as one long line', () => {
  for (const [name, text] of longLines) {
    it(`parses ${TOKENS.toLocaleString('en-US')} tokens of ${name} in well under 2 seconds`, () => {
      expect(timed(() => parsePosting(text))).toBeLessThan(2000);
      expect(timed(() => extractTermsWithClauses(text))).toBeLessThan(2000);
    });
  }
});

const fixtureDir = path.join(import.meta.dirname, 'fixtures', 'postings');
const postings: [string, string][] = [
  ['sample', SAMPLE_POSTING],
  ...readdirSync(fixtureDir)
    .filter((name) => name.endsWith('.txt'))
    .sort()
    .map((name): [string, string] => [name, readFileSync(path.join(fixtureDir, name), 'utf8')]),
];

describe('term extraction on ordinary postings', () => {
  it('reads the fixtures the same way as before', () => {
    const read = postings.map(([name, text]) => {
      const parsed = parsePosting(text);
      return {
        name,
        requirements: parsed.requirements.map((r) => {
          const extracted = extractTermsWithClauses(r.text);
          return {
            text: r.text,
            section: r.section,
            span: r.span,
            terms: extracted.terms.map((t) => [t.key, t.shape, t.span.start, t.span.end]),
            weak: extracted.weakTerms.map((t) => t.key),
            clauses: extracted.clauses.map((c) => [
              c.span.start,
              c.span.end,
              c.alternatives,
              c.terms.map((t) => t.key),
            ]),
          };
        }),
        setAside: parsed.setAside.map((s) => [s.text.slice(0, 80), s.reason]),
      };
    });
    expect(read).toMatchSnapshot();
  });
});
