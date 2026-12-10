import { describe, expect, it } from 'vitest';
import { proofWords } from '../src/lib/resume-game/marks';
import { resultStart, scoreParts } from '../src/lib/resume-game/scoring';

const markedWords = (original: string, current: string) => {
  const words = proofWords(original, current);
  if (!words) throw new Error('Expected word marks on a short line');
  return words;
};

const under = (original: string, current: string, part: string) =>
  markedWords(original, current)
    .filter((word) => word.parts.includes(part as never))
    .map((word) => word.text)
    .join(' ');

describe('proofreader marks on a resume line', () => {
  it('strikes what was cut and writes in what is new', () => {
    const words = markedWords(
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
    const words = markedWords('- stocked shelves', 'Stocked shelves.');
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

  it('brackets the stated outcome when an earlier purpose earned no points', () => {
    const line = 'Built a checklist to improve handoffs; reduced missed pickups by 4 a week.';
    expect(scoreParts(line).result.points).toBe(40);
    expect(under(line, line, 'result')).toBe('reduced missed pickups by 4 a week.');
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
    const words = markedWords('Helped with the 40 person food drive', 'Packed food boxes');
    for (const word of words) {
      if (word.change === 'cut') expect(word.parts).toEqual([]);
    }
  });

  it('keeps marks on unchanged lines above the matrix budget', () => {
    const line = `Sorted ${'campus '.repeat(300)}records`;
    expect(proofWords(line, line)).toHaveLength(302);
    expect(proofWords(line, line.replace('Sorted', 'Organized'))).toBeNull();
  });
});
