import * as React from 'react';
import type { ReflectionForReuse } from '../../lib/career-bridge';
import { describeShape, draftShape } from '../../lib/networking-advice';
import { Button } from '../ui/button';
import { Label } from '../ui/label';
import { Textarea } from '../ui/textarea';
import { countWords, estimateSpokenSeconds } from './practice-model';
import { useClipboard } from './useClipboard';

const DRAFT_MAX_LENGTH = 1500;

type Props = {
  draft: string;
  onDraftChange: (value: string) => void;
  /** A written message: count sentences and questions, not seconds aloud. */
  written?: boolean;
  /** A finished Five Whys reflection the visitor can add to the draft. */
  reflection?: ReflectionForReuse | null;
};

export default function IntroDraft({ draft, onDraftChange, written = false, reflection }: Props) {
  const words = countWords(draft);
  const spokenSeconds = estimateSpokenSeconds(words);
  const shape = draftShape(draft);
  const reflectionAdded = Boolean(reflection && draft.includes(reflection.statement));
  const [reflectionOpen, setReflectionOpen] = React.useState(true);
  // A paste longer than the box holds is cut by the browser without a word.
  // 'paste' when the box held nothing else, 'draft' when the paste was added
  // to text already there and only part of it fit, 'full' when none of it fit.
  const [pasteCut, setPasteCut] = React.useState<'paste' | 'draft' | 'full' | null>(null);
  const onPaste = (event: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const pasted = event.clipboardData.getData('text').length;
    const field = event.currentTarget;
    const kept = field.value.length - (field.selectionEnd - field.selectionStart);
    const over = kept + pasted > DRAFT_MAX_LENGTH;
    setPasteCut(!over ? null : kept >= DRAFT_MAX_LENGTH ? 'full' : kept > 0 ? 'draft' : 'paste');
  };
  // Once the draft drops below the limit the notice is spent, so typing back
  // up to it cannot bring it back.
  const belowLimit = draft.length < DRAFT_MAX_LENGTH;
  React.useEffect(() => {
    if (belowLimit) setPasteCut(null);
  }, [belowLimit]);
  const showPasteCut = pasteCut !== null && !belowLimit;
  const limit = DRAFT_MAX_LENGTH.toLocaleString('en-US');
  // Adds the statement on its own line at the end. It never replaces the draft.
  const addReflection = () => {
    if (!reflection || reflectionAdded) return;
    const current = draft.trimEnd();
    onDraftChange(
      (current ? `${current}\n${reflection.statement}` : reflection.statement).slice(
        0,
        DRAFT_MAX_LENGTH
      )
    );
  };
  const { copiedKey, copyStatus, handleCopy } = useClipboard();
  const copyKey = `intro-draft:${draft}`;
  const isCopied = copiedKey === copyKey;
  const copyFeedback = copyStatus?.key === copyKey ? copyStatus : null;

  return (
    <section aria-labelledby="intro-draft-title" className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h2 id="intro-draft-title" className="font-display text-2xl font-semibold text-foreground">
          Your intro, your words
        </h2>
        {draft.trim().length > 0 && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => handleCopy(draft, copyKey)}
            className="min-h-11 text-xs focus-visible:ring-2 focus-visible:ring-foam sm:min-h-9"
          >
            {isCopied ? 'Copied' : 'Copy draft'}
          </Button>
        )}
      </div>
      <p className="max-w-prose text-sm text-muted-foreground">
        The sample lines are scaffolding. This box is the practice. Write the intro you would
        actually say, then run the timer and say it out loud.
      </p>
      <div className="grid gap-2">
        <Label htmlFor="intro-draft" className="sr-only">
          Draft
        </Label>
        <Textarea
          id="intro-draft"
          value={draft}
          maxLength={DRAFT_MAX_LENGTH}
          onChange={(event) => onDraftChange(event.target.value)}
          onPaste={onPaste}
          aria-describedby={showPasteCut ? 'intro-draft-cut' : undefined}
          placeholder="Opener, who you are, one honest value line, one question. Your words, not the samples."
          className="min-h-56 rounded-lg border-border/60 bg-card/40 p-4 font-display text-lg leading-relaxed text-foreground placeholder:font-sans placeholder:text-sm focus-visible:ring-2 focus-visible:ring-foam md:text-xl"
        />
        <p className="tnum text-xs text-muted-foreground">
          {words === 0
            ? 'Nothing yet'
            : written
              ? `${describeShape(shape)}, ${words} ${words === 1 ? 'word' : 'words'} (${draft.length}/${DRAFT_MAX_LENGTH})`
              : `${words} ${words === 1 ? 'word' : 'words'}, about ${spokenSeconds}s aloud (${draft.length}/${DRAFT_MAX_LENGTH})`}
        </p>
        {showPasteCut && (
          <p id="intro-draft-cut" role="status" className="text-xs text-foreground">
            {pasteCut === 'full'
              ? `Your draft is at its ${limit} character limit. Your paste did not fit.`
              : pasteCut === 'draft'
                ? `Your draft is at its ${limit} character limit. The rest of your paste did not fit.`
                : `Kept the first ${limit} characters of your paste. The rest did not fit.`}
          </p>
        )}
      </div>
      {reflection && reflectionOpen && (
        <div
          className="space-y-2 border-y border-border/40 py-3 text-sm"
          data-guide="intro-reflection"
        >
          <p className="eyebrow">From your Five Whys</p>
          <p className="font-display text-base text-foreground">{reflection.statement}</p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={addReflection}
              disabled={reflectionAdded}
              className="min-h-11 sm:min-h-8"
            >
              {reflectionAdded ? 'In your draft' : 'Add to the end of my draft'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setReflectionOpen(false)}
              className="min-h-11 sm:min-h-8"
            >
              Hide
            </Button>
          </div>
        </div>
      )}
      <p className="max-w-prose text-xs text-muted-foreground">
        Your draft saves as you type, and every rep you save keeps a copy, so the history shows how
        the intro changes. If a line only works with someone else's achievements in it, cut it.
      </p>
      <div aria-live="polite" className="sr-only" role="status">
        {copyFeedback ? (
          <span key={copyFeedback.attempt}>
            {copyFeedback.succeeded
              ? 'Copied intro draft to clipboard.'
              : 'Could not copy intro draft. Select the draft and copy it manually.'}
          </span>
        ) : null}
      </div>
    </section>
  );
}
