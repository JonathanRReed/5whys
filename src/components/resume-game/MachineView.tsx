import * as React from 'react';
import type { ResumeDoc, ResumeFinding, ResumeLine } from '../../lib/resume-doc';
import {
  checkExport,
  countRewrites,
  docMatchesText,
  fixList,
  fromText,
  linearize,
  moveContactToTop,
  normalizeDates,
  renameHeading,
  replaceLineText,
  toDocx,
  toPrintModel,
} from '../../lib/resume-doc';
import { pageColumns } from '../../lib/resume-doc/layout';
import { cn, scrollBehavior } from '../../lib/utils';
import { withViewTransition } from '../../lib/view-transition';
import { Button } from '../ui/button';
import { DOCX_TYPE, downloadBytes, usePrintResume } from './ResumeFile';

type Props = {
  doc: ResumeDoc;
  /** Called with the repaired structured copy. The uploaded file is never changed. */
  onChange: (doc: ResumeDoc) => void;
  /** Lines rewritten in the game below. They replace their originals in the clean copy. */
  rewrites?: readonly { original: string; improved: string; occurrence?: number }[];
  /**
   * The resume text the visitor has accepted in the paste field. When it no
   * longer matches what was read from the file, the clean copy is held back:
   * it would otherwise carry a resume the visitor has replaced.
   */
  text?: string;
  /**
   * Set when the structured copy on screen could not be saved on this
   * device. Repairs still show here, but nothing claims they were kept.
   */
  saveError?: string | null;
  /** Try the save again with the copy on screen. */
  onRetrySave?: () => void;
  /** Filled only where no other filled button is on the screen. */
  primary?: boolean;
};

/** A column label: our words, small and plain beside the visitor's resume. */
const COLUMN_HEADING = 'font-sans text-sm font-semibold text-foreground';

/** Headings the fixer can name a line as, in the words the finding uses. */
const HEADING_KINDS = ['experience', 'education', 'skills'] as const;
type HeadingKind = (typeof HEADING_KINDS)[number];
const HEADING_LABEL: Record<HeadingKind, string> = {
  experience: 'Experience',
  education: 'Education',
  skills: 'Skills',
};

/** The heading a rename-heading finding is about: its id ends in the kind. */
function headingKindOf(finding: ResumeFinding): HeadingKind | null {
  const kind = finding.id.split(':')[1];
  return (HEADING_KINDS as readonly string[]).includes(kind) ? (kind as HeadingKind) : null;
}

/**
 * Lines that could be a heading under another name ("Where I have worked"):
 * short, no digits, no contact details, not a bullet, not already a heading
 * the reader knows.
 */
function headingCandidates(doc: ResumeDoc): ResumeLine[] {
  const known = new Set(doc.sections.map((section) => section.headingLineId));
  return doc.extractionOrder
    .map((id) => doc.lines.find((line) => line.id === id))
    .filter((line): line is ResumeLine => {
      if (!line || known.has(line.id) || line.bullet || line.continuationOf) return false;
      const text = line.text.trim();
      const words = text.split(/\s+/).filter(Boolean).length;
      return words >= 1 && words <= 5 && !/\d|@|https?:|www\./i.test(text) && text.length <= 40;
    })
    .slice(0, 40);
}

const REPAIRS: Partial<
  Record<
    NonNullable<ResumeFinding['repairId']>,
    { label: string; done: string; run: (doc: ResumeDoc) => ResumeDoc }
  >
> = {
  linearize: {
    label: 'Put it in one column',
    done: 'Reordered into one column.',
    run: linearize,
  },
  'move-contact': {
    label: 'Move contact details into the body',
    done: 'Contact details moved under your name, each one once.',
    run: moveContactToTop,
  },
  'normalize-dates': {
    label: 'Use one date format',
    done: 'Dates now share one format.',
    run: (doc) => normalizeDates(doc),
  },
};

const ORIGIN_LABEL: Record<ResumeLine['origin']['kind'], string | null> = {
  body: null,
  header: 'from the header',
  footer: 'from the footer',
  'text-box': 'from a text box',
  table: 'from a table',
};

