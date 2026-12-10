import * as React from 'react';
import type { FollowUpWhyInput } from '../../lib/local-ai';
import {
  isNonAnswer,
  isRealAnswer,
  MIN_ANSWER_WORDS,
  NON_ANSWER_FOLLOW_UP,
} from '../../lib/non-answer';
import { cn } from '../../lib/utils';
import { Button } from '../ui/button';
import { Textarea } from '../ui/textarea';
import SharperWhy from './SharperWhy';
import { condenseAnswer, getAnswerNudge, type TrackExample, WHY_COUNT } from './shared';

type WhyFormProps = {
  responses: string[];
  sequentialCount: number;
  prompts: readonly string[];
  example: TrackExample;
  exampleOpen: Record<number, boolean>;
  onResponseChange: (index: number, value: string) => void;
  onToggleExample: (index: number) => void;
  /** Set only when the browser's own model is ready to write follow-ups. */
  sharper?: Pick<FollowUpWhyInput, 'track' | 'topic'>;
};

const number = (index: number) => String(index + 1).padStart(2, '0');

export default function WhyForm({
  responses,
  sequentialCount,
  prompts,
  example,
  exampleOpen,
  onResponseChange,
  onToggleExample,
  sharper,
}: WhyFormProps) {
  const exampleIdPrefix = React.useId();
  // The box last typed in stays open. It changes when another box takes
  // focus, never on blur, so a press on a button below never moves it.
  const [focused, setFocused] = React.useState<number | null>(null);
  return (
    <ol className="m-0 list-none p-0">
      {responses.map((response, index) => {
        const prompt = prompts[index];
        const locked = index > sequentialCount;
        const exampleId = `${exampleIdPrefix}-example-depth-${index}`;
        const ruleId = `${exampleIdPrefix}-rule-${index}`;

        if (locked) {
          return (
            <li
              key={index}
              className="grid grid-cols-[2rem_minmax(0,1fr)] gap-x-3 border-b border-border py-3 text-muted-foreground"
              data-depth="locked"
            >
              <span className="num-index text-xs leading-5">{number(index)}</span>
              <span className="min-w-0">
                <span className="line-clamp-2 text-sm leading-5 sm:line-clamp-1">{prompt}</span>
                <span className="sr-only">
                  Answer depth {index} first. This question is built from it.
                </span>
                {/* Written earlier, then an answer above was taken back. */}
                {response.trim() && (
                  <span className="mt-1 block truncate font-display text-sm text-foreground">
                    Kept: {response.trim()}
                  </span>
                )}
              </span>
            </li>
          );
        }

        const answered = isRealAnswer(response);
        const working = !answered || focused === index;
        const isExampleVisible = Boolean(exampleOpen[index]) && working;
        const previousAnswer = index > 0 ? (responses[index - 1] ?? '') : '';
        const nudge = getAnswerNudge(response, previousAnswer);
        const placeholderAnswer = isNonAnswer(response);
        // The rule is on screen before anyone trips over it. A reply that is
        // only short gets the rule inside its own nudge instead.
        const showRule = !answered && (!response.trim() || nudge === NON_ANSWER_FOLLOW_UP);
        const statusLabel = answered ? 'Answered' : placeholderAnswer ? 'Needs more' : 'Your turn';
        const exampleAnswer = example.answers[index] ?? '';
        const examplePrevious = index > 0 ? condenseAnswer(example.answers[index - 1] ?? '') : '';
        return (
          <li
            key={index}
            data-depth={working ? 'working' : 'settled'}
            className={cn(
              'grid grid-cols-[2rem_minmax(0,1fr)] gap-x-3',
              working
                ? 'my-3 -mx-3 rounded-xl border border-foam/50 bg-card px-3 py-4 sm:-mx-4 sm:px-4'
                : 'border-b border-border py-4'
            )}
          >
            <span
              className={cn(
                'num-index text-xs leading-6',
                working ? 'text-foam' : 'text-muted-foreground'
              )}
            >
              {number(index)}
            </span>
            <div className="min-w-0 space-y-3">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <p
                  id={`${exampleId}-question`}
                  className={cn(
                    'min-w-0 flex-1 basis-56 leading-6',
                    working
                      ? 'text-base font-medium text-foreground'
                      : 'text-sm text-muted-foreground'
                  )}
                >
                  {prompt}
                </p>
                {/* Above the question on a phone, where it has no room beside it. */}
                <span
                  className={cn(
                    'eyebrow shrink-0',
                    working
                      ? 'text-muted-foreground max-sm:order-first max-sm:basis-full'
                      : 'sr-only'
                  )}
                >
                  {statusLabel}
                </span>
              </div>
              {/* The hidden copy behind the box gives it the height of the words
                  in browsers that cannot size a text box to its content. */}
              <div
                data-mirror={`${response} `}
                className={cn(
                  'grid font-display leading-snug after:invisible after:whitespace-pre-wrap after:break-words after:content-[attr(data-mirror)] after:[grid-area:1/1]',
                  working ? 'text-lg after:border after:px-3 after:py-2' : 'text-xl after:py-1'
                )}
              >
                <Textarea
                  rows={1}
                  aria-label={`Depth ${index + 1} response`}
                  aria-describedby={
                    showRule ? `${exampleId}-question ${ruleId}` : `${exampleId}-question`
                  }
                  value={response}
                  data-answered={answered ? '' : undefined}
                  onFocus={() => setFocused(index)}
                  onChange={(event) => onResponseChange(index, event.target.value)}
                  placeholder="A sentence or two in your own words. Be specific and concrete."
                  className={cn(
                    'resize-none overflow-hidden font-display leading-snug text-foreground placeholder:font-sans placeholder:text-sm placeholder:text-muted-foreground [grid-area:1/1]',
                    working
                      ? 'min-h-24 rounded-lg border-border bg-background text-lg md:text-lg dark:bg-background'
                      : 'min-h-0 rounded-md border-0 bg-transparent px-0 py-1 text-xl md:text-xl dark:bg-transparent'
                  )}
                />
              </div>
              {showRule && (
                <p id={ruleId} className="text-sm text-muted-foreground">
                  {MIN_ANSWER_WORDS} words or more counts as an answer
                  {index < WHY_COUNT - 1
                    ? ` and opens depth ${index + 2}.`
                    : ' and finishes the chain.'}{' '}
                  Any language works.
                </p>
              )}
              {nudge && (
                <p
                  className={cn(
                    'text-sm leading-relaxed',
                    placeholderAnswer ? 'text-foreground' : 'text-muted-foreground'
                  )}
                >
                  {nudge}
                </p>
              )}
              {sharper && index > 0 && isRealAnswer(previousAnswer) && !response.trim() && (
                <SharperWhy
                  track={sharper.track}
                  topic={sharper.topic}
                  answers={responses.slice(0, index)}
                />
              )}
              <Button
                type="button"
                variant="link"
                hidden={!working}
                onClick={() => onToggleExample(index)}
                data-guide={`why-example-${index}`}
                aria-expanded={isExampleVisible}
                aria-controls={exampleId}
                className={cn(
                  'min-h-9 justify-start px-0 text-left whitespace-normal text-muted-foreground underline decoration-border hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring',
                  !working && 'hidden'
                )}
              >
                {isExampleVisible ? 'Hide worked example' : 'Show a worked example'}
                <span className="sr-only"> for depth {index + 1}</span>
              </Button>
              <div
                id={exampleId}
                hidden={!isExampleVisible}
                className="space-y-2 border-t border-dashed border-border pt-3 text-sm text-foreground"
              >
                <p className="eyebrow text-muted-foreground">{example.persona}</p>
                {index > 0 && examplePrevious && (
                  <p className="text-xs text-muted-foreground">
                    Their depth {index} answer, condensed: "{examplePrevious}"
                  </p>
                )}
                <p className="font-display leading-relaxed">{exampleAnswer}</p>
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
