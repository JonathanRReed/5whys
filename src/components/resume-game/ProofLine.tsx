import type { ScoreParts } from '../../lib/resume-game';
import { type PartKey, type ProofWord, proofWords } from '../../lib/resume-game/marks';
import { cn } from '../../lib/utils';
import PlainProofText from './PlainProofText';

type Props = {
  original: string;
  current: string;
  parts: ScoreParts;
};

const PARTS: Record<PartKey, { name: string; ink: string; missing: string }> = {
  action: { name: 'Did', ink: 'border-love', missing: 'what you did?' },
  work: { name: 'Work', ink: 'border-iris', missing: 'what was it?' },
  result: { name: 'Result', ink: 'border-gold', missing: 'what happened?' },
  measure: { name: 'Number', ink: 'border-foam', missing: 'a number, if you have one' },
};
const KEYS = Object.keys(PARTS) as PartKey[];
/** Parts that never overlap can share a rule under the sentence. */
const ROWS: PartKey[][] = [['action', 'work'], ['result'], ['measure']];

function Word({
  word,
  next,
  previous,
  rows,
}: {
  word: ProofWord;
  next?: ProofWord;
  previous?: ProofWord;
  rows: PartKey[][];
}) {
  return (
    <span className="inline-flex max-w-full flex-col align-top">
      {word.change === 'cut' ? (
        <del className="pr-[0.28em] text-muted-foreground decoration-2 decoration-love">
          {word.text}
        </del>
      ) : word.change === 'added' ? (
        <ins className="break-words italic no-underline">
          {/* One wash across words written in together, not a box per word. */}
          <span className={cn('bg-gold/15', next?.change === 'added' && 'pr-[0.28em]')}>
            {word.text}
          </span>
          {next?.change !== 'added' && <span className="pr-[0.28em]" />}
        </ins>
      ) : (
        <span className="break-words pr-[0.28em]">{word.text}</span>
      )}
      {rows.map((row) => {
        const part = row.find((key) => word.parts.includes(key));
        return (
          <span key={row[0]} className="block h-2">
            {part && (
              <span
                data-bracket={part}
                className={cn(
                  'proof-bracket block h-1.5 border-b-2',
                  PARTS[part].ink,
                  !previous?.parts.includes(part) && 'border-l-2',
                  !next?.parts.includes(part) && 'mr-[0.28em] border-r-2'
                )}
              />
            )}
          </span>
        );
      })}
    </span>
  );
}

/**
 * The visitor's sentence marked up like a proof: what was struck and written
 * in, and a bracket under the words that earned each part of the score.
 */
export default function ProofLine({ original, current, parts }: Props) {
  const words = proofWords(original, current);
  const rows = ROWS.filter((row) =>
    words?.some((word) => row.some((key) => word.parts.includes(key)))
  );
  const missing = KEYS.filter((key) => parts[key].points === 0);
  // A word of the line being written is known by its place in that line, so
  // typing it, or a strike appearing beside it, does not draw its bracket again.
  let written = 0;
  let struck = 0;
  const keys = (words ?? []).map((word) =>
    word.change === 'cut' ? `cut-${struck++}` : `word-${written++}`
  );

  return (
    <section aria-label="How this line scores" className="space-y-4">
      {words && (
        <>
          <p className="sr-only" data-testid="line-as-written">
            As written: {original}
          </p>
          <p className="sr-only">Your line now: {current}</p>
        </>
      )}
      <div
        aria-hidden={words ? true : undefined}
        data-testid="proof-line"
        className="rounded-md border border-border bg-card px-4 py-4 font-display text-xl leading-snug text-foreground sm:px-6 sm:text-2xl"
      >
        {words?.map((word, index) => (
          <Word
            key={keys[index]}
            word={word}
            previous={words[index - 1]}
            next={words[index + 1]}
            rows={rows}
          />
        ))}
        {words ? (
          missing.map((key) => (
            <span
              key={key}
              data-missing={key}
              className="mr-2 inline-block rounded-md border border-dashed border-border px-2 align-top font-sans text-xs leading-6 text-muted-foreground"
            >
              ‸ {PARTS[key].missing}
            </span>
          ))
        ) : (
          <div className="space-y-3">
            <PlainProofText label="As written" text={original} testId="line-as-written" />
            {original !== current && <PlainProofText label="Your line now" text={current} />}
          </div>
        )}
      </div>
      <ul className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
        {KEYS.map((key) => {
          const part = parts[key];
          const full = part.points === part.max;
          return (
            <li key={key} className="space-y-0.5 text-sm">
              <p className="flex items-baseline gap-2">
                <span
                  aria-hidden="true"
                  className={cn(
                    'h-1.5 w-4 shrink-0 self-center border-x-2 border-b-2',
                    PARTS[key].ink
                  )}
                />
                <span className="font-medium text-foreground">{PARTS[key].name}</span>
                <span className="tabular-nums text-muted-foreground">
                  {part.points} of {part.max}
                </span>
              </p>
              {/* A full part shows as its bracket; the words are still read out. */}
              <p className={full && words ? 'sr-only' : 'text-[0.8125rem] text-muted-foreground'}>
                {part.note}
              </p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
