import { joinLabels } from '../../lib/networking-advice';
import type { PracticeReflection } from '../../utils/storage';
import { SESSION_LIMIT } from '../../utils/storage';
import { Button } from '../ui/button';
import { Label } from '../ui/label';
import { Textarea } from '../ui/textarea';

type Props = {
  reflection: PracticeReflection;
  onReflectionField: (key: keyof PracticeReflection, value: string) => void;
  onSaveSession: () => void;
  onResetReview: () => void;
  sessionsAtCapacity: boolean;
  repSaveFailed: boolean;
  draftEmpty: boolean;
  /** Labels of the ratings not set yet. Empty when all four are rated. */
  missingRatings: string[];
  /** True while the clock or the recorder is running. */
  practicing?: boolean;
};

/**
 * Room for a full paragraph in every note. The count appears once a note is
 * most of the way there, so a long paste is never cut without a word.
 */
const REFLECTION_LIMIT = 2000;
const SHOW_COUNT_FROM = REFLECTION_LIMIT * 0.8;

const REFLECTION_FIELDS = [
  {
    key: 'wins' as const,
    label: 'What worked',
    placeholder: 'One line that landed, or a moment that felt natural',
    maxLength: REFLECTION_LIMIT,
  },
  {
    key: 'nervesNote' as const,
    label: 'Where nerves showed up',
    placeholder: 'Rushed the opener, forgot the question, talked too fast',
    maxLength: REFLECTION_LIMIT,
  },
  {
    key: 'nextFocus' as const,
    label: 'One fix for next rep',
    placeholder: 'The single thing to change next time',
    maxLength: REFLECTION_LIMIT,
  },
  {
    key: 'humanNote' as const,
    label: 'Other notes',
    placeholder: 'Anything else future you should know',
    maxLength: REFLECTION_LIMIT,
  },
];

export default function ReflectionPanel({
  reflection,
  onReflectionField,
  onSaveSession,
  onResetReview,
  sessionsAtCapacity,
  repSaveFailed,
  draftEmpty,
  missingRatings,
  practicing = false,
}: Props) {
  // The filled button once there is something to save, and not before.
  const ready = !draftEmpty && missingRatings.length === 0 && !practicing;
  return (
    <div className="space-y-6">
      {/* One column beside the ratings, where half a column is too narrow to write in. */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
        {REFLECTION_FIELDS.map(({ key, label, placeholder, maxLength }) => (
          <div key={key} className="grid gap-2">
            <Label htmlFor={`reflection-${key}`}>{label}</Label>
            <Textarea
              id={`reflection-${key}`}
              value={reflection[key].slice(0, maxLength)}
              maxLength={maxLength}
              onChange={(event) => onReflectionField(key, event.target.value.slice(0, maxLength))}
              placeholder={placeholder}
              aria-describedby={
                reflection[key].length >= SHOW_COUNT_FROM ? `reflection-${key}-count` : undefined
              }
              className="min-h-[72px] rounded-lg border-border bg-card/40 font-display text-base text-foreground placeholder:font-sans placeholder:text-sm focus-visible:ring-2 focus-visible:ring-ring md:text-base"
            />
            {reflection[key].length >= SHOW_COUNT_FROM && (
              <p id={`reflection-${key}-count`} className="text-xs text-foreground">
                {Math.min(reflection[key].length, maxLength)} of {maxLength} characters.
                {reflection[key].length >= maxLength
                  ? ' This note is full, so anything after this point is not kept.'
                  : ''}
              </p>
            )}
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3" data-guide="rep-actions">
        <Button
          onClick={onSaveSession}
          data-guide="rep-save"
          disabled={draftEmpty}
          variant={ready ? 'default' : 'outline'}
          className="min-h-11 disabled:cursor-not-allowed disabled:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          {repSaveFailed ? 'Retry saving rep' : 'Save this rep'}
        </Button>
        <Button
          variant="outline"
          className="min-h-11 border-border text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          onClick={onResetReview}
        >
          Reset <span className="sr-only">this review</span>
        </Button>
        {draftEmpty ? (
          <p className="text-xs text-muted-foreground" data-guide="rep-not-ready">
            Write your intro above to save this rep. The history stores your actual words.
          </p>
        ) : missingRatings.length > 0 ? (
          <p className="text-xs text-muted-foreground" data-guide="rep-not-ready">
            Rate all four to save this rep. {joinLabels(missingRatings)}{' '}
            {missingRatings.length === 1 ? 'is' : 'are'} not rated yet.
          </p>
        ) : null}
        {repSaveFailed && (
          <p role="alert" className="text-sm text-destructive">
            Could not save this rep. Your intro, ratings, and notes are still here. Check your
            browser storage and try again.
          </p>
        )}
        {sessionsAtCapacity ? (
          <p className="w-full text-xs text-foreground">
            You have saved {SESSION_LIMIT} sessions. New ones will replace the oldest.
          </p>
        ) : null}
      </div>
    </div>
  );
}
