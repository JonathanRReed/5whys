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
    <section className="space-y-4 border-t border-border/40 pt-8">
      <div className="space-y-1">
        <h2 className="text-xl font-semibold">Before and after</h2>
        <p className="text-sm text-muted-foreground">
          Lines whose wording actually changed, with the real score difference.
        </p>
      </div>
      {rewritten.length === 0 ? (
        <p className="border-y border-border/40 py-6 text-sm text-muted-foreground">
          No rewrites yet. Pick a line above and change one of its fields. Rewrites that change the
          wording show up here.
        </p>
      ) : (
        <ul className="divide-y divide-border/40 border-y border-border/40">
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
                      {words.map((word) => {
                        const key = word.id;
                        if (word.change === 'cut') {
                          return (
                            <del key={key} className="text-muted-foreground decoration-love">
                              {word.text}{' '}
                            </del>
                          );
                        }
                        return word.change === 'added' ? (
                          <ins key={key} className="italic no-underline">
                            <span className="bg-gold/15">{word.text}</span>{' '}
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
        <p className="text-xs text-muted-foreground">
          {unchangedCount} {unchangedCount === 1 ? 'line is' : 'lines are'} unchanged. Edit them in
          the structured rewrite to see a comparison here.
        </p>
      )}
    </section>
  );
}
