import { cn } from '../../lib/utils';
import WordHelp from '../shared/WordHelp';
import { Button } from '../ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '../ui/tooltip';
import { TIMER_LENGTHS, type TimerState } from './useTimer';

type Props = {
  timer: TimerState;
  onStart: () => void;
  onPause: () => void;
  onReset: () => void;
  onLengthChange: (seconds: number) => void;
  /** How long the draft takes to say. 0 for no draft or a written message. */
  draftSeconds?: number;
  /** False once the rep is ready to save: then saving is the filled button. */
  primary?: boolean;
};

function formatTime(seconds: number) {
  const mins = Math.floor(seconds / 60)
    .toString()
    .padStart(2, '0');
  const secs = Math.floor(seconds % 60)
    .toString()
    .padStart(2, '0');
  return `${mins}:${secs}`;
}

/** The ring's radius in its 100 by 100 box. */
const RADIUS = 45;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export default function PracticeTimer({
  timer,
  onStart,
  onPause,
  onReset,
  onLengthChange,
  draftSeconds = 0,
  primary = true,
}: Props) {
  const progress = timer.total > 0 ? (timer.total - timer.remaining) / timer.total : 0;
  const isComplete = timer.remaining === 0 && !timer.isRunning && timer.startedAt !== null;
  const statusAnnouncement = isComplete
    ? 'Time is up. Rep finished.'
    : timer.isRunning
      ? 'Timer started'
      : timer.startedAt !== null
        ? 'Timer paused'
        : '';
  // Where the draft ends on this clock. A draft longer than the rep gets words
  // instead of a tick, because a tick past the end would point at a wrong time.
  const fits = draftSeconds > 0 && draftSeconds <= timer.total;

  return (
    <section aria-labelledby="rep-timer-title" className="min-w-0" data-guide="rep-timer">
      <div className="flex flex-col items-center gap-4">
        <div className="text-center">
          <h2 id="rep-timer-title" className="font-display text-xl font-semibold text-foreground">
            Rep timer
          </h2>
          <WordHelp words={['rep']} className="flex flex-col items-center" />
        </div>
        <div role="status" aria-live="polite" className="sr-only">
          {statusAnnouncement}
        </div>
        <div
          className="relative flex aspect-square w-full max-w-52 items-center justify-center"
          role="progressbar"
          aria-label="Practice timer progress"
          aria-valuenow={Math.round(progress * 100)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuetext={`${formatTime(timer.remaining)} remaining of ${formatTime(timer.total)}`}
        >
          <svg viewBox="0 0 100 100" className="absolute inset-0 size-full" aria-hidden="true">
            <g transform="rotate(-90 50 50)" fill="none">
              <circle cx="50" cy="50" r={RADIUS} strokeWidth="4" className="stroke-border/50" />
              <circle
                cx="50"
                cy="50"
                r={RADIUS}
                strokeWidth="4"
                strokeDasharray={CIRCUMFERENCE}
                strokeDashoffset={CIRCUMFERENCE * (1 - progress)}
                className="stroke-iris"
              />
            </g>
            {fits && (
              <line
                x1="50"
                y1="0"
                x2="50"
                y2="11"
                strokeWidth="2"
                strokeLinecap="round"
                className="stroke-gold"
                transform={`rotate(${(draftSeconds / timer.total) * 360} 50 50)`}
                data-testid="draft-tick"
              />
            )}
          </svg>
          <div
            className="tnum relative flex flex-col items-center font-display text-3xl font-semibold"
            role="timer"
            aria-live="off"
            aria-label="Time remaining"
          >
            {formatTime(timer.remaining)}
            <span className="mt-1 font-sans text-xs font-normal text-muted-foreground">
              {isComplete ? 'Time is up' : 'left'}
            </span>
          </div>
        </div>
        {draftSeconds > 0 && (
          <p
            className="max-w-64 text-center text-xs text-muted-foreground"
            data-testid="draft-pace"
          >
            {fits
              ? `The brass tick is where your draft ends, about ${draftSeconds}s aloud.`
              : `Your draft takes about ${draftSeconds}s aloud, longer than this rep.`}
          </p>
        )}
        {/* Native radios: the arrow keys move the choice as well as the focus. */}
        <fieldset className="m-0 min-w-0 border-0 p-0" disabled={timer.isRunning}>
          <legend className="sr-only">Rep length</legend>
          <div className="flex flex-wrap justify-center gap-1.5">
            {TIMER_LENGTHS.map((option) => (
              <Tooltip key={option.seconds}>
                <TooltipTrigger asChild>
                  <label className="relative">
                    <input
                      type="radio"
                      name="rep-length"
                      value={option.seconds}
                      checked={timer.total === option.seconds}
                      onChange={() => onLengthChange(option.seconds)}
                      className="peer absolute inset-0 m-0 cursor-pointer opacity-0 disabled:cursor-not-allowed"
                    />
                    <span
                      className={cn(
                        'inline-flex min-h-11 min-w-12 items-center justify-center rounded-lg border border-border/60 px-3 text-sm text-muted-foreground transition-colors',
                        'peer-hover:border-border peer-hover:text-foreground',
                        'peer-checked:border-primary/70 peer-checked:bg-primary/15 peer-checked:text-foreground',
                        'peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-disabled:opacity-70'
                      )}
                    >
                      {option.label}
                      <span className="sr-only">: {option.hint}</span>
                    </span>
                  </label>
                </TooltipTrigger>
                <TooltipContent>{option.hint}</TooltipContent>
              </Tooltip>
            ))}
          </div>
        </fieldset>
        <div className="flex flex-wrap justify-center gap-2">
          {/* aria-disabled, not disabled: a disabled button drops the keyboard focus. */}
          <Button
            onClick={() => {
              if (!timer.isRunning) onStart();
            }}
            aria-disabled={timer.isRunning || undefined}
            aria-pressed={timer.isRunning}
            variant={primary && !timer.isRunning ? 'default' : 'outline'}
            className="min-h-11 min-w-24 aria-disabled:cursor-not-allowed aria-disabled:text-muted-foreground focus-visible:ring-2 focus-visible:ring-foam focus-visible:ring-offset-2"
          >
            {timer.isRunning ? 'Running' : isComplete ? 'Restart' : 'Start'}
          </Button>
          <Button
            onClick={() => {
              if (timer.isRunning) onPause();
            }}
            aria-disabled={!timer.isRunning || undefined}
            variant="outline"
            className="min-h-11 border-border/60 text-foreground aria-disabled:cursor-not-allowed aria-disabled:text-muted-foreground focus-visible:ring-2 focus-visible:ring-foam focus-visible:ring-offset-2"
          >
            Pause
          </Button>
          <Button
            onClick={onReset}
            variant="outline"
            className="min-h-11 border-border/60 text-foreground focus-visible:ring-2 focus-visible:ring-foam focus-visible:ring-offset-2"
          >
            Reset <span className="sr-only">timer</span>
          </Button>
        </div>
        {timer.elapsed > 0 ? (
          <p className="tnum text-sm font-medium text-foreground" data-guide="timer-elapsed">
            {formatTime(timer.elapsed)} practiced this rep
          </p>
        ) : null}
        <p className="max-w-64 text-center text-xs text-muted-foreground">
          Practice aloud, or time your written message as you read it back. The length follows the
          scenario, and your practice time is saved with the rep.
        </p>
      </div>
    </section>
  );
}
