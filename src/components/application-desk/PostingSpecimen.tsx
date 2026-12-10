import * as React from 'react';
import { isSourceSpan, type PostingRequirement } from '../../lib/posting';
import { cn } from '../../lib/utils';
import { centerWithin } from './lift';
import { SECTION_DOT, SECTION_LABEL, SECTION_LINE, SECTION_MARK, SECTION_ORDER } from './sections';

/** How long a pointer or focus rests on a row before the posting follows it. */
const INTENT_MS = 120;

/**
 * The posting itself, unaltered, with each requirement marked on the sentence
 * it came from. The box scrolls on its own: it follows the row the visitor is
 * on, and says with a fade that more of the posting is below.
 */
export default function PostingSpecimen({
  text,
  requirements,
  activeId,
  onActive,
  onPick,
  className,
}: {
  text: string;
  requirements: readonly PostingRequirement[];
  activeId?: string | null;
  onActive?: (id: string | null) => void;
  /** A mark was pressed: take the visitor to its row. */
  onPick?: (id: string) => void;
  className?: string;
}) {
  const region = React.useRef<HTMLElement | null>(null);
  const [scrolls, setScrolls] = React.useState(false);
  const [more, setMore] = React.useState(false);
  const pick = React.useRef(onPick);
  pick.current = onPick;

  const watch = React.useCallback((box: HTMLElement | null) => {
    region.current = box;
    if (!box) return;
    const measure = () => {
      setScrolls(box.scrollHeight > box.clientHeight);
      setMore(box.scrollHeight - box.clientHeight - box.scrollTop > 4);
    };
    // A shortcut for a pointer. The list is the keyboard's way round, and
    // focusing a row there brings its mark into view.
    const press = (event: MouseEvent) => {
      const mark = (event.target as Element).closest?.('mark[id]');
      if (mark && !window.getSelection()?.toString()) pick.current?.(mark.id.slice('mark-'.length));
    };
    measure();
    box.addEventListener('scroll', measure, { passive: true });
    box.addEventListener('click', press);
    const stop = () => {
      box.removeEventListener('scroll', measure);
      box.removeEventListener('click', press);
    };
    if (typeof ResizeObserver === 'undefined') return stop;
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    if (box.firstElementChild) observer.observe(box.firstElementChild);
    return () => {
      observer.disconnect();
      stop();
    };
  }, []);

  React.useEffect(() => {
    if (!activeId) return undefined;
    const timer = window.setTimeout(() => {
      const box = region.current;
      const mark = document.getElementById(`mark-${activeId}`);
      // A pointer resting on the mark itself is already looking at it.
      if (box && mark && box.contains(mark) && !mark.matches(':hover')) centerWithin(box, mark);
    }, INTENT_MS);
    return () => window.clearTimeout(timer);
  }, [activeId]);

  // The posting, cut into plain text and the sentences requirements came from.
  const marks = requirements
    .filter((r) => r.status !== 'dismissed' && isSourceSpan(r.span, text))
    .sort((a, b) => (a.span?.start ?? 0) - (b.span?.start ?? 0));
  const pieces: React.ReactNode[] = [];
  let cursor = 0;
  for (const requirement of marks) {
    const span = requirement.span;
    if (!span || span.start < cursor) continue;
    if (span.start > cursor) pieces.push(text.slice(cursor, span.start));
    pieces.push(
      <mark
        key={requirement.id}
        id={`mark-${requirement.id}`}
        data-active={activeId === requirement.id || undefined}
        className={cn(
          'rounded-[3px] px-0.5 text-foreground underline underline-offset-4 transition-colors',
          SECTION_MARK[requirement.section],
          SECTION_LINE[requirement.section],
          onPick && 'cursor-pointer',
          requirement.status === 'confirmed' && 'decoration-2',
          activeId === requirement.id && 'ring-2 ring-gold/70 lg:bg-gold/45'
        )}
        onMouseEnter={onActive && (() => onActive(requirement.id))}
        onMouseLeave={onActive && (() => onActive(null))}
      >
        <span className="sr-only">{SECTION_LABEL[requirement.section]}: </span>
        {text.slice(span.start, span.end)}
      </mark>
    );
    cursor = span.end;
  }
  if (cursor < text.length) pieces.push(text.slice(cursor));

  return (
    <div className={cn('space-y-3', className)}>
      <ul
        aria-label="Key to the highlights"
        className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground"
      >
        {SECTION_ORDER.map((section) => (
          <li key={section} className="flex items-center gap-1.5">
            <span
              className={cn('forced-fill h-2 w-2 rounded-full', SECTION_DOT[section])}
              aria-hidden="true"
            />
            <span className={cn('underline underline-offset-4', SECTION_LINE[section])}>
              {SECTION_LABEL[section]}
            </span>
          </li>
        ))}
      </ul>
      <div className="relative">
        {/* Give the scroll region a Tab stop in browsers that do not add one. */}
        <section
          ref={watch}
          aria-label="The posting, highlighted"
          tabIndex={scrolls ? 0 : undefined}
          className="max-h-[36rem] overflow-y-auto rounded-md border border-border bg-card p-5 font-display text-[0.95rem] leading-7 whitespace-pre-wrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:p-6 lg:max-h-[calc(100dvh-11rem)]"
          data-testid="posting-specimen"
        >
          <div>{pieces}</div>
        </section>
        <div
          aria-hidden="true"
          data-testid="posting-more"
          className={cn(
            'pointer-events-none absolute inset-x-px bottom-px h-12 rounded-b-md bg-linear-to-t from-card to-transparent transition-opacity duration-150',
            more ? 'opacity-100' : 'opacity-0'
          )}
        />
      </div>
    </div>
  );
}
