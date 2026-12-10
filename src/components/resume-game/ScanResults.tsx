import * as React from 'react';
import type { BulletRecord, HighlightToken, SignalReport } from '../../lib/resume-game';
import {
  careerBreaks,
  generateBulletSuggestions,
  parseHighlightedResume,
  readDatesNote,
  readPersonalDetailsNote,
  readSummaryNote,
  summarizeLines,
  summarySentences,
} from '../../lib/resume-game';
import { WORDS_PER_PAGE } from '../../lib/resume-game/length';
import { skillAsWritten } from '../../lib/resume-game/skills';

type Props = {
  bullets?: BulletRecord[];
  scanNumber?: number;
  resumeText: string;
  signalReport: SignalReport;
  resumeOutOfDate: boolean;
};

/** Verbs carry a dotted underline as well as a tint, so the key is not color alone. */
const VERB_MARK =
  'rounded bg-love/30 px-1 text-foreground underline decoration-love decoration-dotted decoration-2 underline-offset-2';

const SECTION_HEADING = 'text-lg font-semibold text-foreground';

/** Something the rules found, as a plain list in a sentence. */
function FoundList({ term, items }: { term: string; items: string[] }) {
  return (
    <div>
      <dt className="font-medium text-foreground">{term}</dt>
      <dd className="text-muted-foreground">{items.join(', ')}</dd>
    </div>
  );
}

function renderToken(token: HighlightToken, index: number) {
  if (token.type === 'newline') {
    return <br key={index} />;
  }
  if (token.type === 'number') {
    return (
      <mark
        key={index}
        className="rounded bg-primary/25 px-1 font-semibold text-foreground underline decoration-primary decoration-2 underline-offset-2"
      >
        <span className="sr-only">Number: </span>
        {token.text}
      </mark>
    );
  }
  if (token.type === 'verb') {
    return (
      <mark key={index} className={VERB_MARK}>
        <span className="sr-only">Action verb: </span>
        {token.text}
      </mark>
    );
  }
  return <React.Fragment key={index}>{token.text}</React.Fragment>;
}

