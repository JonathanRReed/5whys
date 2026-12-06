import { afterEach, describe, expect, it, vi } from 'vitest';
import { uniqueId } from '../src/lib/resume-game/text';

describe('resume record IDs', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('does not collapse UUIDs that share their first eight characters', () => {
    const first = '123e4567-e89b-42d3-a456-426614174000';
    const second = '123e4567-e89b-42d3-a456-426614174001';
    vi.stubGlobal('crypto', {
      randomUUID: vi.fn().mockReturnValueOnce(first).mockReturnValueOnce(second),
    });
    expect(uniqueId('bullet', 0)).toBe(`bullet-0-${first}`);
    expect(uniqueId('bullet', 0)).toBe(`bullet-0-${second}`);
  });

  it('retains the compatibility fallback when randomUUID is unavailable', () => {
    vi.stubGlobal('crypto', {});
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    expect(uniqueId('stored-bullet', 2)).toBe('stored-bullet-2-i');
  });
});
