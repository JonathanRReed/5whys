/**
 * Where each scored part sits in a sentence, so it can be bracketed under the
 * visitor's own words, and what changed between the line as written and the
 * line now. Reads the scoring rules; never feeds them.
 */
import { findNumberSpans, resultStart, type ScoreParts, scoreParts } from './scoring';
import { LEADING_GLYPHS, leadingAction } from './verbs';

export type PartKey = keyof ScoreParts;

export type ProofWord = {
  /** Stable for one sentence: the same word can appear twice. */
  id: string;
  text: string;
  /** Struck from the line as written, or written in since. */
  change: 'same' | 'cut' | 'added';
  /** The parts this word belongs to. Struck words belong to none. */
  parts: PartKey[];
};

const tidy = (line: string) => line.replace(LEADING_GLYPHS, '').replace(/\s+/g, ' ').trim();
/** Punctuation and capitals alone do not make a word new. */
const bare = (word: string) => word.toLowerCase().replace(/[.,;:!?]+$/, '');
const MAX_PROOF_WORDS = 1024;
const MAX_DIFF_CELLS = 65_536;

type Span = [number, number];

function partSpans(text: string): Partial<Record<PartKey, Span>> {
  const parts = scoreParts(text);
  const spans: Partial<Record<PartKey, Span>> = {};
  const opening = leadingAction(text);
  const did = opening ? opening.text.length : 0;
  if (did) spans.action = [0, did];

  // An opening change ("Cut shrink by 2%") covers the work too.
  const found = parts.result.points > 0 ? resultStart(text) : -1;
  const result = found < 0 ? -1 : Math.max(found, did);
  if (result >= 0 && result < text.length) spans.result = [result, text.length];

  if (parts.work.points > 0) {
    spans.work = [did, result > did + 1 ? result : text.length];
  }

  const number = findNumberSpans(text).find((item) => item.kind === 'measure');
  if (number && parts.measure.points > 0) {
    const withUnit = text.slice(number.start, number.start + number.text.length);
    spans.measure = [
      number.start,
      withUnit === number.text ? number.start + withUnit.length : number.end,
    ];
  }
  return spans;
}

function wordsIn(text: string): { text: string; start: number }[] {
  return [...text.matchAll(/\S+/g)].map((match) => ({ text: match[0], start: match.index ?? 0 }));
}

/** Word marks, or null when the line should be shown as plain text. */
export function proofWords(original: string, current: string): ProofWord[] | null {
  const previous = tidy(original);
  const now = tidy(current);
  const unchanged = previous === now;
  const after = wordsIn(now);
  const before = unchanged ? after : wordsIn(previous);
  if (Math.max(before.length, after.length) > MAX_PROOF_WORDS) return null;
  if (!unchanged && (before.length + 1) * (after.length + 1) > MAX_DIFF_CELLS) return null;

  const spans = Object.entries(partSpans(now)) as [PartKey, Span][];
  const written = (j: number, change: 'same' | 'added'): Omit<ProofWord, 'id'> => {
    const { text, start } = after[j];
    return {
      text,
      change,
      parts: spans
        .filter(([, [from, to]]) => start < to && start + text.length > from)
        .map(([part]) => part),
    };
  };
  const identify = (word: Omit<ProofWord, 'id'>, place: number): ProofWord => ({
    ...word,
    id: `${place}-${word.text}`,
  });
  if (unchanged) return after.map((_, j) => identify(written(j, 'same'), j));

  const beforeKeys = before.map((word) => bare(word.text));
  const afterKeys = after.map((word) => bare(word.text));

  // Longest common run of words, read from the end so cuts print before additions.
  const common = Array.from({ length: before.length + 1 }, () =>
    new Array<number>(after.length + 1).fill(0)
  );
  for (let i = before.length - 1; i >= 0; i -= 1) {
    for (let j = after.length - 1; j >= 0; j -= 1) {
      common[i][j] =
        beforeKeys[i] === afterKeys[j]
          ? common[i + 1][j + 1] + 1
          : Math.max(common[i + 1][j], common[i][j + 1]);
    }
  }

  const words: Omit<ProofWord, 'id'>[] = [];
  let i = 0;
  let j = 0;
  while (i < before.length || j < after.length) {
    if (i < before.length && j < after.length && beforeKeys[i] === afterKeys[j]) {
      words.push(written(j, 'same'));
      i += 1;
      j += 1;
    } else if (i < before.length && (j >= after.length || common[i + 1][j] >= common[i][j + 1])) {
      words.push({ text: before[i].text, change: 'cut', parts: [] });
      i += 1;
    } else {
      words.push(written(j, 'added'));
      j += 1;
    }
  }
  return words.map(identify);
}
