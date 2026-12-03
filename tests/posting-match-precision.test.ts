import { describe, expect, it } from 'vitest';
import { findRequirementEvidence } from '../src/lib/posting/evidence';
import { extractRequirementTerms, findVariant } from '../src/lib/posting/match';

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

describe('named terms at the edges of a word', () => {
  const terms = (text: string) =>
    extractRequirementTerms(text).map((term) => ({ key: term.key, variants: term.variants }));

  it('reads ".net" in lower case as .NET, not the word "net"', () => {
    expect(terms('Experience with .net')).toEqual([
      { key: '.net', variants: ['.net', 'asp.net', 'dotnet'] },
    ]);
  });

  it('reads .NET in any case, alone or among other words', () => {
    for (const text of ['.NET', '.net', 'EXPERIENCE WITH .NET', '.NET and SQL']) {
      expect(terms(text)[0], text).toEqual({
        key: '.net',
        variants: ['.net', 'asp.net', 'dotnet'],
      });
      expect(terms(text).map((term) => term.key)).not.toContain('net');
    }
  });

  it('does not find SQL inside a word with an accent, composed or not', () => {
    for (const text of ['Experience with PréSQL', 'Experience with PréSQL']) {
      expect(terms(text).map((term) => term.key)).not.toContain('sql');
    }
  });

  it('keeps SQL to SQL and its products, and lets "databases" stay wide', () => {
    const sql = terms('Experience with SQL').find((term) => term.key === 'sql');
    expect(sql?.variants).not.toContain('database');
    expect(sql?.variants).not.toContain('databases');
    const databases = terms('Experience with databases')[0];
    expect(databases.variants).toEqual(expect.arrayContaining(['sql', 'database', 'mysql']));
  });

  it('reads Go as a language when it is used to build software', () => {
    expect(terms('Use Go to develop microservices').map((term) => term.key)).toContain('go');
    expect(terms('Go to the warehouse each morning').map((term) => term.key)).not.toContain('go');
  });
});
