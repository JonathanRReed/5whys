import { expect, it } from 'vitest';
import { detectResumeStructure } from '../src/lib/resume-game';

it('recognizes a heading on the first line rather than calling it contact information', () => {
  const parsed = detectResumeStructure('EXPERIENCE\n• Built a reporting workflow');
  expect(parsed.skipped.heading).toBe(1);
  expect(parsed.skipped.contact).toBe(0);
});