function summarize(findings: ResumeFinding[]) {
  const fix = findings.filter((f) => f.severity === 'fix').length;
  const check = findings.length - fix;
  if (!findings.length) return 'Nothing to fix in how this file reads.';
  const parts: string[] = [];
  if (fix) parts.push(`${fix} to fix`);
  if (check) parts.push(`${check} to check`);
  return parts.join(', ');
}

/** Findings touching more lines than this are not pinned line by line. */
const MAX_PINNED_LINES = 3;

const baseName = (name: string) => name.replace(/\.[^.]+$/, '') || 'resume';

/** A pointer crossing the list on its way elsewhere should not move anything. */
const HOVER_INTENT_MS = 120;

/** One claim, however many lines it was read on. */
type FindingGroup = {
  key: string;
  /** Supplies the wording and the repair; one press repairs the whole copy. */
  lead: ResumeFinding;
  severity: ResumeFinding['severity'];
  count: number;
  lineIds: string[];
  /** About the layout of the whole page rather than particular lines. */
  wide: boolean;
};

/** Repairs that act on one line or one heading keep their own card. */
const PER_FINDING = new Set(['replace-line', 'rename-heading']);

/**
 * A finding about the page as a whole. Tinting its lines would tint nearly
 * everything and point nowhere.
 */
function isWide(finding: ResumeFinding, total: number): boolean {
  if (finding.detector === 'columns' || finding.detector === 'reading-order') return true;
  return finding.lineIds.length > MAX_PINNED_LINES && finding.lineIds.length > total / 2;
}

const groupKey = (finding: ResumeFinding) =>
  finding.repairId && PER_FINDING.has(finding.repairId)
    ? finding.id
    : `${finding.detector}|${finding.claim}`;

function groupFindings(findings: ResumeFinding[], total: number): FindingGroup[] {
  const groups = new Map<string, FindingGroup>();
  for (const finding of findings) {
    const key = groupKey(finding);
    const group = groups.get(key);
    if (!group) {
      groups.set(key, {
        key,
        lead: finding,
        severity: finding.severity,
        count: 1,
        lineIds: [...finding.lineIds],
        wide: isWide(finding, total),
      });
      continue;
    }
    group.count += 1;
    group.lineIds = [...new Set([...group.lineIds, ...finding.lineIds])];
    group.wide ||= isWide(finding, total);
    if (finding.severity === 'fix') group.severity = 'fix';
    if (!group.lead.repairId && finding.repairId) group.lead = finding;
  }
  return [...groups.values()];
}

/** Bring a line into view inside its own scroller, leaving the page where it is. */
function scrollWithin(container: HTMLElement | null, target: HTMLElement | null | undefined) {
  if (!container || !target) return;
  const box = container.getBoundingClientRect();
  const item = target.getBoundingClientRect();
  if (item.top >= box.top && item.bottom <= box.bottom) return;
  const top = container.scrollTop + item.top - box.top - (container.clientHeight - item.height) / 2;
  if (container.scrollTo) container.scrollTo({ top, behavior: scrollBehavior() });
  else container.scrollTop = top;
}

/**
 * The machine view: the resume as our extractor read it, in reading order,
 * with each finding pinned to the lines it concerns. Findings describe what
 * this extractor saw. They are not a verdict about any employer's system, and
 * there is deliberately no score.
 */
