import * as React from 'react';
import { deadlineInWords, proposeNames } from '../../lib/application-desk';
import { keepDeskDraft, readDeskDraft } from '../../lib/desk-drafts';
import { hiringCondition, type ParsedPosting, SAMPLE_POSTING } from '../../lib/posting';
import { cn } from '../../lib/utils';
import Announcer, { useAnnouncer } from '../shared/Announcer';
import WordHelp from '../shared/WordHelp';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Textarea } from '../ui/textarea';
import { readPosting } from './decode';
import type { DeskExamples } from './examples';
import { liftIntoList } from './lift';
import PostingSpecimen from './PostingSpecimen';
import { inSectionOrder, SECTION_DOT, SECTION_LABEL, SECTION_LINE, SECTION_MARK } from './sections';
import { QUIET_DISABLED } from './styles';

export interface NewApplication {
  title: string;
  company: string;
  deadline: string | null;
  /** The decoded posting, when the application opens with one. */
  posting?: { raw: string; parsed: ParsedPosting };
  /** A posting pasted but not decoded, to keep on the new application. */
  pasted?: string;
}

/** The drafts map keys an application by id; this one is not an application yet. */
const NEW = 'new';

/** Three lines of the made-up sample posting, one for each kind of mark. */
const SPECIMEN = [
  { section: 'responsibility', text: 'Schedule and confirm 30 or more volunteers each week' },
  { section: 'required', text: 'Clear written communication' },
  { section: 'preferred', text: 'Experience with Canva or another design tool' },
] as const;

/**
 * How an application starts: the posting first. Pasting and decoding it reads
 * the requirements and proposes a role and company; nothing is saved until
 * "Start this application". Someone with no posting yet names the job instead.
 */
