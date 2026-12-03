import { describe, expect, it } from 'vitest';
import { findRequirementEvidence } from '../src/lib/posting/evidence';
import { findVariant } from '../src/lib/posting/match';

const evidence = (need: string, have: string) =>
  findRequirementEvidence(need, `Experience\n${have}`);

describe('SQL is its own skill', () => {
  it('does not read NoSQL or MongoDB as SQL', () => {
    expect(evidence('Experience with SQL.', 'Used NoSQL for a school project.').state).toBe('none');
    expect(evidence('Experience with SQL.', 'Used MongoDB for a school project.').state).toBe(
      'none'
    );
  });

  it('still reads SQL and its dialects as SQL', () => {
    expect(evidence('Experience with SQL.', 'Wrote SQL queries for a school project.').state).toBe(
      'evidence'
    );
    expect(evidence('Experience with SQL.', 'Used PostgreSQL for a school project.').state).toBe(
      'evidence'
    );
  });
});

describe('short programming language names', () => {
  it('keeps R, Go, C and C# as named asks', () => {
    const cases: [string, string, string][] = [
      ['Experience with R programming.', 'Analyzed survey results in R.', 'r'],
      ['Experience with Go programming.', 'Wrote Go services for the lab.', 'go'],
      ['Experience with C programming.', 'Wrote C firmware for an embedded board.', 'c'],
      ['Experience with C# development.', 'Wrote C# for a project.', 'c#'],
    ];
    for (const [need, have, key] of cases) {
      const result = evidence(need, have);
      expect(result.terms.map((t) => t.key)).toContain(key);
      expect(result.foundTerms.map((t) => t.key)).toContain(key);
      expect(result.state).toBe('evidence');
    }
  });

  it('asks for both languages in an "and" requirement', () => {
    expect(evidence('Experience with R and Python.', 'Used Python for reporting.').state).not.toBe(
      'evidence'
    );
    expect(
      evidence('Experience with Go and Java.', 'Used Java to build a test client.').state
    ).not.toBe('evidence');
    expect(
      evidence('Experience with R and Python.', 'Used R and Python for reporting.').state
    ).toBe('evidence');
  });

  it('does not count C++ as C#', () => {
    expect(evidence('Experience with C# development.', 'Wrote C++ for a project.').state).not.toBe(
      'evidence'
    );
  });

  it('does not make R, Go or C a term outside a programming context', () => {
    const terms = (need: string) => findRequirementEvidence(need, '').terms.map((t) => t.key);
    expect(terms('Ready to go above and beyond for customers.')).not.toContain('go');
    expect(terms('Grade C or better in English 101.')).not.toContain('c');
    expect(terms('Plan A or plan B, R&D, and Section C forms.')).not.toContain('r');
  });
});

describe('.NET', () => {
  it('does not match the ordinary word "net"', () => {
    expect(evidence('Experience with .NET.', 'Used the net for an Internet search.').state).toBe(
      'none'
    );
  });

  it('matches .NET written as .NET', () => {
    expect(evidence('Experience with .NET.', 'Wrote .NET services for a project.').state).toBe(
      'evidence'
    );
  });
});

describe('skill boundaries in Unicode text', () => {
  it('does not find SQL inside a word in another script or with accents', () => {
    for (const text of ['PréSQL', 'SQLéquipe', 'اSQLب']) {
      expect(findVariant('sql', text, text.toLowerCase())).toEqual([]);
    }
    expect(findVariant('sql', 'Écrit SQL, pas NoSQL.', 'écrit sql, pas nosql.')).toHaveLength(1);
  });

  it('keeps the special handling of + and #', () => {
    expect(findVariant('c++', 'Wrote C++ code.', 'wrote c++ code.')).toHaveLength(1);
    expect(findVariant('c#', 'Wrote C# code.', 'wrote c# code.')).toHaveLength(1);
    expect(findVariant('c', 'Wrote C++ code.', 'wrote c++ code.')).toEqual([]);
  });
});
