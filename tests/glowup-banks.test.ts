import { describe, expect, it } from 'vitest';
import { getGeneralQuestions, QUESTION_BANK, resolveQuestionText } from '../src/lib/glowup-banks';

describe('glowup-banks question bank lookups', () => {
  it('resolves question IDs and custom text strings using resolveQuestionText', () => {
    expect(resolveQuestionText('q-intro')).toBe('Tell me about yourself.');
    const customPrompt = 'How do you handle unexpected production outages?';
    expect(resolveQuestionText(customPrompt)).toBe(customPrompt);
  });
});

it('returns independent skill lists so callers cannot mutate the question bank index', () => {
  const expected = QUESTION_BANK.filter((question) => question.skillIds.includes('general'));
  const first = getGeneralQuestions();
  first.splice(0, first.length);
  expect(getGeneralQuestions()).toEqual(expected);
});
