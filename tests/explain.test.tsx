import { describe, expect, it } from 'vitest';
import { GLOSSARY } from '../src/lib/glossary';

describe('plain-word explanations', () => {
  it('keeps every meaning to one or two short sentences in the house voice', () => {
    for (const [key, entry] of Object.entries(GLOSSARY)) {
      expect(entry.means.split(/\s+/).length, key).toBeLessThanOrEqual(24);
      expect(`${entry.term} ${entry.means}`, key).not.toMatch(/—|!/);
    }
  });
});
