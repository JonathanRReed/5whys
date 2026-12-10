import { describe, expect, it } from 'vitest';
import { findRequirementEvidence } from '../src/lib/posting/evidence';
import { extractRequirementTerms, findVariant } from '../src/lib/posting/match';

const evidence = (need: string, have: string) =>
  findRequirementEvidence(need, `Experience\n${have}`);

describe('distinguishing evidence', () => {
  it('requires Python or R when data analysis is the purpose', () => {
    const requirement = 'Python or R for data analysis';
    const result = findRequirementEvidence(
      requirement,
      'Cleaned survey data in Excel and built pivot tables for a faculty study'
    );
    expect(result.state).toBe('none');
    expect(result.excerpts).toEqual([]);
    expect(result.parts.map((part) => part.label)).toEqual(['Python or R']);
    expect(
      findRequirementEvidence(requirement, 'Built a Python script to analyze survey data').state
    ).toBe('evidence');
    expect(evidence(requirement, 'Analyzed survey data in R.').state).toBe('evidence');
  });

  it.each([
    [
      'Build dashboards using Tableau or Power BI',
      'Built dashboards in Excel for the campus food pantry.',
      'Built dashboards in Tableau for the campus food pantry.',
    ],
    [
      'Experience with Photoshop or Illustrator for social media posts',
      'Designed social media posts in Canva for the student newspaper.',
      'Designed social media posts in Illustrator for the student newspaper.',
    ],
    [
      'Use Python or R to analyze survey data',
      'Analyzed survey data with pivot tables for my capstone.',
      'Analyzed survey data using Python for my capstone.',
    ],
    [
      'Python or R (data analysis)',
      'Analyzed survey data in Excel for my capstone.',
      'Analyzed survey results in R for my capstone.',
    ],
    [
      'Use Python or R scripting',
      'Automated lab backups with Bash scripting.',
      'Automated lab backups with a Python script.',
    ],
  ])('requires a listed option for "%s"', (requirement, unrelated, matching) => {
    expect(evidence(requirement, unrelated).state).toBe('none');
    expect(evidence(requirement, matching).state).toBe('evidence');
  });

  it('credits a peer skill as an explicit alternative to a named credential', () => {
    expect(
      evidence('Healthcare billing or HIPAA', 'Helped with healthcare billing as a volunteer.')
        .state
    ).toBe('evidence');
  });

  it('does not substitute a library or framework for a named language', () => {
    expect(
      evidence('Python or R for data analysis', 'Used pandas to clean survey data.').state
    ).toBe('none');
    expect(evidence('Experience with JavaScript', 'Built a club website in React.').state).toBe(
      'none'
    );
    expect(evidence('Experience with JavaScript', 'Wrote JS for the club website.').state).toBe(
      'evidence'
    );
  });

  it('keeps a separate named ask required alongside alternatives', () => {
    const requirement = 'Experience with Excel and Tableau or Power BI';
    expect(
      evidence(requirement, 'Built a Tableau dashboard for the campus food pantry.').state
    ).toBe('partial');
    expect(
      evidence(requirement, 'Used Microsoft Excel and Power BI for the campus food pantry.').state
    ).toBe('evidence');
  });

  it('does not show a duty that names both Excel and SQL from Excel alone', () => {
    const requirement = 'Use Excel and SQL';
    expect(evidence(requirement, 'Used Excel for the student newspaper.').state).toBe('partial');
    expect(evidence(requirement, 'Used Excel and SQL for the student newspaper.').state).toBe(
      'evidence'
    );
  });

  it('does not give credit for generic nouns standing alone', () => {
    for (const word of ['data', 'analysis', 'team', 'work']) {
      for (const requirement of [word, word.toUpperCase()]) {
        expect(evidence(requirement, `Handled ${word} for the campus food pantry.`).state).toBe(
          'not-checkable'
        );
      }
    }
  });
});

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

  it('reads .NET in any case, alone or among other words', () => {
    for (const text of ['.NET', '.net', 'EXPERIENCE WITH .NET', '.NET and SQL']) {
      expect(terms(text)[0], text).toEqual({
        key: '.net',
        variants: ['.net', 'asp.net', 'dotnet'],
      });
      expect(terms(text).map((term) => term.key)).not.toContain('net');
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
