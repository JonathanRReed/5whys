import { describe, expect, it } from 'vitest';
import { proofWords } from '../src/lib/resume-game/marks';
import { resultStart, scoreParts } from '../src/lib/resume-game/scoring';

const under = (original: string, current: string, part: string) =>
  proofWords(original, current)
    .filter((word) => word.parts.includes(part as never))
    .map((word) => word.text)
    .join(' ');

describe('proofreader marks on a resume line', () => {
  it('strikes what was cut and writes in what is new', () => {
    const words = proofWords(
      'Responsible for stocking shelves',
      'Stocked shelves for 3 aisles each night'
    );
    const of = (change: string) =>
      words.filter((word) => word.change === change).map((word) => word.text);
    expect(of('cut')).toEqual(['Responsible', 'for', 'stocking']);
    expect(of('added')).toContain('Stocked');
    expect(of('same')).toContain('shelves');
  });

  it('does not call a word new over a full stop or a capital', () => {
    const words = proofWords('- stocked shelves', 'Stocked shelves.');
    expect(words.every((word) => word.change === 'same')).toBe(true);
  });

  it('brackets each part under the words that earned it', () => {
    const line =
      'Reorganized the supply closet so volunteers found kits faster, saving 2 hours a week';
    expect(under(line, line, 'action')).toBe('Reorganized');
    expect(under(line, line, 'work')).toBe('the supply closet');
    expect(under(line, line, 'result')).toMatch(/^so volunteers found/);
    expect(under(line, line, 'measure')).toBe('2 hours');
  });

  it('gives a stated result its own bracket when the line opens with a change', () => {
    const line = 'Cut checkout waits by 3 minutes so lines stayed short';
    expect(under(line, line, 'work')).toBe('checkout waits by 3 minutes');
    expect(under(line, line, 'result')).toBe('so lines stayed short');
  });

  it('brackets nothing for a part that earned nothing', () => {
    const line = 'Stocked shelves';
    const parts = scoreParts(line);
    expect(parts.result.points).toBe(0);
    expect(parts.measure.points).toBe(0);
    expect(under(line, line, 'result')).toBe('');
    expect(under(line, line, 'measure')).toBe('');
    expect(resultStart(line)).toBe(-1);
  });

  it('keeps struck words out of every bracket', () => {
    const words = proofWords('Helped with the 40 person food drive', 'Packed food boxes');
    for (const word of words) {
      if (word.change === 'cut') expect(word.parts).toEqual([]);
    }
  });
});
