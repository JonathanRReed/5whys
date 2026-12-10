import type * as React from 'react';
import { cn } from '../../lib/utils';
import WordHelp from '../shared/WordHelp';
import { type WhyOutcome as Outcome, WHY_COUNT } from './shared';
import WhyOutcome from './WhyOutcome';

type WhySummaryProps = {
  whyStatement: string;
  isComplete: boolean;
  sequentialCount: number;
  nextStep: string;
  /** The five answers as written, for choosing which one is the real reason. */
  answers?: string[];
  rootIndex?: number;
  onRootChange?: (index: number) => void;
  /** The root reason in the visitor's words, for the outcome section. */
  root?: string;
  outcome?: Outcome;
  fromExperience?: boolean;
  onOutcomeChange?: (field: keyof Outcome, value: string) => void;
  children?: React.ReactNode;
};

export default function WhySummary({
  whyStatement,
  isComplete,
  sequentialCount,
  nextStep,
  answers,
  rootIndex,
  onRootChange,
  root = '',
  outcome,
  fromExperience = false,
  onOutcomeChange,
  children,
}: WhySummaryProps) {
  const chosen = rootIndex ?? WHY_COUNT - 1;
  return (
    <section aria-labelledby="why-summary-title" className="space-y-7">
      <div className="space-y-2">
        <h2 id="why-summary-title" className="text-2xl font-semibold">
          Why Statement
        </h2>
        {/* Heard, not shown: the root's caption and the line below already say it. */}
        <p className="sr-only" role="status">
          {isComplete
            ? 'Chain complete: all 5 layers answered'
            : `Depth progress: ${sequentialCount} of ${WHY_COUNT} layers answered`}
        </p>
        <p
          className={cn(
            'max-w-[60ch] break-words leading-relaxed',
            isComplete
              ? 'font-display text-lg text-pretty text-foreground sm:text-xl'
              : 'text-sm text-muted-foreground'
          )}
        >
          {whyStatement}
        </p>
        <WordHelp words={['whyStatement', 'snapshot']} className="pt-2" />
      </div>

      {isComplete && answers && onRootChange && (
        <fieldset
          className="min-w-0 space-y-2"
          data-guide-root={rootIndex === undefined ? undefined : 'chosen'}
        >
          <legend className="font-display text-lg font-semibold text-foreground">
            Which answer is the real reason?
          </legend>
          <p className="text-sm leading-relaxed text-muted-foreground">
            The last answer is not always the deepest one. Pick the line that names what you
            actually want, and the statement above will use it.
          </p>
          <div className="border-t border-border">
            {answers.map((answer, index) =>
              answer.trim() ? (
                // biome-ignore lint/suspicious/noArrayIndexKey: five fixed layers
                <label key={index} className="relative block border-b border-border">
                  <input
                    type="radio"
                    name="why-root"
                    checked={chosen === index}
                    onChange={() => onRootChange(index)}
                    className="peer absolute inset-0 cursor-pointer opacity-0"
                  />
                  <span className="flex min-h-11 items-baseline gap-3 rounded-md px-2 py-2.5 text-sm leading-relaxed text-muted-foreground transition-colors duration-150 peer-hover:bg-overlay/40 peer-hover:text-foreground peer-active:bg-overlay/60 peer-checked:bg-foam/10 peer-checked:text-foreground peer-focus-visible:ring-2 peer-focus-visible:ring-ring">
                    <span
                      aria-hidden="true"
                      className={cn(
                        'size-3 shrink-0 translate-y-0.5 rounded-full border',
                        chosen === index ? 'border-foam bg-foam' : 'border-border'
                      )}
                    />
                    <span className="num-index text-xs">{index + 1}</span>
                    <span className="min-w-0 break-words">{answer.trim()}</span>
                  </span>
                </label>
              ) : null
            )}
          </div>
        </fieldset>
      )}

      {isComplete && nextStep && (
        <div className="border-t border-gold/50 pt-4">
          <p className="eyebrow text-gold">Test this by</p>
          <p className="mt-2 max-w-[60ch] leading-relaxed text-foreground">{nextStep}</p>
        </div>
      )}

      {isComplete && answers && outcome && onOutcomeChange && (
        <WhyOutcome
          answers={answers}
          root={root}
          outcome={outcome}
          fromExperience={fromExperience}
          onChange={onOutcomeChange}
        />
      )}

      {children}
    </section>
  );
}
