import type { AnswerNote } from '../../lib/glowup-banks';
import { type DeliveryFacts, wordSpans } from '../../lib/speech/facts';

/** Something counted or found, and the words in the answer it is about. */
export type MarginMark = {
  start: number;
  end: number;
  kind: 'filler' | 'pause' | 'found';
  label: string;
  /** The words, for a narrow screen where the note cannot sit beside them. */
  quote?: string;
};

const opening = (text: string) => {
  const words = text.split(/\s+/);
  return words.length > 6 ? `${words.slice(0, 6).join(' ')}...` : text;
};

/**
 * Places each count and each rule match on the words it came from. Nothing
 * new is read from the answer here: a mark without a count does not exist.
 */
export function marginMarks(
  text: string,
  facts: DeliveryFacts | null,
  notes: readonly AnswerNote[],
  countDelivery: boolean
): MarginMark[] {
  const spans = wordSpans(text);
  const marks: MarginMark[] = [];
  if (facts && countDelivery) {
    for (const filler of facts.fillers) {
      const length = wordSpans(filler.phrase).length;
      for (const { wordIndex } of filler.occurrences) {
        const first = spans[wordIndex];
        const last = spans[wordIndex + length - 1];
        if (first && last)
          marks.push({
            start: first.start,
            end: last.end,
            kind: 'filler',
            label: `said “${filler.phrase}”`,
          });
      }
    }
    for (const pause of facts.pauses) {
      const next = pause.wordIndex === null ? undefined : spans[pause.wordIndex];
      if (next)
        marks.push({
          start: next.start,
          end: next.end,
          kind: 'pause',
          label: `${Math.round(pause.durationSeconds)} second pause before`,
          quote: text.slice(next.start, next.end),
        });
    }
  }
  for (const note of notes) {
    if (!note.found || !note.quote) continue;
    const pattern = note.quote
      .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      // The rule read the answer with its line breaks flattened.
      .replace(/ /g, '\\s+');
    const match = new RegExp(pattern, 'i').exec(text);
    if (!match) continue;
    marks.push({
      start: match.index,
      end: match.index + match[0].length,
      kind: 'found',
      label: note.id === 'job' ? 'names the job' : 'your example',
      quote: opening(note.quote),
    });
  }
  return marks.sort((a, b) => a.start - b.start);
}
