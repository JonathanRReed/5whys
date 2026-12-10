import type { ExportOptions } from './types';

/** A bullet glyph at the start of a line, with or without a space after it. */
export const LEADING_MARKER = /^\s*(?:[-–•*◦○●▪·]\s*|o\s+)/;
/** A line reduced to its words, for matching a rewrite to the line it replaces. */
export function lineKey(text: string): string {
  return text.replace(LEADING_MARKER, '').replace(/\s+/g, ' ').trim().toLowerCase();
}
type Rewrite = NonNullable<ExportOptions['rewrites']>[number];

/**
 * The rewrites from the game's bullets, in resume order, each bound to the
 * occurrence of its line it came from. Two equal lines under two employers
 * stay two lines: rewriting the first never changes the second.
 */
export function bulletRewrites(
  bullets: readonly { original: string; improved: string; edited?: boolean }[]
): Rewrite[] {
  const seen = new Map<string, number>();
  return bullets.flatMap((bullet) => {
    const key = lineKey(bullet.original);
    const occurrence = seen.get(key) ?? 0;
    seen.set(key, occurrence + 1);
    return bullet.edited && bullet.improved.trim() && key
      ? [{ original: bullet.original, improved: bullet.improved, occurrence }]
      : [];
  });
}
