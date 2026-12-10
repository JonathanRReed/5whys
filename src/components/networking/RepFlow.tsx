import { completeRatings, computeNextStep } from '../../lib/networking-advice';
import type { NetworkingPracticeSession } from '../../utils/storage';
import { REP_STEPS } from './practice-model';

type Props = {
  activeStep: number;
  /** True for a written message, which is read aloud rather than said. */
  written: boolean;
  /** The most recent saved rep, if any. */
  lastRep: NetworkingPracticeSession | undefined;
  lastRepWritten: boolean;
};

const STEP_HINTS = {
  spoken: [
    'Your words, not the samples',
    'Timer or recording',
    'All four, 1 to 5',
    'Keeps your words',
  ],
  written: [
    'Your words, not the samples',
    'Read it aloud, timed',
    'All four, 1 to 5',
    'Keeps your words',
  ],
} as const;

/**
 * One rep as one flow: write, say, rate, save. The last saved rep's fix sits
 * here, above the draft, so the next attempt starts from it.
 */
export default function RepFlow({ activeStep, written, lastRep, lastRepWritten }: Props) {
  const hints = written ? STEP_HINTS.written : STEP_HINTS.spoken;
  const lastRatings = lastRep ? completeRatings(lastRep.ratings) : null;
  const lastFix = lastRep?.reflection?.nextFocus?.trim() ?? '';
  const lastStep = lastRatings
    ? computeNextStep(lastRatings, {
        written: lastRepWritten,
        draft: lastRep?.attempts?.[0]?.script ?? '',
      })
    : '';

  return (
    <section aria-label="This rep" className="space-y-4" data-guide="rep-flow">
      <ol className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
        {REP_STEPS.map((label, index) => {
          const isActive = index === activeStep;
          const isPast = index < activeStep;
          return (
            <li
              key={label}
              aria-current={isActive ? 'step' : undefined}
              className={`min-w-0 border-t-2 pt-2 text-sm transition-colors duration-200 ${
                isActive ? 'border-iris' : isPast ? 'border-iris/40' : 'border-border'
              }`}
            >
              <span className="flex items-baseline gap-2">
                <span className={`num-index ${isActive ? 'text-iris' : 'text-muted-foreground'}`}>
                  {index + 1}
                  {isPast && <span className="sr-only">, done</span>}
                </span>
                <span
                  className={`font-medium ${isActive ? 'text-foreground' : 'text-muted-foreground'}`}
                >
                  {label}
                </span>
              </span>
              <span className="block text-xs text-muted-foreground">{hints[index]}</span>
            </li>
          );
        })}
      </ol>
      {lastRep && (lastFix || lastStep) && (
        <div className="border-y border-border py-3 text-sm" data-guide="last-rep">
          <p className="text-xs text-muted-foreground">Last rep: {lastRep.scenarioTitle}</p>
          {lastFix && (
            <p className="mt-2 text-foreground">
              <span className="font-medium">Your fix:</span>{' '}
              <span className="font-display text-base">{lastFix}</span>
            </p>
          )}
          {lastStep && (
            <p className="mt-1 text-muted-foreground">
              <span className="font-medium text-foreground">Next step:</span> {lastStep}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