export default function ScanResults({
  bullets = [],
  scanNumber = 0,
  resumeText,
  signalReport,
  resumeOutOfDate,
}: Props) {
  const nextSteps = bullets
    .map((bullet, index) => ({
      bullet,
      suggestion: generateBulletSuggestions(bullet, index)[0],
    }))
    .filter((item) => item.suggestion)
    .slice(0, 3);
  const hasSkills = signalReport.hardSkills.length > 0 || signalReport.softSkills.length > 0;
  const hasSections = signalReport.sections.length > 0;
  const [deepOpen, setDeepOpen] = React.useState(false);
  const deepAnalysisId = React.useId();

  const tokens = React.useMemo(() => parseHighlightedResume(resumeText), [resumeText]);
  const datesNote = React.useMemo(() => readDatesNote(resumeText), [resumeText]);
  const breaks = React.useMemo(() => careerBreaks(resumeText), [resumeText]);
  const personal = React.useMemo(() => readPersonalDetailsNote(resumeText), [resumeText]);
  const summary = React.useMemo(() => readSummaryNote(resumeText), [resumeText]);

  const hasDeepData =
    (signalReport.weakWordCount ?? 0) > 0 ||
    (signalReport.keywordDensity && signalReport.keywordDensity.length > 0) ||
    (signalReport.repetitiveVerbs && signalReport.repetitiveVerbs.length > 0);

  // The resume as a whole is described in counts, read from each line as it
  // reads now. There is no resume-level score.
  const standing = summarySentences(
    summarizeLines(bullets.map((bullet) => bullet.improved || bullet.original))
  );

  const count = (value: number, noun: string) => `${value} ${noun}${value === 1 ? '' : 's'}`;
  const tools = signalReport.hardSkills.map((skill) => skillAsWritten(resumeText, skill));

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
      <section className="min-w-0 space-y-3">
        <h2 className="text-2xl font-semibold">
          <span key={scanNumber} className={scanNumber ? 'motion-safe:animate-fade-in' : undefined}>
            Your text, marked
          </span>
        </h2>
        {resumeOutOfDate && (
          <p className="text-[0.8125rem] text-gold">
            Resume updated. Rerun the analysis to refresh metrics.
          </p>
        )}
        {/* The key: styled like the marks, but not marks itself. */}
        <ul
          aria-label="Key to the highlights"
          className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground"
        >
          <li className="inline-flex items-center gap-1.5">
            <span className="rounded bg-primary/25 px-1 font-semibold text-foreground underline decoration-primary decoration-2 underline-offset-2">
              Numbers
            </span>
          </li>
          <li className="inline-flex items-center gap-1.5">
            <span className={VERB_MARK}>Action verbs</span>
          </li>
        </ul>
        <div className="min-h-[200px] break-words rounded-md border border-border bg-card p-5 font-display text-base leading-loose sm:p-8">
          {tokens.map(renderToken)}
        </div>
      </section>

      <section className="min-w-0 space-y-4">
        <h2 className="text-2xl font-semibold">Resume review</h2>
        <p className="text-sm text-muted-foreground">
          Each line is scored for what you did, what the work was, what happened because of it, and
          a number that says what it counts. A writing checklist, not a hiring prediction or a grade
          on your experience.
        </p>
        <p className="text-[0.8125rem] text-muted-foreground">
          These rules may miss skills, context, and valid ways of describing your work. Check the
          extracted lines before acting on a suggestion.
        </p>
        {signalReport.structureNote && (
          <p className="rounded-md bg-gold/10 px-3 py-2 text-sm leading-relaxed text-foreground">
            {signalReport.structureNote}
          </p>
        )}

        <div className="divide-y divide-border border-y border-border [&>*]:py-4">
          {standing.length > 0 && (
            <section aria-label="Where your lines stand" className="space-y-2">
              <h3 className={SECTION_HEADING}>Where your lines stand</h3>
              <ul className="space-y-1.5 text-sm text-muted-foreground">
                {standing.map((sentence) => (
                  <li key={sentence}>{sentence}</li>
                ))}
              </ul>
            </section>
          )}

          <section aria-label="Your next steps" className="space-y-3">
            <h3 className={SECTION_HEADING}>Your next steps</h3>
            {resumeOutOfDate ? (
              <p className="text-sm text-muted-foreground">
                Rerun the analysis before using feedback for the changed text.
              </p>
            ) : nextSteps.length > 0 ? (
              <ol className="space-y-4">
                {nextSteps.map(({ bullet, suggestion }) => (
                  <li key={bullet.id} className="space-y-1 text-sm">
                    <p className="font-display text-base text-foreground">{bullet.improved}</p>
                    <p className="text-muted-foreground">{suggestion.message}</p>
                    {suggestion.fix && <p className="text-muted-foreground">{suggestion.fix}</p>}
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-sm text-muted-foreground">
                {bullets.length > 0
                  ? 'No obvious writing flags in the reviewed lines. Check relevance against the role and make sure every claim is accurate.'
                  : 'Review the detected achievement lines before relying on the checklist.'}
              </p>
            )}
            <p className="text-[0.8125rem] text-muted-foreground">
              Suggestions come from limited writing rules. Keep the words your field uses, and never
              invent a number to satisfy the tool.
            </p>
          </section>

          {signalReport.wordCount > 0 && (
            <section aria-labelledby="resume-length-heading" className="space-y-1.5">
              <h3 id="resume-length-heading" className={SECTION_HEADING}>
                Resume length
              </h3>
              <p className="text-sm text-foreground">
                {count(signalReport.wordCount, 'word')}, about{' '}
                {count(signalReport.estimatedPages, 'page')},{' '}
                {count(signalReport.bulletCount, 'line')} scored.
              </p>
              <p
                className={`text-sm ${signalReport.isOptimalLength ? 'text-muted-foreground' : 'text-gold'}`}
              >
                {signalReport.lengthRecommendation}
              </p>
              <p className="text-[0.8125rem] text-muted-foreground" data-testid="pages-estimate">
                Pages are estimated from the word count, at about {WORDS_PER_PAGE} words a page.
                Your layout, font, and spacing can change it.
              </p>
            </section>
          )}

          {/* A career break stated plainly: not scored, nothing to rewrite. */}
          {breaks.length > 0 && (
            <section aria-labelledby="resume-break-heading" data-testid="career-break-note">
              <h3 id="resume-break-heading" className={SECTION_HEADING}>
                Career break
              </h3>
              <ul className="mt-2 space-y-1.5 text-sm leading-relaxed text-foreground">
                {breaks.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                A career break, stated plainly. It is not scored, and there is nothing to rewrite.
              </p>
            </section>
          )}

          {/* Details US resumes leave out: a fact, never a score. */}
          {personal && (
            <section aria-labelledby="resume-personal-heading" data-testid="personal-details-note">
              <h3 id="resume-personal-heading" className={SECTION_HEADING}>
                Personal details
              </h3>
              <ul className="mt-2 space-y-1.5 text-sm leading-relaxed text-muted-foreground">
                {personal.sentences.map((sentence) => (
                  <li key={sentence}>{sentence}</li>
                ))}
              </ul>
              <p className="mt-2 text-[0.8125rem] text-muted-foreground">
                For your information only. It does not change any score.
              </p>
            </section>
          )}

          {summary && (
            <section aria-labelledby="resume-summary-heading" data-testid="summary-note">
              <h3 id="resume-summary-heading" className={SECTION_HEADING}>
                Your summary
              </h3>
              <ul className="mt-2 space-y-1.5 text-sm leading-relaxed text-muted-foreground">
                {summary.sentences.map((sentence) => (
                  <li key={sentence}>{sentence}</li>
                ))}
              </ul>
            </section>
          )}

          {/* Dates: facts about gaps and older roles, never a score. */}
          {datesNote && (
            <section aria-labelledby="resume-dates-heading" data-testid="dates-note">
              <h3 id="resume-dates-heading" className={SECTION_HEADING}>
                Dates
              </h3>
              <ul className="mt-2 space-y-1.5 text-sm leading-relaxed text-muted-foreground">
                {datesNote.sentences.map((sentence) => (
                  <li key={sentence}>{sentence}</li>
                ))}
              </ul>
              <p className="mt-2 text-[0.8125rem] text-muted-foreground">
                For your information only. It does not change any score.
              </p>
            </section>
          )}

          {(hasSections || hasSkills) && (
            <dl className="space-y-2 text-sm">
              {hasSections && (
                <FoundList
                  term="Sections detected"
                  items={signalReport.sections.map(
                    (section) => section.charAt(0).toUpperCase() + section.slice(1)
                  )}
                />
              )}
              {tools.length > 0 && <FoundList term="Tools and methods" items={tools} />}
              {signalReport.softSkills.length > 0 && (
                <FoundList term="Ways of working" items={signalReport.softSkills} />
              )}
            </dl>
          )}

          {hasDeepData && (
            <div>
              <button
                type="button"
                onClick={() => setDeepOpen((prev) => !prev)}
                className="group/more flex min-h-11 w-full items-center justify-between rounded-lg text-left active:bg-overlay/40"
                data-press="off"
                aria-expanded={deepOpen}
                aria-controls={deepAnalysisId}
              >
                <span className={SECTION_HEADING}>More detail</span>
                <span
                  aria-hidden="true"
                  className="text-lg text-muted-foreground group-hover/more:text-gold"
                >
                  {deepOpen ? '−' : '+'}
                </span>
              </button>

              <div id={deepAnalysisId} hidden={!deepOpen} className="space-y-4 pt-2">
                {(signalReport.weakWordCount ?? 0) > 0 && (
                  <div>
                    <p className="text-sm font-medium text-foreground">
                      Hedging phrases: {signalReport.weakWordCount}
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {(signalReport.weakWordCount ?? 0) <= 3
                        ? 'A few phrases like "responsible for" say you were there, not what you did.'
                        : 'Phrases like "responsible for" come up often. Start each line with what you did.'}
                    </p>
                  </div>
                )}

                {signalReport.repetitiveVerbs && signalReport.repetitiveVerbs.length > 0 && (
                  <div>
                    <p className="text-sm font-medium text-foreground">Repeated first words</p>
                    <ul className="mt-1 space-y-2 text-sm text-muted-foreground">
                      {signalReport.repetitiveVerbs.map((rv) => (
                        <li key={rv.verb}>
                          <span className="font-medium capitalize text-foreground">{rv.verb}</span>{' '}
                          starts {rv.count} lines. If the work was different each time, say what you
                          did differently.
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {signalReport.keywordDensity && signalReport.keywordDensity.length > 0 && (
                  <dl className="text-sm">
                    <FoundList
                      term="Words you use most"
                      items={signalReport.keywordDensity.map((kw) => `${kw.word} (${kw.count})`)}
                    />
                  </dl>
                )}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
