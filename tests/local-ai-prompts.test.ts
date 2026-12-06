import { describe, expect, it } from 'vitest';
import {
  buildFollowUpWhyPrompt,
  buildInterviewFollowUpPrompt,
  buildLikelyQuestionsPrompt,
  buildMessageVariantsPrompt,
  buildRewriteBulletPrompt,
  buildTranslateWordingPrompt,
  type ModelPrompt,
} from '../src/lib/local-ai';

const builders: [string, () => ModelPrompt][] = [
  ['rewriteBullet', () => buildRewriteBulletPrompt({ line: 'Responsible for the club Instagram' })],
  [
    'followUpWhy',
    () =>
      buildFollowUpWhyPrompt({
        track: 'interest',
        topic: 'Biology',
        answers: ['The part where a tiny mechanism explains a huge visible thing.'],
      }),
  ],
  [
    'likelyQuestions',
    () =>
      buildLikelyQuestionsPrompt({
        jobTitle: 'Data analyst intern',
        company: 'Northwind',
        requirements: ['Experience with SQL', 'Comfort presenting findings'],
      }),
  ],
  [
    'messageVariants',
    () =>
      buildMessageVariantsPrompt({
        opener: 'Last spring I ran the campus radio Instagram.',
        role: 'Marketing intern',
        company: 'Northwind',
        contactName: 'Priya',
      }),
  ],
  [
    'translateWording',
    () =>
      buildTranslateWordingPrompt({
        phrase: 'I trained everyone on the new system',
        postingTerms: ['change management', 'onboarding'],
      }),
  ],
  [
    'interviewFollowUp',
    () =>
      buildInterviewFollowUpPrompt({
        question: 'Tell me about a team project.',
        answer: 'We built an app for class.',
      }),
  ],
];

describe.each(builders)('%s prompt', (_name, build) => {
  it('matches its snapshot', () => {
    expect(build()).toMatchSnapshot();
  });
});

describe('prompt inputs', () => {
  it('clips long fields so a prompt stays short', () => {
    const prompt = buildRewriteBulletPrompt({ line: 'word '.repeat(2000) });
    expect(prompt.user.length).toBeLessThan(1300);
  });

  it('caps the number of requirements', () => {
    const requirements = Array.from({ length: 50 }, (_, i) => `Requirement ${i}`);
    const prompt = buildLikelyQuestionsPrompt({ requirements });
    expect(prompt.user.split('\n').filter((line) => line.startsWith('- '))).toHaveLength(20);
  });

  it('names the rejected claims on retry', () => {
    const prompt = buildRewriteBulletPrompt({ line: 'x' }, { claims: ['40%', 'Hootsuite'] });
    expect(prompt.system).toContain('40%, Hootsuite');
  });
});