export default function PostingIntake({
  waiting,
  examples,
  onStart,
}: {
  /** A posting carried in from elsewhere, decoded as the form opens. */
  waiting?: string | null;
  examples: DeskExamples;
  onStart: (application: NewApplication) => void;
}) {
  const [text, setText] = React.useState(() => readDeskDraft(NEW, 'posting') ?? '');
  const [decoded, setDecoded] = React.useState<{ raw: string; parsed: ParsedPosting } | null>(null);
  const [naming, setNaming] = React.useState(false);
  const [title, setTitle] = React.useState('');
  const [company, setCompany] = React.useState('');
  const [deadline, setDeadline] = React.useState('');
  const [decoding, setDecoding] = React.useState(false);
  const [decodeError, setDecodeError] = React.useState(false);
  const [announcement, announce] = useAnnouncer();
  const run = React.useRef<AbortController | null>(null);
  const root = React.useRef<HTMLDivElement>(null);
  const liftNext = React.useRef(false);
  const pendingFocus = React.useRef<string | null>(null);
  React.useEffect(
    () => () => {
      run.current?.abort();
      run.current = null;
    },
    []
  );
  React.useEffect(() => {
    keepDeskDraft(NEW, 'posting', text || null);
  }, [text]);
  React.useLayoutEffect(() => {
    if (liftNext.current && decoded) {
      liftNext.current = false;
      liftIntoList(root.current);
    }
    const target = pendingFocus.current && document.getElementById(pendingFocus.current);
    if (target) {
      pendingFocus.current = null;
      target.focus();
    }
  });

  const decode = async (source: string, pressed: boolean) => {
    const raw = source.trim();
    if (!raw || run.current) return;
    const controller = new AbortController();
    run.current = controller;
    setDecoding(true);
    setDecodeError(false);
    try {
      const parsed = await readPosting(raw, controller.signal);
      const names = proposeNames(raw);
      setTitle(names.title);
      setCompany(names.company);
      setDecoded({ raw, parsed });
      liftNext.current = true;
      if (pressed) pendingFocus.current = names.title ? 'desk-new-heading' : 'desk-new-title';
      const found = parsed.requirements.length;
      announce(`Posting decoded. ${found} to review. Nothing is saved yet.`);
    } catch {
      if (!controller.signal.aborted) setDecodeError(true);
    } finally {
      if (run.current === controller) {
        run.current = null;
        setDecoding(false);
      }
    }
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: runs once per posting carried in
  React.useEffect(() => {
    if (!waiting?.trim()) return;
    setText(waiting);
    void decode(waiting, false);
  }, [waiting]);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!title.trim()) return;
    keepDeskDraft(NEW, 'posting', null);
    onStart({
      title,
      company,
      deadline: deadline || null,
      ...(decoded && !naming ? { posting: decoded } : { pasted: text }),
    });
  };

  const deadlineWords = deadlineInWords(deadline);
  // Sized by its own width, not the window's: at large text or in a wide
  // typeface the fields stack instead of squeezing into one row.
  const names = (
    <div className="@container">
      <form onSubmit={submit} className="grid gap-3 @md:grid-cols-2 @md:items-end">
        <label className="min-w-0 space-y-1 @md:col-span-2">
          <span className="block text-sm text-muted-foreground">Role</span>
          <Input
            id="desk-new-title"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder={examples.role}
            className="text-base"
            required
          />
        </label>
        <label className="min-w-0 space-y-1">
          <span className="block text-sm text-muted-foreground">
            Company or organization (optional)
          </span>
          <Input
            value={company}
            onChange={(event) => setCompany(event.target.value)}
            placeholder={examples.company}
            className="text-base"
          />
        </label>
        <label className="min-w-0 space-y-1">
          <span className="block text-sm text-muted-foreground">Deadline (optional)</span>
          <Input
            type="date"
            value={deadline}
            onChange={(event) => setDeadline(event.target.value)}
            onKeyDown={(event) => {
              // Enter starts the application here too, as in the other fields.
              if (event.key === 'Enter') {
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }
            }}
            aria-describedby={deadlineWords ? 'desk-new-deadline-words' : undefined}
            className="text-base"
          />
        </label>
        {deadlineWords && (
          <p
            id="desk-new-deadline-words"
            className="text-sm text-muted-foreground @md:col-span-2"
            data-testid="deadline-words"
          >
            Deadline read as {deadlineWords}.
          </p>
        )}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 @md:col-span-2">
          <Button
            type="submit"
            disabled={!title.trim()}
            aria-describedby={title.trim() ? undefined : 'desk-new-needs'}
            className={cn('h-auto min-h-10 whitespace-normal', QUIET_DISABLED)}
          >
            Start this application
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="h-auto min-h-10 whitespace-normal"
            onClick={() => {
              pendingFocus.current = 'desk-posting-text';
              setDecoded(null);
              setNaming(false);
            }}
          >
            {naming ? 'Paste a posting instead' : 'Change the posting'}
          </Button>
          {!title.trim() && (
            <p id="desk-new-needs" className="text-sm text-muted-foreground">
              Type the role to start.
            </p>
          )}
        </div>
      </form>
    </div>
  );

  if (naming) {
    return (
      <div className="max-w-2xl space-y-4" data-guide="desk-new">
        <div className="space-y-2">
          <h2 id="desk-new-heading" tabIndex={-1} className="text-2xl font-semibold">
            Name the job
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            You can paste the posting later, on the first station.
          </p>
        </div>
        {names}
      </div>
    );
  }

  if (decoded) {
    const found = decoded.parsed.requirements;
    return (
      <div
        ref={root}
        className="grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]"
        data-guide="desk-new"
      >
        <Announcer message={announcement} />
        <div className="min-w-0 space-y-8 lg:order-2">
          <div className="space-y-4">
            <div className="space-y-2">
              <h2
                id="desk-new-heading"
                tabIndex={-1}
                className="text-2xl font-semibold focus-visible:outline-hidden"
              >
                Check the name, then start
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                The role and company come from the posting where it says them. Change anything that
                is wrong. Nothing is saved until you press the button.
              </p>
            </div>
            {names}
          </div>
          <div className="space-y-3">
            <h3 className="text-lg font-semibold">What it asks for</h3>
            {found.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No line here reads as a requirement. Start the application and add them yourself.
              </p>
            ) : (
              <ul className="divide-y divide-border border-y border-border">
                {inSectionOrder(found).map((requirement) => (
                  <li key={requirement.id} data-lift={requirement.id} className="py-2.5">
                    <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <span
                        aria-hidden="true"
                        className={cn(
                          'forced-fill h-2 w-2 rounded-full',
                          SECTION_DOT[requirement.section]
                        )}
                      />
                      {hiringCondition(requirement.text)?.label ??
                        SECTION_LABEL[requirement.section]}
                    </p>
                    <p className="text-sm leading-relaxed text-foreground">{requirement.text}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
        <div className="min-w-0 lg:order-1">
          <div className="space-y-3 lg:sticky lg:top-24">
            <h3 className="text-2xl font-semibold">The posting</h3>
            <PostingSpecimen text={decoded.parsed.text} requirements={found} />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-x-12 gap-y-6 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
      <div className="min-w-0 space-y-4" data-guide="desk-new">
        <Announcer message={announcement} />
        <div className="space-y-2">
          <h2
            id="desk-new-heading"
            tabIndex={-1}
            className="text-2xl font-semibold focus-visible:outline-hidden"
          >
            Paste the job posting
          </h2>
          <p className="max-w-[62ch] text-sm leading-relaxed text-muted-foreground">
            Paste the whole thing, headings and all. The desk marks what the employer asks for, and
            keeps it on this device once you start the application.
          </p>
        </div>
        <label className="block space-y-2">
          <span className="text-sm text-muted-foreground">Job description</span>
          <Textarea
            id="desk-posting-text"
            value={text}
            onChange={(event) => {
              run.current?.abort();
              setText(event.target.value);
            }}
            rows={12}
            placeholder="Paste the full posting here."
            className="max-h-[50svh] min-h-56 text-base"
          />
        </label>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <Button
            id="desk-decode"
            type="button"
            onClick={() => void decode(text, true)}
            disabled={decoding || !text.trim()}
            aria-describedby={text.trim() ? undefined : 'desk-decode-needs'}
            className={cn('min-h-10', QUIET_DISABLED)}
          >
            {decoding ? 'Decoding posting' : 'Decode the posting'}
          </Button>
          <Button
            type="button"
            variant="ghost"
            data-early="name-the-job"
            className="h-auto min-h-10 whitespace-normal"
            onClick={() => {
              run.current?.abort();
              pendingFocus.current = 'desk-new-title';
              setTitle((current) => current || proposeNames(text).title);
              setNaming(true);
            }}
          >
            No posting yet? Name the job
          </Button>
        </div>
        {!text.trim() && (
          <p id="desk-decode-needs" className="text-sm text-muted-foreground">
            Paste a posting to decode it.
          </p>
        )}
        {decodeError && (
          <p role="status" className="text-sm text-foreground">
            Could not decode the posting. Your text is still here. Try again.
          </p>
        )}
        <WordHelp words={['posting', 'decode', 'requirement']} />
      </div>

      <aside className="min-w-0 space-y-4 lg:pt-1" aria-label="A sample posting">
        <figure className="relative hidden rotate-[0.6deg] rounded-md border border-border bg-card px-6 py-7 lg:block">
          <span
            aria-hidden="true"
            className="absolute -top-1.5 left-1/2 size-3 -translate-x-1/2 rounded-full border border-gold bg-gold/60"
          />
          <p className="font-display text-lg font-semibold text-foreground">
            Community Programs Intern
          </p>
          <p className="font-display text-sm text-muted-foreground">Harbor Street Food Bank</p>
          <ul className="mt-5 space-y-4">
            {SPECIMEN.map((line) => (
              <li key={line.section}>
                <p className="font-display text-[0.95rem] leading-7">
                  <mark
                    className={cn(
                      'rounded-[3px] px-0.5 text-foreground underline underline-offset-4',
                      SECTION_MARK[line.section],
                      SECTION_LINE[line.section]
                    )}
                  >
                    {line.text}
                  </mark>
                </p>
                <p className="text-xs text-muted-foreground">{SECTION_LABEL[line.section]}</p>
              </li>
            ))}
          </ul>
          <figcaption className="mt-5 border-t border-border pt-3 text-xs text-muted-foreground">
            A made-up posting, with three of its lines marked.
          </figcaption>
        </figure>
        <Button
          type="button"
          variant="outline"
          data-guide="posting-sample"
          data-early="sample"
          className="h-auto min-h-10 whitespace-normal"
          disabled={decoding}
          onClick={() => {
            if (!text) setText(SAMPLE_POSTING);
            void decode(SAMPLE_POSTING, true);
          }}
        >
          Try it with this sample
        </Button>
      </aside>
    </div>
  );
}
