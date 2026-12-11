import * as React from 'react';
import { abortable } from '../lib/abortable';
import { loadFeature, runFeature } from '../lib/lazy-feature';
import type { PostingRequirement } from '../lib/posting';
import { SAMPLE_POSTING } from '../lib/posting/sample';
import { isSourceSpan, type PostingSection } from '../lib/posting/types';
import { POSTING_HANDOFF_KEY } from '../lib/posting-handoff';
import { cn } from '../lib/utils';
import { withViewTransition } from '../lib/view-transition';

const LABEL: Record<PostingSection, string> = {
  required: 'Required',
  preferred: 'Preferred',
  responsibility: 'What you would do',
  unclassified: 'Not sorted yet',
};

const MARK: Record<PostingSection, string> = {
  required: 'bg-foam/25',
  preferred: 'bg-gold/25',
  responsibility: 'bg-iris/25',
  unclassified: 'bg-foreground/10',
};

/** Each section's own underline, so the key does not depend on color alone. */
const LINE: Record<PostingSection, string> = {
  required: 'decoration-foam decoration-solid',
  preferred: 'decoration-gold decoration-dashed',
  responsibility: 'decoration-iris decoration-dotted',
  unclassified: 'decoration-muted-foreground decoration-double',
};

const DOT: Record<PostingSection, string> = {
  required: 'bg-foam',
  preferred: 'bg-gold',
  responsibility: 'bg-iris',
  unclassified: 'bg-muted-foreground',
};

const SHOWN: PostingSection[] = ['required', 'preferred', 'responsibility'];

/**
 * The homepage's one working moment: a sample posting the visitor can sort
 * with a single press. It is the real posting engine, not a recording, so
 * what they see here is what the Application Desk does with their own.
 */
/**
 * A second made-up posting, for someone with years of work behind them: a
 * student internship that asks for college enrollment tells a career changer
 * in ten seconds that the site is not for them. The employer does not exist.
 */
const CHANGER_POSTING = `Project Coordinator
Northgate Health Partners | Columbus, OH (hybrid)

About the role
You will keep clinic opening projects on schedule and make sure the people doing the work know what is due and when.

What you will do
• Build and maintain project schedules for two to three clinic openings a year
• Run a weekly status meeting and send notes the same day
• Track budgets against plan and flag variances early
• Other duties as assigned

What we are looking for
• 3 or more years coordinating people, schedules, or operations in any industry
• Experience working with vendors or outside contractors
• Comfortable with spreadsheets and a scheduling or project tool
• Clear written communication

Nice to have
• Experience in healthcare, logistics, or another regulated setting
• PMP or CAPM certification

We are a fast-paced team with a competitive salary, and you will wear many hats.`;

const SAMPLES = [
  { id: 'student', label: 'An internship', text: SAMPLE_POSTING },
  { id: 'changer', label: 'A coordinator role', text: CHANGER_POSTING },
] as const;

/** Enough for any real posting; keeps a pasted novel from stalling the page. */
const MAX_POSTING = 20_000;

type PostingEngine = typeof import('../lib/posting');
let engine: Promise<PostingEngine> | null = null;
/**
 * The parser is fetched when the visitor reaches for the button (hover,
 * focus or press), not when the page loads: most visitors never press it.
 */
function importEngine(): Promise<PostingEngine> {
  engine ??= import('../lib/posting').catch((error) => {
    engine = null;
    throw error;
  });
  return engine;
}
/** A press reports a load failure; reaching for the button does not. */
const loadEngine = () => loadFeature(importEngine());
const warmEngine = () => {
  importEngine().catch(() => {
    /* silent while warming; a press tries again and reports */
  });
};