export default function MachineView({
  doc,
  onChange,
  rewrites,
  text,
  saveError,
  onRetrySave,
  primary = true,
}: Props) {
  const current = React.useMemo(() => text === undefined || docMatchesText(doc, text), [doc, text]);
  const rewriteCount = React.useMemo(() => countRewrites(doc, rewrites), [doc, rewrites]);
  // Pressed holds the highlight; pointing or focusing shows it while it lasts.
  const [activeFinding, setActiveFinding] = React.useState<string | null>(null);
  const [pointed, setPointed] = React.useState<string | null>(null);
  const intent = React.useRef(0);
  const listRef = React.useRef<HTMLOListElement>(null);
  const pageRef = React.useRef<HTMLDivElement>(null);
  const point = (key: string | null, delay = 0) => {
    window.clearTimeout(intent.current);
    if (delay) intent.current = window.setTimeout(() => setPointed(key), delay);
    else setPointed(key);
  };
  React.useEffect(() => () => window.clearTimeout(intent.current), []);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [exporting, setExporting] = React.useState(false);
  // The copy before the last repair, so one tap takes the repair back.
  const [undo, setUndo] = React.useState<{ doc: ResumeDoc; label: string } | null>(null);
  // The finding whose line is open for editing, and the wording typed so far.
  const [editing, setEditing] = React.useState<{ findingId: string; text: string } | null>(null);
  // The line picked as the heading for each missing-heading finding.
  const [picked, setPicked] = React.useState<Record<string, string>>({});
  const candidates = React.useMemo(() => headingCandidates(doc), [doc]);
  // A different resume (a new upload, or the copy rebuilt from the text)
  // has nothing to undo or retype.
  // biome-ignore lint/correctness/useExhaustiveDependencies: reset when the source changes
  React.useEffect(() => {
    setUndo(null);
    setEditing(null);
    setPicked({});
  }, [doc.file.name, doc.sourceText]);
  const [print, printPortal] = usePrintResume();

  const linesById = React.useMemo(() => new Map(doc.lines.map((l) => [l.id, l])), [doc.lines]);
  const ordered = React.useMemo(
    () =>
      doc.extractionOrder.map((id) => linesById.get(id)).filter((l): l is ResumeLine => Boolean(l)),
    [doc.extractionOrder, linesById]
  );
  const orderIndex = React.useMemo(
    () => new Map(doc.extractionOrder.map((id, i) => [id, i + 1])),
    [doc.extractionOrder]
  );
  const findingsByLine = React.useMemo(() => {
    const map = new Map<string, ResumeFinding[]>();
    for (const finding of doc.findings) {
      for (const id of finding.lineIds) map.set(id, [...(map.get(id) ?? []), finding]);
    }
    return map;
  }, [doc.findings]);
  const groups = React.useMemo(
    () => groupFindings(doc.findings, doc.lines.length),
    [doc.findings, doc.lines.length]
  );
  const shown = groups.find((group) => group.key === (pointed ?? activeFinding)) ?? null;
  // Columns cover every line on the page, so they are drawn, not highlighted.
  const activeLines = React.useMemo(
    () => new Set(shown && shown.lead.detector !== 'columns' ? shown.lineIds : []),
    [shown]
  );
  const firstActive = ordered.find((line) => activeLines.has(line.id))?.id;
  React.useEffect(() => {
    if (!firstActive) return;
    const find = (root: HTMLElement | null) =>
      root?.querySelector<HTMLElement>(`[data-line="${CSS.escape(firstActive)}"]`);
    scrollWithin(listRef.current, find(listRef.current));
    scrollWithin(pageRef.current, find(pageRef.current));
  }, [firstActive]);

  const pagesWithGeometry = doc.pages.filter((page) => page.width && page.height);

  // Every repair goes through here: the copy before it is kept for undo,
  // and findings are read again from the repaired copy.
  const commit = (run: () => ResumeDoc, done: string) => {
    try {
      const repaired = run();
      // The reorder is the change the visitor asked for, so let them see it.
      withViewTransition(() => onChange(repaired));
      setUndo({ doc, label: done });
      setActiveFinding(null);
      point(null);
      setEditing(null);
      setNotice(done);
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : 'That repair could not be applied to this file.'
      );
    }
  };

  const applyRepair = (finding: ResumeFinding) => {
    const repair = finding.repairId ? REPAIRS[finding.repairId] : undefined;
    if (!repair) return;
    commit(() => repair.run(doc), repair.done);
  };

  const replaceLine = (finding: ResumeFinding) => {
    const lineId = finding.lineIds[0];
    if (!editing || !lineId) return;
    commit(() => replaceLineText(doc, lineId, editing.text.trim()), 'Line replaced.');
  };

  const nameHeading = (finding: ResumeFinding, kind: HeadingKind) => {
    const lineId = picked[finding.id];
    const line = lineId ? linesById.get(lineId) : undefined;
    if (!line) return;
    commit(
      () => renameHeading(doc, line.id, kind),
      `"${line.text.trim()}" now reads ${HEADING_LABEL[kind]}.`
    );
  };

  const undoRepair = () => {
    if (!undo) return;
    withViewTransition(() => onChange(undo.doc));
    setNotice(`Undone: ${undo.label}`);
    setUndo(null);
  };

  // Read the edited text as the new structured copy. The uploaded file is
  // never changed; repairs made to the old copy no longer apply.
  const readEditedText = () => {
    if (text === undefined) return;
    try {
      onChange({ ...fromText(text, doc.file.name), sourceText: text });
      setActiveFinding(null);
      setNotice('The clean copy now comes from the text above.');
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : 'The text above could not be read as a resume.'
      );
    }
  };

  const exportDocx = async () => {
    if (!current) return;
    setExporting(true);
    try {
      const bytes = await toDocx(doc, { rewrites });
      downloadBytes(bytes, `${baseName(doc.file.name)}-clean.docx`, DOCX_TYPE);
      const check = await checkExport(bytes);
      setNotice(
        check.ok
          ? check.contentFindings.length > 0
            ? 'Saved. We read the new file back: nothing to fix in how it reads. The optional checks above still apply.'
            : 'Saved. We read the new file back and found nothing to fix in how it reads.'
          : `Saved. Reading the new file back still shows ${summarize(check.exportFindings)}.`
      );
    } catch {
      setNotice('The file could not be written. Your resume here is unchanged.');
    } finally {
      setExporting(false);
    }
  };

  const printPdf = () => {
    if (current) print(toPrintModel(doc, { rewrites }));
  };

  const copyFixList = async () => {
    try {
      await navigator.clipboard.writeText(fixList(doc).text);
      setNotice('Fix list copied.');
    } catch {
      setNotice('Copying was blocked by the browser.');
    }
  };

  return (
    <section aria-labelledby="machine-view-title" className="space-y-6">
      <div className="space-y-2">
        <h2 id="machine-view-title" className="text-2xl font-semibold">
          Machine view
        </h2>
        <p className="max-w-[68ch] text-sm leading-relaxed text-muted-foreground">
          {doc.source === 'text'
            ? 'This is your edited text as our extractor read it, in order.'
            : `This is what our extractor read from ${doc.file.name}, in the order it read it.`}{' '}
          Employer systems differ and none publishes a pass mark, so there is no score here: only
          what was read, and what may be worth fixing.
        </p>
        <p className="text-sm font-medium text-foreground" data-testid="machine-summary">
          {summarize(doc.findings)}
        </p>
      </div>

      <div
        className={cn(
          'grid gap-6 lg:items-start',
          pagesWithGeometry.length > 0
            ? 'lg:grid-cols-[minmax(0,4fr)_minmax(0,4fr)_minmax(0,5fr)]'
            : doc.findings.length > 0 && 'lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]'
        )}
      >
        {pagesWithGeometry.length > 0 && (
          <div className="min-w-0 space-y-3 lg:sticky lg:top-24">
            <h3 className={COLUMN_HEADING}>The page</h3>
            <div
              ref={pageRef}
              className="space-y-4 lg:max-h-[calc(100dvh-14rem)] lg:overflow-y-auto"
            >
              {pagesWithGeometry.map((page) => (
                <PageSpecimen
                  key={page.index}
                  width={page.width as number}
                  height={page.height as number}
                  lines={ordered.filter((line) => line.pageIndex === page.index && line.box)}
                  columns={
                    doc.findings.some((f) => f.id === `columns:${page.index}`)
                      ? pageColumns(doc, page.index)
                      : null
                  }
                  orderIndex={orderIndex}
                  findingsByLine={findingsByLine}
                  activeLines={shown && !shown.wide ? activeLines : NO_LINES}
                  layoutShown={Boolean(shown?.wide)}
                  total={doc.lines.length}
                  label={`Page ${page.index + 1}`}
                />
              ))}
            </div>
            <ul
              aria-label="Key to the page"
              className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground"
            >
              <li className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className="h-1.5 w-4 rounded-[2px] bg-love/60" />
                Fix
              </li>
              <li className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className="h-1.5 w-4 rounded-[2px] bg-gold/60" />
                Check
              </li>
              <li className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className="h-px w-4 bg-foreground/50" />
                Reading order
              </li>
              {doc.findings.some((f) => f.detector === 'columns') && (
                <li className="inline-flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="h-3 w-0 border-l-2 border-dashed border-gold"
                  />
                  Column gap
                </li>
              )}
            </ul>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Each bar is a line of text where it sits on the page. The number is the order it was
              read in.
            </p>
          </div>
        )}

        <div className="min-w-0 space-y-3 lg:sticky lg:top-24">
          <h3 className={COLUMN_HEADING}>What was read, in order</h3>
          {ordered.length === 0 ? (
            <p className="rounded-md border border-border p-4 text-sm text-muted-foreground">
              No text could be read from this file.
            </p>
          ) : (
            <ol
              ref={listRef}
              className="max-h-[32rem] overflow-y-auto rounded-md border border-border bg-card py-2 text-sm lg:max-h-[calc(100dvh-11rem)]"
              style={{ viewTransitionName: 'machine-read-order' }}
            >
              {ordered.map((line, index) => {
                // A finding about the whole layout would repeat on every line; those
                // are shown through their own button instead.
                const pinned = findingsByLine
                  .get(line.id)
                  ?.filter((finding) => finding.lineIds.length <= MAX_PINNED_LINES);
                const active = activeLines.has(line.id);
                const origin = ORIGIN_LABEL[line.origin.kind];
                return (
                  <li
                    key={line.id}
                    data-line={line.id}
                    data-active={active ? '' : undefined}
                    className={cn(
                      'grid grid-cols-[2.5rem_minmax(0,1fr)] gap-x-2 px-3 py-1 transition-colors duration-150',
                      active && 'bg-gold/20'
                    )}
                  >
                    <span className="pt-0.5 text-right font-mono text-xs tabular-nums text-muted-foreground">
                      {index + 1}
                    </span>
                    <span className="min-w-0">
                      <span
                        className={cn(
                          'break-words text-foreground',
                          line.continuationOf && 'pl-4 text-foreground/80'
                        )}
                      >
                        {line.bullet && !line.continuationOf && (
                          <span aria-hidden="true" className="mr-1.5 text-muted-foreground">
                            •
                          </span>
                        )}
                        {line.text}
                      </span>
                      {origin && (
                        <span className="ml-2 text-xs text-muted-foreground">({origin})</span>
                      )}
                      {pinned?.map((finding) => (
                        <button
                          key={finding.id}
                          type="button"
                          onClick={() => setActiveFinding(groupKey(finding))}
                          className={cn(
                            'mt-1 block rounded-md px-2 py-0.5 text-left text-xs',
                            finding.severity === 'fix'
                              ? 'bg-love/15 text-love'
                              : 'bg-gold/15 text-gold'
                          )}
                        >
                          {finding.claim}
                        </button>
                      ))}
                    </span>
                  </li>
                );
              })}
            </ol>
          )}
        </div>

        {groups.length > 0 && (
          <div className="min-w-0 space-y-3">
            <h3 className={COLUMN_HEADING}>Findings</h3>
            <ul className="space-y-3">
              {groups.map((group) => {
                const finding = group.lead;
                const repair = finding.repairId ? REPAIRS[finding.repairId] : undefined;
                const pressed = activeFinding === group.key;
                const heading = headingKindOf(finding);
                return (
                  <li
                    key={group.key}
                    data-finding={finding.detector}
                    onMouseEnter={() => point(group.key, HOVER_INTENT_MS)}
                    onMouseLeave={() => point(null)}
                    onFocus={() => point(group.key)}
                    onBlur={(event) => {
                      if (!event.currentTarget.contains(event.relatedTarget)) point(null);
                    }}
                    className={cn(
                      'space-y-2 rounded-xl border p-4 transition-colors duration-150',
                      shown?.key === group.key ? 'border-gold bg-gold/8' : 'border-border'
                    )}
                  >
                    <p
                      className={cn(
                        'eyebrow',
                        group.severity === 'fix' ? 'text-love' : 'text-gold'
                      )}
                    >
                      {group.severity === 'fix' ? 'Fix' : 'Check'}
                    </p>
                    <p className="break-words font-medium text-foreground">{finding.claim}</p>
                    {group.count > 1 && !group.wide && group.lineIds.length > 0 && (
                      <ul className="divide-y divide-border border-y border-border">
                        {group.lineIds.map((id) => (
                          <li
                            key={id}
                            className="grid grid-cols-[2rem_minmax(0,1fr)] gap-2 py-1.5 text-sm"
                          >
                            <span className="num-index text-xs text-muted-foreground">
                              {orderIndex.get(id)}
                            </span>
                            <span className="break-words font-display text-foreground">
                              {linesById.get(id)?.text}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      {finding.explanation}
                    </p>
                    {finding.citation && (
                      <p className="text-xs text-muted-foreground">
                        Source:{' '}
                        <a
                          className="underline underline-offset-2 hover:text-foreground"
                          href={finding.citation.url}
                          rel="noreferrer noopener"
                          target="_blank"
                        >
                          {finding.citation.label}
                        </a>
                      </p>
                    )}
                    {finding.repairId === 'replace-line' && finding.lineIds[0] && (
                      <LineEditor
                        findingId={finding.id}
                        original={linesById.get(finding.lineIds[0])?.text ?? ''}
                        editing={editing?.findingId === finding.id ? editing.text : null}
                        onStart={(value) => setEditing({ findingId: finding.id, text: value })}
                        onType={(value) => setEditing({ findingId: finding.id, text: value })}
                        onCancel={() => setEditing(null)}
                        onSave={() => replaceLine(finding)}
                      />
                    )}
                    {finding.repairId === 'rename-heading' && heading && candidates.length > 0 && (
                      <HeadingPicker
                        findingId={finding.id}
                        kind={heading}
                        candidates={candidates}
                        value={picked[finding.id] ?? ''}
                        onPick={(lineId) =>
                          setPicked((current) => ({ ...current, [finding.id]: lineId }))
                        }
                        onRename={() => nameHeading(finding, heading)}
                      />
                    )}
                    <div className="flex flex-wrap gap-2 pt-1">
                      {repair && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => applyRepair(finding)}
                        >
                          {repair.label}
                        </Button>
                      )}
                      {group.lineIds.length > 0 && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          aria-pressed={pressed}
                          onClick={() => {
                            setActiveFinding(pressed ? null : group.key);
                            if (pressed) point(null);
                            // On a narrow screen what it points at is above, out of sight.
                            else {
                              const target = finding.detector === 'columns' ? pageRef : listRef;
                              target.current?.scrollIntoView?.({ block: 'nearest' });
                            }
                          }}
                          className="underline decoration-border underline-offset-4"
                        >
                          {finding.detector === 'columns'
                            ? pressed
                              ? 'Stop showing'
                              : 'Show on the page'
                            : pressed
                              ? 'Hide the lines'
                              : 'Show the lines'}
                        </Button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>

      <div className="space-y-3 border-t border-border pt-5">
        <h3 className="text-lg font-semibold text-foreground">Take it with you</h3>
        <p className="max-w-[68ch] text-sm leading-relaxed text-muted-foreground">
          The clean copy is one column with standard headings and real bullets, built from the text
          above. Your uploaded file is never changed.
        </p>
        {!current && (
          <div
            className="space-y-2 rounded-xl border border-gold/50 bg-gold/8 p-4"
            data-testid="clean-copy-stale"
          >
            <p className="text-sm leading-relaxed text-foreground">
              The text above has changed since{' '}
              {doc.source === 'text' ? 'this copy was made' : `${doc.file.name} was read`}. This
              view and the clean copy still show the earlier text, so the download is off until they
              agree.
            </p>
            <Button type="button" size="sm" variant="outline" onClick={readEditedText}>
              Build the clean copy from the text above
            </Button>
          </div>
        )}
        <p className="text-sm text-foreground" data-testid="clean-copy-rewrites">
          {rewriteCount > 0
            ? `${rewriteCount} ${rewriteCount === 1 ? 'line you rewrote below is' : 'lines you rewrote below are'} in the clean copy in ${rewriteCount === 1 ? 'its' : 'their'} new wording.`
            : 'Lines you rewrite below go into the clean copy in their new wording.'}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant={primary ? 'default' : 'outline'}
            onClick={exportDocx}
            disabled={exporting || !ordered.length || !current}
          >
            {exporting ? 'Writing the file' : 'Download clean .docx'}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={printPdf}
            disabled={!ordered.length || !current}
          >
            Print or save as PDF
          </Button>
          {doc.findings.length > 0 && (
            <Button type="button" variant="outline" onClick={copyFixList}>
              Copy the fix list
            </Button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <p role="status" className="min-h-5 text-sm text-foreground">
            {notice}
          </p>
          {undo && (
            <Button type="button" size="sm" variant="outline" onClick={undoRepair}>
              Undo the last repair
            </Button>
          )}
        </div>
        {saveError && (
          <div
            className="space-y-2 rounded-xl border border-gold/50 bg-gold/8 p-4"
            role="alert"
            data-testid="machine-save-error"
          >
            <p className="text-sm leading-relaxed text-foreground">
              This copy is not saved on this device. {saveError} It stays on this page until you
              close it, and the downloads above still work.
            </p>
            {onRetrySave && (
              <Button type="button" size="sm" variant="outline" onClick={onRetrySave}>
                Try saving again
              </Button>
            )}
          </div>
        )}
      </div>

      {printPortal}
    </section>
  );
}

const NO_LINES: Set<string> = new Set();

type SpecimenProps = {
  width: number;
  height: number;
  /** This page's lines with a position, in the order they were read. */
  lines: ResumeLine[];
  /** The two columns found on this page, or null when it reads as one. */
  columns: ResumeLine[][] | null;
  orderIndex: Map<string, number>;
  findingsByLine: Map<string, ResumeFinding[]>;
  activeLines: Set<string>;
  /** A finding about the whole layout is being pointed at. */
  layoutShown: boolean;
  total: number;
  label: string;
};

/** Where the gap between two columns runs, in page points. */
function gutterOf(columns: ResumeLine[][] | null) {
  if (!columns || columns.length < 2) return null;
  const left = columns[0].flatMap((line) => (line.box ? [line.box] : []));
  const right = columns[1].flatMap((line) => (line.box ? [line.box] : []));
  if (!left.length || !right.length) return null;
  const boxes = [...left, ...right];
  const top = Math.min(...boxes.map((box) => box.y));
  return {
    x:
      (Math.max(...left.map((box) => box.x + box.width)) + Math.min(...right.map((box) => box.x))) /
      2,
    top,
    height: Math.max(...boxes.map((box) => box.y + box.height)) - top,
  };
}

/** A page drawn from geometry alone: one bar per line, where the line sits. */
function PageSpecimen({
  width,
  height,
  lines,
  columns,
  orderIndex,
  findingsByLine,
  activeLines,
  layoutShown,
  total,
  label,
}: SpecimenProps) {
  const gutter = gutterOf(columns);
  return (
    <figure className="m-0">
      <div
        role="img"
        aria-label={`${label}: ${lines.length} lines of text shown where they sit on the page${
          gutter ? ', in two columns' : ''
        }`}
        className="@container relative w-full overflow-hidden rounded-md border border-border bg-card"
        style={{ aspectRatio: `${width} / ${height}` }}
      >
        {/* Inset, so the numbers have a margin of their own and never clip. */}
        <div className="absolute inset-y-2 right-3 left-7">
          <svg
            aria-hidden="true"
            className="absolute inset-0 size-full overflow-visible"
            viewBox={`0 0 ${width} ${height}`}
            preserveAspectRatio="none"
          >
            <polyline
              data-testid="read-order-line"
              points={lines
                .flatMap((line) =>
                  line.box ? [`${line.box.x},${line.box.y + line.box.height / 2}`] : []
                )
                .join(' ')}
              fill="none"
              stroke={layoutShown ? 'hsl(var(--gold))' : 'hsl(var(--foreground) / 0.4)'}
              strokeWidth={layoutShown ? 2 : 1}
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          {gutter && (
            <span
              aria-hidden="true"
              data-testid="column-gutter"
              className={cn(
                'absolute -translate-x-1/2 border-gold border-dashed',
                layoutShown ? 'border-l-4' : 'border-l-2'
              )}
              style={{
                left: `${(gutter.x / width) * 100}%`,
                top: `${(gutter.top / height) * 100}%`,
                height: `${(gutter.height / height) * 100}%`,
              }}
            />
          )}
          {lines.map((line) => {
            const box = line.box;
            if (!box) return null;
            const flagged = findingsByLine.get(line.id)?.filter((f) => !isWide(f, total));
            const severity = flagged?.some((f) => f.severity === 'fix')
              ? 'fix'
              : flagged?.length
                ? 'check'
                : null;
            const active = activeLines.has(line.id);
            return (
              <span
                key={line.id}
                aria-hidden="true"
                data-line={line.id}
                data-severity={severity ?? undefined}
                className={cn(
                  'absolute rounded-[2px] transition-colors duration-150',
                  severity === 'fix'
                    ? 'bg-love/60'
                    : severity === 'check'
                      ? 'bg-gold/60'
                      : 'bg-foreground/20',
                  active && 'bg-gold ring-2 ring-gold/60'
                )}
                style={{
                  left: `${(box.x / width) * 100}%`,
                  top: `${(box.y / height) * 100}%`,
                  width: `${Math.max((box.width / width) * 100, 1)}%`,
                  height: `${Math.max((box.height / height) * 100, 0.6)}%`,
                }}
              >
                <span
                  data-order
                  className={cn(
                    'absolute top-1/2 right-full mr-0.5 -translate-y-1/2 rounded-[2px] bg-card px-0.5 font-mono text-[clamp(0.5rem,2.6cqw,0.65rem)] leading-none tabular-nums',
                    active ? 'font-semibold text-gold' : 'text-muted-foreground'
                  )}
                >
                  {orderIndex.get(line.id)}
                </span>
              </span>
            );
          })}
        </div>
      </div>
      <figcaption className="mt-1 text-xs text-muted-foreground">{label}</figcaption>
    </figure>
  );
}

type LineEditorProps = {
  findingId: string;
  original: string;
  /** The wording being typed, or null while the editor is closed. */
  editing: string | null;
  onStart: (value: string) => void;
  onType: (value: string) => void;
  onCancel: () => void;
  onSave: () => void;
};

/** Fix one damaged line in place: the line as read, ready to retype. */
function LineEditor({
  findingId,
  original,
  editing,
  onStart,
  onType,
  onCancel,
  onSave,
}: LineEditorProps) {
  const id = `${findingId}-line`;
  if (editing === null) {
    return (
      <Button type="button" size="sm" variant="outline" onClick={() => onStart(original)}>
        Retype this line
      </Button>
    );
  }
  return (
    <form
      className="space-y-2"
      onSubmit={(event) => {
        event.preventDefault();
        onSave();
      }}
    >
      <label htmlFor={id} className="block text-sm font-medium text-foreground">
        The line as it should read
      </label>
      <input
        id={id}
        // biome-ignore lint/a11y/noAutofocus: opened by the visitor's own press
        autoFocus
        value={editing}
        onChange={(event) => onType(event.target.value)}
        className="min-h-11 w-full rounded-lg border border-border bg-card px-3 text-sm text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-foam"
      />
      <p className="text-xs text-muted-foreground">Was read as: {original}</p>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" variant="outline" disabled={!editing.trim()}>
          Use this wording
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

type HeadingPickerProps = {
  findingId: string;
  kind: HeadingKind;
  candidates: ResumeLine[];
  value: string;
  onPick: (lineId: string) => void;
  onRename: () => void;
};

/** "Which line is your Experience heading?" Rename the one the visitor names. */
function HeadingPicker({
  findingId,
  kind,
  candidates,
  value,
  onPick,
  onRename,
}: HeadingPickerProps) {
  const id = `${findingId}-pick`;
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block text-sm font-medium text-foreground">
        Is one of these your {HEADING_LABEL[kind].toLowerCase()} heading?
      </label>
      <select
        id={id}
        value={value}
        onChange={(event) => onPick(event.target.value)}
        className="min-h-11 w-full max-w-sm rounded-lg border border-border bg-card px-2 text-sm text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-foam"
      >
        <option value="">Pick a line</option>
        {candidates.map((line) => (
          <option key={line.id} value={line.id}>
            {line.text.trim()}
          </option>
        ))}
      </select>
      <Button type="button" size="sm" variant="outline" disabled={!value} onClick={onRename}>
        Rename it {HEADING_LABEL[kind]}
      </Button>
    </div>
  );
}
