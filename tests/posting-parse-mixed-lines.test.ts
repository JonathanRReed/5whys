import { describe, expect, it } from 'vitest';
import { parsePosting, splitConditions } from '../src/lib/posting';

describe('a line that mixes a qualification and a hiring condition', () => {
  it('keeps the qualification and routes only the condition', () => {
    const text =
      'Requirements\nMust have: Proficiency with Microsoft Excel; ability to lift 25 pounds.';
    const parsed = parsePosting(text);
    const { requirements, conditions } = splitConditions(parsed.requirements);
    expect(requirements.map((r) => r.text)).toEqual(['Proficiency with Microsoft Excel']);
    expect(conditions.map((r) => r.text)).toEqual(['ability to lift 25 pounds.']);
    for (const r of parsed.requirements) {
      expect(text.slice(r.span?.start, r.span?.end)).toContain(r.text.replace(/\.$/, ''));
    }
    expect(requirements[0].section).toBe('required');
    expect(conditions[0].section).toBe('required');
  });

  it('keeps a named skill on its own beside a condition', () => {
    const text = 'Requirements\n- SQL; ability to lift 25 pounds.';
    const { requirements, conditions } = splitConditions(parsePosting(text).requirements);
    expect(requirements.map((r) => r.text)).toEqual(['SQL']);
    expect(conditions.map((r) => r.text)).toEqual(['ability to lift 25 pounds.']);
    expect(text.slice(requirements[0].span?.start, requirements[0].span?.end)).toBe('SQL');
  });

  it('leaves a bullet that is one thought as one line', () => {
    const parsed = parsePosting('Requirements\n• No experience required; we will train you');
    expect(parsed.requirements.map((r) => r.text)).toEqual([
      'No experience required; we will train you',
    ]);
  });
});

describe('differently marked bullets at the same indent', () => {
  it('reads each as its own requirement', () => {
    const parsed = parsePosting(
      'Qualifications\n• Proficiency in Microsoft Excel\n◦ Experience with SQL\n▪ Knowledge of document control'
    );
    expect(parsed.requirements.map((r) => r.text)).toEqual([
      'Proficiency in Microsoft Excel',
      'Experience with SQL',
      'Knowledge of document control',
    ]);
  });

  it('still nests them under a line that introduces a list', () => {
    const parsed = parsePosting(
      'Qualifications\n• Experience with one of the following:\n◦ Python\n◦ SQL'
    );
    expect(parsed.requirements).toHaveLength(1);
    expect(parsed.requirements[0].text).toContain('Python');
    expect(parsed.requirements[0].text).toContain('SQL');
  });
});