export default function HomeSpecimen() {
  const [requirements, setRequirements] = React.useState<PostingRequirement[] | null>(null);
  const [parser, setParser] = React.useState<PostingEngine | null>(null);
  const [text, setText] = React.useState<string>(SAMPLE_POSTING);
  const [sampleId, setSampleId] = React.useState<(typeof SAMPLES)[number]['id']>('student');
  const sample = SAMPLES.find((entry) => entry.id === sampleId) ?? SAMPLES[0];
  // The visitor's own posting, once they choose to paste one.
  const [own, setOwn] = React.useState<string | null>(null);
  const ownId = React.useId();
  const [pasteClipped, setPasteClipped] = React.useState(false);
  const [carryFailed, setCarryFailed] = React.useState(false);
  const [copyNotice, setCopyNotice] = React.useState<string | null>(null);
  const postingLimit = MAX_POSTING.toLocaleString('en-US');
  // The island hydrates as it nears the viewport. A press made before then is
  // queued by the page script and replayed once this event fires.
  const root = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    root.current?.dispatchEvent(new Event('home-specimen:ready', { bubbles: true }));
  }, []);
  // The button that was pressed is replaced by another: hand focus to it, so
  // a keyboard or screen-reader user is not dropped at the top of the page.
  const afterRef = React.useRef<HTMLAnchorElement>(null);
  const beforeRef = React.useRef<HTMLButtonElement>(null);
  const moveFocus = React.useRef<'after' | 'before' | null>(null);
  React.useEffect(() => {
    if (moveFocus.current === 'after') afterRef.current?.focus();
    if (moveFocus.current === 'before') beforeRef.current?.focus();
    moveFocus.current = null;
  });

  const source = own === null ? sample.text : own.slice(0, MAX_POSTING);
  // What a press decodes: the sample chosen or the visitor's own text. A
  // decode that finishes after this changed is for text no longer there.
  const shownSource = own === null ? `sample:${sampleId}\n${source}` : `own\n${source}`;
  const latestSource = React.useRef(shownSource);
  React.useEffect(() => {
    latestSource.current = shownSource;
  }, [shownSource]);
  const decodeRun = React.useRef<AbortController | null>(null);
  const [decoding, setDecoding] = React.useState(false);
  React.useEffect(() => () => decodeRun.current?.abort(), []);

  const sort = () => {
    if (!source.trim() || decodeRun.current) return;
    const pressedFor = shownSource;
    const controller = new AbortController();
    decodeRun.current = controller;
    setDecoding(true);
    void runFeature(
      async () => {
        const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(10_000)]);
        const loaded = await abortable(loadEngine(), signal);
        if (latestSource.current !== pressedFor) return;
        const parsed = loaded.parsePosting(source);
        withViewTransition(() => {
          // The browser may run this later still, after another sample was chosen.
          if (latestSource.current !== pressedFor) return;
          moveFocus.current = 'after';
          setParser(loaded);
          setText(parsed.text);
          setRequirements(parsed.requirements);
        });
      },
      () => {
        decodeRun.current = null;
        setDecoding(false);
      }
    );
  };

  const reset = () => {
    setCarryFailed(false);
    setCopyNotice(null);
    moveFocus.current = 'before';
    withViewTransition(() => {
      setRequirements(null);
      setText(sample.text);
    });
  };

  const chooseSample = (id: (typeof SAMPLES)[number]['id']) => {
    const next = SAMPLES.find((entry) => entry.id === id) ?? SAMPLES[0];
    setSampleId(next.id);
    setRequirements(null);
    setText(next.text);
  };

  /** Keep the pasted posting for the desk, in this tab only. */
  const carry = (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (own === null || !own.trim()) return;
    try {
      window.sessionStorage.setItem(POSTING_HANDOFF_KEY, own.slice(0, MAX_POSTING));
    } catch {
      event.preventDefault();
      setCarryFailed(true);
    }
  };

  const pastePosting = (event: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const input = event.currentTarget;
    const pasted = event.clipboardData.getData('text/plain').replace(/\r\n?/g, '\n');
    const { selectionStart, selectionEnd, value } = input;
    const remaining = MAX_POSTING - (value.length - (selectionEnd - selectionStart));
    setPasteClipped(pasted.length > remaining);
    if (pasted.length <= remaining) return;
    event.preventDefault();
    let kept = pasted.slice(0, Math.max(0, remaining));
    // Keep a whole character when the cap falls inside an emoji or another surrogate pair.
    kept = kept.replace(/[\uD800-\uDBFF]$/, '');
    input.setRangeText(kept, selectionStart, selectionEnd, 'end');
    setOwn(input.value);
  };

  // Phrases that sound like information and are not: each comes with a
  // question the visitor could ask the employer.
  const vague = React.useMemo(
    () => (requirements && parser ? parser.findVaguePhrases(text) : []),
    [requirements, parser, text]
  );
  /** The text from `from` to `to`, with any vague phrase inside it marked. */
  const slice = (from: number, to: number): React.ReactNode[] => {
    const nodes: React.ReactNode[] = [];
    let at = from;
    for (const hit of vague) {
      if (hit.start < at || hit.end > to) continue;
      if (hit.start > at) nodes.push(text.slice(at, hit.start));
      nodes.push(
        <span
          key={`vague-${hit.start}`}
          className="underline decoration-madder decoration-wavy decoration-1 underline-offset-4"
        >
          <span className="sr-only">Worth asking about: </span>
          {text.slice(hit.start, hit.end)}
        </span>
      );
      at = hit.end;
    }
    if (at < to) nodes.push(text.slice(at, to));
    return nodes;
  };

  const marks = (requirements ?? [])
    .filter((r) => SHOWN.includes(r.section) && isSourceSpan(r.span, text))
    .sort((a, b) => (a.span?.start ?? 0) - (b.span?.start ?? 0));
  const pieces: React.ReactNode[] = [];
  const counts = SHOWN.map((section) => ({ section, count: 0 }));
  const showSection = (section: PostingSection) => {
    const line = root.current?.querySelector<HTMLElement>(`mark[data-section="${section}"]`);
    line?.focus({ preventScroll: true });
    line?.scrollIntoView({ block: 'center' });
  };
  let cursor = 0;
  for (const requirement of marks) {
    const span = requirement.span;
    if (!span || span.start < cursor) continue;
    if (span.start > cursor) pieces.push(...slice(cursor, span.start));
    const category = counts.find((item) => item.section === requirement.section);
    if (category) category.count++;
    pieces.push(
      <mark
        data-section={requirement.section}
        tabIndex={-1}
        key={requirement.id}
        className={cn(
          'rounded-[3px] px-0.5 text-foreground underline underline-offset-4 focus:outline-2 focus:outline-offset-2 focus:outline-ring',
          MARK[requirement.section],
          LINE[requirement.section]
        )}
      >
        <span className="sr-only">{LABEL[requirement.section]}: </span>
        {slice(span.start, span.end)}
      </mark>
    );
    cursor = span.end;
  }
  if (cursor < text.length) pieces.push(...slice(cursor, text.length));
  // One question per phrase, in the order the posting uses them.
  const asks = [...new Map(vague.map((hit) => [hit.id, hit])).values()].slice(0, 4);

  return (
    <div
      ref={root}
      className="grid gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:items-start"
    >
      <div className="space-y-5 lg:sticky lg:top-28">
        <h2 className="text-3xl text-foreground sm:text-[2.4rem] sm:leading-[1.08]">
          What does the job require?
        </h2>
        <p className="max-w-[46ch] text-pretty text-base leading-relaxed text-muted-foreground">
          {own === null
            ? 'Compare what you need with what the employer would prefer. Look for vague phrases you can ask about in an interview.'
            : 'Your posting stays on this device.'}
        </p>
        {own === null && !requirements && (
          <fieldset className="min-w-0 border-0 p-0">
            <legend className="mb-1.5 text-sm text-muted-foreground">Sample posting</legend>
            <div className="flex flex-wrap gap-1.5">
              {SAMPLES.map((entry) => (
                <label key={entry.id} className="relative">
                  <input
                    type="radio"
                    data-specimen-action=""
                    name="home-sample"
                    checked={sampleId === entry.id}
                    onChange={() => chooseSample(entry.id)}
                    className="peer absolute inset-0 cursor-pointer opacity-0"
                  />
                  <span className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-muted-foreground transition-colors peer-checked:border-foam peer-checked:bg-foam/12 peer-checked:text-foreground peer-hover:text-foreground peer-focus-visible:ring-2 peer-focus-visible:ring-ring">
                    {entry.label}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <div className="flex flex-wrap items-center gap-3">
          {requirements ? (
            <>
              <a
                ref={afterRef}
                href="/application/"
                onClick={carry}
                className="inline-flex min-h-11 items-center rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
              >
                {own === null ? 'Do this with a real posting' : 'Take this posting to the desk'}
              </a>
              <button
                type="button"
                onClick={reset}
                className="inline-flex min-h-11 items-center rounded-lg border border-border px-4 text-sm transition-colors hover:bg-overlay/40 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
              >
                Put it back
              </button>
            </>
          ) : (
            <button
              ref={beforeRef}
              type="button"
              onClick={sort}
              data-specimen-action=""
              onPointerEnter={warmEngine}
              onPointerDown={warmEngine}
              onFocus={warmEngine}
              disabled={!source.trim() || decoding}
              className="inline-flex min-h-11 items-center rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
            >
              {decoding ? 'Decoding posting' : 'Decode this posting'}
            </button>
          )}
          {!requirements && (
            <button
              type="button"
              data-specimen-action=""
              onClick={() => {
                setPasteClipped(false);
                setOwn((current) => (current === null ? '' : null));
              }}
              className="inline-flex min-h-11 items-center rounded-lg border border-border px-4 text-sm transition-colors hover:bg-overlay/40 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
            >
              {own === null ? 'Try your own posting' : 'Use the sample'}
            </button>
          )}
        </div>
        {carryFailed && own !== null && (
          <div className="space-y-2 text-sm">
            <p role="alert">
              Could not take your posting to the Desk. Copy it here, then paste it in the Desk.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                className="underline"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(own);
                    setCopyNotice('Posting copied.');
                  } catch {
                    setCopyNotice('Could not copy. Select and copy the posting text on this page.');
                  }
                }}
              >
                Copy posting
              </button>
              <a href="/application/" className="underline">
                Open the Desk
              </a>
            </div>
            {copyNotice && <p role="status">{copyNotice}</p>}
          </div>
        )}
        {pasteClipped && (
          <p id={`${ownId}-clipped`} role="status" className="text-sm text-muted-foreground">
            The posting has a {postingLimit} character limit. Some or all of your paste did not fit.
          </p>
        )}
        <p className="sr-only" role="status">
          {requirements
            ? `Decoded: ${counts.map(({ section, count }) => `${count} ${LABEL[section].toLowerCase()}`).join(', ')}${asks.length ? `, and ${asks.length} ${asks.length === 1 ? 'phrase' : 'phrases'} worth asking about` : ''}.`
            : decoding
              ? 'Decoding the posting.'
              : ''}
        </p>
        {requirements && (
          <ul className="divide-y divide-border border-y border-border text-sm">
            {counts.map(({ section, count }) => (
              <li key={section}>
                <button
                  type="button"
                  disabled={!count}
                  data-press="off"
                  onClick={() => showSection(section)}
                  className="flex min-h-11 w-full items-center gap-3 rounded-sm px-2 text-left enabled:hover:bg-overlay/40 enabled:active:bg-overlay focus-visible:ring-2 focus-visible:ring-ring disabled:text-muted-foreground"
                >
                  <span
                    className={cn('forced-fill size-2 shrink-0 rounded-full', DOT[section])}
                    aria-hidden="true"
                  />
                  <span className="font-mono tabular-nums">{count}</span>
                  <span className={cn('underline underline-offset-4', LINE[section])}>
                    {LABEL[section]}
                  </span>
                  {count > 0 && (
                    <>
                      <span className="sr-only">Jump to first match</span>
                      <span aria-hidden="true" className="ml-auto text-lg text-muted-foreground">
                        ↗
                      </span>
                    </>
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}
        {asks.length > 0 && (
          <div className="space-y-2 border-t border-border pt-4" data-testid="home-asks">
            <p className="text-sm font-medium text-foreground">
              <span className="underline decoration-madder decoration-wavy decoration-1 underline-offset-4">
                Worth asking about
              </span>
            </p>
            <ul className="space-y-2.5 text-sm">
              {asks.map((hit) => (
                <li key={hit.id} className="space-y-0.5">
                  <span className="block text-foreground">"{hit.text}"</span>
                  <span className="block leading-relaxed text-muted-foreground">
                    {hit.phrase.questions[0]}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {own !== null && !requirements ? (
        <div className="space-y-2">
          <label htmlFor={ownId} className="block text-sm text-muted-foreground">
            Your posting · {postingLimit} characters max
          </label>
          {own.length >= MAX_POSTING * 0.8 && (
            <p className="text-xs text-muted-foreground">
              {own.length.toLocaleString('en-US')} of {postingLimit} characters
            </p>
          )}
          <textarea
            id={ownId}
            value={own}
            onChange={(event) => {
              setPasteClipped(false);
              setOwn(event.target.value);
            }}
            onPaste={pastePosting}
            aria-describedby={pasteClipped ? `${ownId}-clipped` : undefined}
            rows={14}
            maxLength={MAX_POSTING}
            placeholder="Paste the whole job description here."
            data-testid="home-own-posting"
            className="w-full rounded-xl border border-field-border bg-card/60 p-5 text-base leading-7 text-foreground placeholder:text-muted-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
      ) : (
        // A named region in the Tab order: the box scrolls, and a keyboard user
        // has to be able to reach it to scroll it.
        <section
          aria-label={own === null ? 'Sample posting' : 'Your posting, sorted'}
          // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrolling region must take focus to be scrolled by keyboard
          tabIndex={0}
          className="rounded-md sm:max-h-[30rem] sm:overflow-y-auto border border-border bg-card/60 p-5 text-sm leading-7 whitespace-pre-wrap sm:p-6 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
          style={{ viewTransitionName: 'home-specimen' }}
          data-testid="home-specimen"
        >
          {pieces}
        </section>
      )}
    </div>
  );
}
