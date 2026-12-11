import * as React from 'react';
import type { BulletRecord, Register } from '../../lib/resume-game';
import {
  exampleFor,
  FIELD_PLACEHOLDERS,
  findMeasures,
  generateBulletSuggestions,
  measureHasWords,
  RESULT_HINT_EXAMPLE,
  scoreParts,
  seedFields,
} from '../../lib/resume-game';
import Announcer, { useSettledAnnouncement } from '../shared/Announcer';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Textarea } from '../ui/textarea';
import ProofLine from './ProofLine';
import RewriteHelp from './RewriteHelp';

type Props = {
  bullet: BulletRecord | null;
  /** Position in the bullet list; rotates the worked examples. */
  index?: number;
  /** Which worked examples and placeholders to show. Students by default. */
  register?: Register;
  onFieldChange: (
    id: string,
    field: 'verb' | 'quantifier' | 'task' | 'impact',
    value: string
  ) => void;
  /** Other words for this line, asked for from the posting match. */
  wording?: { terms: string[]; honestUse: string | null } | null;
};

const fieldClass =
  'mt-2 rounded-lg border-border bg-card text-foreground placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-foam focus-visible:ring-offset-2';
const labelClass = 'text-sm font-medium text-foreground';

export default function BulletEditor({
  bullet,
  index,
  register = 'student',
  onFieldChange,
  wording,
}: Props) {
  const suggestions = React.useMemo(
    () => (bullet ? generateBulletSuggestions(bullet, index ?? bullet.original) : []),
    [bullet, index]
  );
  const current = bullet ? bullet.improved || bullet.original : '';
  const parts = React.useMemo(() => (bullet ? scoreParts(current) : null), [bullet, current]);
  const placeholders = FIELD_PLACEHOLDERS[register];
  const typedNumber = bullet?.fields.quantifier.trim() ?? '';
  const originalText = bullet?.original ?? null;
  const lineMeasure = React.useMemo(
    () => (originalText !== null ? findMeasures(originalText)[0] : undefined),
    [originalText]
  );
  // Money reads best as "$1,200 in sales" or "for a $1,200 budget", which
  // join the line without an odd comma.
  const money = /^[$€£₹₦¥]\s?\d[\d,.]*[kKmM]?$/.test(typedNumber);
  const numberHint =
    typedNumber && !measureHasWords(typedNumber)
      ? money
        ? `Say what ${typedNumber} was, for example "${typedNumber} in sales" or "for a ${typedNumber} budget". It joins the line once it does.`
        : `Say what ${typedNumber} counts, for example "${typedNumber} orders a shift". It joins the line once it does.`
      : lineMeasure && !typedNumber
        ? `Your line already counts "${lineMeasure}". Add another only if it is true.`
        : 'Only a number you know is true, with what it counts. Leave it empty if you do not have one.';
  // The words each field started with. A keyboard visitor who tabs into a
  // field that still holds them gets them selected, so typing replaces them
  // instead of running into them.
  const seeded = React.useMemo(
    () => (originalText !== null ? seedFields(originalText) : null),
    [originalText]
  );
  const selectSeeded =
    (field: 'verb' | 'task' | 'impact') =>
    (event: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      if (!seeded?.[field] || event.currentTarget.value !== seeded[field]) return;
      event.currentTarget.select();
    };
  const complete = parts
    ? parts.action.points === parts.action.max &&
      parts.work.points === parts.work.max &&
      parts.result.points === parts.result.max
    : false;

  // The score moves as the visitor types; read it once they pause.
  const scoreMessage = useSettledAnnouncement(
    bullet ? `Started at ${bullet.baselineScore}/100, now ${bullet.improvedScore}/100.` : '',
    Boolean(bullet?.edited)
  );

  return (
    <section className="min-w-0 space-y-6">
      <div className="space-y-1">
        <Announcer message={scoreMessage} />
        <h2 className="text-2xl font-semibold">Structured rewrite</h2>
        {bullet && (
          <p className="text-sm tabular-nums text-muted-foreground">
            {bullet.edited
              ? `Started at ${bullet.baselineScore}/100, now ${bullet.improvedScore}/100`
              : `Scores ${bullet.baselineScore}/100 as written. Fill a field to see it move.`}
          </p>
        )}
      </div>
      {bullet && parts ? (
        <>
          {wording && wording.terms.length > 0 && (
            <div
              className="space-y-1.5 rounded-md bg-foam/10 p-3 text-sm"
              data-testid="wording-hint"
              tabIndex={-1}
              id="wording-hint"
            >
              <p className="text-foreground">
                Words from the posting match, if they are true of this work:{' '}
                <span className="font-medium">{wording.terms.join(', ')}</span>.
              </p>
              {wording.honestUse && (
                <p className="text-xs text-muted-foreground">{wording.honestUse}</p>
              )}
              <p className="text-xs text-muted-foreground">
                Nothing goes into your line until you write it in the fields below.
              </p>
            </div>
          )}

          <ProofLine original={bullet.original} current={current} parts={parts} />

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <Label htmlFor={`bullet-${bullet.id}-verb`} className={labelClass}>
                What you did (first word)
              </Label>
              <Input
                id={`bullet-${bullet.id}-verb`}
                value={bullet.fields.verb}
                onChange={(event) => onFieldChange(bullet.id, 'verb', event.target.value)}
                onFocus={selectSeeded('verb')}
                className={fieldClass}
                placeholder={placeholders.verb}
              />
              <p className="mt-1 text-xs text-muted-foreground">
                The word for what you did yourself. It takes the place of the line's first word.
              </p>
            </div>
            <div>
              <Label htmlFor={`bullet-${bullet.id}-quantifier`} className={labelClass}>
                A number (optional)
              </Label>
              <Input
                id={`bullet-${bullet.id}-quantifier`}
                value={bullet.fields.quantifier}
                onChange={(event) => onFieldChange(bullet.id, 'quantifier', event.target.value)}
                className={fieldClass}
                placeholder={placeholders.quantifier}
              />
              <p className="mt-1 text-xs text-muted-foreground">{numberHint}</p>
            </div>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <Label htmlFor={`bullet-${bullet.id}-task`} className={labelClass}>
                What the work was
              </Label>
              <Textarea
                id={`bullet-${bullet.id}-task`}
                value={bullet.fields.task}
                onChange={(event) => onFieldChange(bullet.id, 'task', event.target.value)}
                onFocus={selectSeeded('task')}
                className={`${fieldClass} min-h-[100px]`}
                placeholder={placeholders.task}
              />
              <p className="mt-1 text-xs text-muted-foreground">
                What it was, and where or for whom. It starts with the line as written; change any
                of it.
              </p>
            </div>
            <div>
              <Label htmlFor={`bullet-${bullet.id}-impact`} className={labelClass}>
                What happened because of it
              </Label>
              <Textarea
                id={`bullet-${bullet.id}-impact`}
                value={bullet.fields.impact}
                onChange={(event) => onFieldChange(bullet.id, 'impact', event.target.value)}
                onFocus={selectSeeded('impact')}
                className={`${fieldClass} min-h-[100px]`}
                placeholder={placeholders.impact}
              />
              <p className="mt-1 text-xs text-muted-foreground">
                Write it the way you would say it. &quot;{RESULT_HINT_EXAMPLE}&quot; works.
              </p>
            </div>
          </div>
          {suggestions.length > 0 ? (
            <div className="border-t border-border pt-4">
              <p className="eyebrow text-gold">Suggestions</p>
              <ul className="mt-3 space-y-3">
                {suggestions.map((suggestion) => {
                  const example = exampleFor(suggestion, register);
                  return (
                    <li key={suggestion.type} className="space-y-1.5 text-sm text-muted-foreground">
                      <p>
                        {suggestion.message}
                        {suggestion.fix && (
                          <span className="ml-1 text-foreground">{suggestion.fix}</span>
                        )}
                      </p>
                      {example && (
                        <p className="border-l border-border pl-3 text-[0.8125rem]">
                          <span className="mr-1 font-medium text-gold">Example</span>
                          {example}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : (
            <p className="border-t border-border pt-4 text-sm text-muted-foreground">
              No writing flags from this checklist. Read the line out loud, check that every claim
              is accurate, and make sure it fits the role.
            </p>
          )}

          <RewriteHelp
            line={current}
            noneFollowUp={
              complete
                ? 'Your line already says what you did, what the work was, and what happened because of it.'
                : undefined
            }
          />
        </>
      ) : (
        <div className="border-y border-border py-10">
          <p className="text-sm text-foreground">No line selected</p>
          <p className="mt-1 max-w-xs text-xs text-muted-foreground">
            Pick a line from the list to rewrite it one part at a time. The score updates as you
            type.
          </p>
        </div>
      )}
    </section>
  );
}
