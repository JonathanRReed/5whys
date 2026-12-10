import * as React from 'react';
import type { BulletRecord } from '../../lib/resume-game';
import { proofWords } from '../../lib/resume-game/marks';
import PlainProofText from './PlainProofText';

type Props = {
  bullets: BulletRecord[];
};

// Normalize for comparison so formatting-only differences (bullet glyph,
// trailing period, casing, spacing) do not count as a rewrite.
function comparable(text: string): string {
  return text
    .replace(/^[-•*]\s*/, '')
    .replace(/[.!?]\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export default function BeforeAfter({ bullets }: Props) {
  const rewritten = bullets.filter(
    (bullet) => comparable(bullet.improved) !== comparable(bullet.original)
  );
  const unchangedCount = bullets.length - rewritten.length;

  return (
    <section className="space-y-4 border-t border-border pt-8">
      <div className="space-y-1">
        <h2 className="text-2xl font-semibold">Before and after</h2>
        <p className="text-sm text-muted-foreground">
          Each line you rewrote, and how its score changed.
        </p>
      </div>
      {rewritten.length === 0 ? (
        <p className="border-y border-border py-6 text-sm text-muted-foreground">
          No rewrites yet. Pick a line above and change one of its fields.
        </p>
      ) : (
        <ul className="divide-y divide-border border-y border-border">
          {rewritten.map((bullet) => {
            const index = bullets.indexOf(bullet);
            const delta = bullet.improvedScore - bullet.baselineScore;
            const words = proofWords(bullet.original, bullet.improved);
            return (
              <li
                key={bullet.id}
                className="grid gap-x-6 gap-y-1 py-4 sm:grid-cols-[10rem_minmax(0,1fr)]"
              >
                <p className="text-sm tabular-nums text-muted-foreground">
                  Line {index + 1}: {delta > 0 ? '+' : ''}
                  {delta} points
                </p>
                {words ? (
                  <div>
                    <p className="sr-only">Before: {bullet.original}</p>
                    <p className="sr-only">After: {bullet.improved}</p>
                    <p
                      aria-hidden="true"
                      className="break-words font-display text-lg leading-relaxed text-foreground"
                    >
                      {words.map((word, place) => {
                        const key = word.id;
                        const joins = words[place + 1]?.change === 'added';
                        if (word.change === 'cut') {
                          return (
                            <React.Fragment key={key}>
                              <del className="text-muted-foreground decoration-love">
                                {word.text}
                              </del>{' '}
                            </React.Fragment>
                          );
                        }
                        return word.change === 'added' ? (
                          <ins key={key} className="italic no-underline">
                            <span className="bg-gold/15">
                              {word.text}
                              {joins && ' '}
                            </span>
                            {!joins && ' '}
                          </ins>
                        ) : (
                          <span key={key}>{word.text} </span>
                        );
                      })}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <PlainProofText label="Before" text={bullet.original} />
                    <PlainProofText label="After" text={bullet.improved} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {rewritten.length > 0 && unchangedCount > 0 && (
        <p className="text-[0.8125rem] text-muted-foreground">
          {unchangedCount} {unchangedCount === 1 ? 'line is' : 'lines are'} unchanged.
        </p>
      )}
    </section>
  );
}
