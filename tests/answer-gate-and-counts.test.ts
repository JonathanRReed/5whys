import { afterEach, describe, expect, it } from 'vitest';
import { findPlaceholders } from '../src/lib/desk-checks';
import { answerWordCount, isRealAnswer, setWordBreakerForTests } from '../src/lib/non-answer';
import { deliveryFacts } from '../src/lib/speech/facts';

afterEach(() => setWordBreakerForTests(true));

describe('the answer gate', () => {
  it.each([true, false])('counts a long real word (word breaker: %s)', (breaker) => {
    setWordBreakerForTests(breaker);
    expect(answerWordCount('Krankenhausverwaltungsinformationssysteme interessieren mich.')).toBe(
      3
    );
    expect(isRealAnswer('Krankenhausverwaltungsinformationssysteme interessieren mich.')).toBe(
      true
    );
  });

  it('still reads real answers that have numbers or "have" in them', () => {
    expect(isRealAnswer('I have two jobs')).toBe(true);
    expect(isRealAnswer('I want 2 kids')).toBe(true);
    expect(isRealAnswer('Since 2019 I have tutored')).toBe(true);
  });

  it('still drops a held key or a repeated mash, however long', () => {
    expect(answerWordCount('x'.repeat(200))).toBe(0);
  });
});

describe('nothing left to fill in', () => {
  it('finds a long bracketed placeholder', () => {
    const long = '[your full first and last name as used on your actual application form]';
    expect(findPlaceholders(`Sincerely,\n${long}`)).toEqual([long]);
    expect(findPlaceholders('Sincerely,\n[your name]')).toEqual(['[your name]']);
  });
});

describe('rehearsal word count', () => {
  const count = (text: string) => deliveryFacts({ text, durationSeconds: 60 }).wordCount;

  it('does not split a word typed with combining marks', () => {
    const decomposed = 'école résumé written';
    expect(count(decomposed)).toBe(3);
    expect(count('école résumé written')).toBe(3);
  });

  it('does not count a Chinese, Japanese or Korean answer as one word', () => {
    expect(count('我喜歡用數據幫助醫院的病人')).toBeGreaterThan(1);
    expect(count('私はデータで病院を助けたいです')).toBeGreaterThan(1);
    expect(count('저는 데이터로 병원을 돕고 싶어요')).toBeGreaterThan(1);
  });

  it('keeps counting English the same way', () => {
    expect(count("I'd like to help, so I'm here.")).toBe(7);
  });
});
