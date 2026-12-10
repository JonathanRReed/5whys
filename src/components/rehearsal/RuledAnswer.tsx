import * as React from 'react';
import { cn } from '../../lib/utils';
import type { MarginMark } from './margin';

/** The writing and its highlight copy must wrap identically. */
const SHEET =
  'm-0 w-full whitespace-pre-wrap wrap-break-word px-3 py-0 font-display text-lg leading-8';

/** Everything noted about one line of the answer. */
type Line = {
  key: number;
  top: number;
  notes: { label: string; quote?: string; count: number }[];
};

const NO_MARKS: readonly MarginMark[] = [];

/** The text cut wherever a mark starts or ends, so marks may overlap. */
function pieces(text: string, marks: readonly MarginMark[]) {
  const cuts = [...new Set([0, text.length, ...marks.flatMap((m) => [m.start, m.end])])].sort(
    (a, b) => a - b
  );
  return cuts.slice(0, -1).map((start, i) => {
    const end = cuts[i + 1];
    const over = marks.filter((mark) => mark.start < end && mark.end > start);
    return {
      start,
      text: text.slice(start, end),
      kinds: new Set(over.map((mark) => mark.kind)),
      opens: marks.flatMap((mark, at) => (mark.start === start ? [at] : [])),
    };
  });
}

/**
 * An answer on ruled paper. With marks, each counted word is tinted where it
 * sits and its note is written in the margin on the same line. The text stays
 * an ordinary text box: the tint is a copy of the words drawn behind it.
 */
export default function RuledAnswer({
  id,
  label,
  value,
  onChange,
  onFocus,
  placeholder = '',
  marks: given,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  onFocus?: () => void;
  placeholder?: string;
  /** Passing a list, even an empty one, keeps a margin for notes. */
  marks?: readonly MarginMark[];
}) {
  const marks = given ?? NO_MARKS;
  const sheet = React.useRef<HTMLDivElement>(null);
  const margin = React.useRef<HTMLUListElement>(null);
  const [tops, setTops] = React.useState<number[]>([]);
  const [height, setHeight] = React.useState(0);

  // Where each mark's line falls. Read again when the sheet changes size, for
  // a narrower window, a larger text size, or a typeface that loads late.
  React.useLayoutEffect(() => {
    const node = sheet.current;
    if (!node) return undefined;
    const measure = () => {
      const next = marks.map(
        (_, at) => node.querySelector<HTMLElement>(`[data-opens~="${at}"]`)?.offsetTop ?? 0
      );
      setTops((old) => (String(old) === String(next) ? old : next));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [marks]);

  // One entry per line, so notes sit beside their words and "um" twice reads once.
  const lines: Line[] = [];
  for (const [at, mark] of marks.entries()) {
    const top = tops[at] ?? 0;
    let line = lines.find((entry) => entry.top === top);
    if (!line) {
      line = { key: mark.start, top, notes: [] };
      lines.push(line);
    }
    const same = line.notes.find((note) => note.label === mark.label);
    if (same) same.count += 1;
    else line.notes.push({ label: mark.label, quote: mark.quote, count: 1 });
  }

  // Notes that would overlap move down the margin.
  React.useLayoutEffect(() => {
    const list = margin.current;
    if (!list) return;
    let bottom = 0;
    for (const note of list.querySelectorAll<HTMLElement>('li')) {
      const top = Math.max(Number(note.dataset.top), bottom);
      note.style.setProperty('--note-top', `${top}px`);
      bottom = top + note.offsetHeight;
    }
    setHeight(bottom);
  });

  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-sm text-muted-foreground">
        {label}
      </label>
      <div
        // The margin is held from the start, so the words do not rewrap when a note appears.
        className={cn(given && 'sm:grid sm:grid-cols-[minmax(0,1fr)_9rem] sm:gap-x-4')}
      >
        {/* A little past the last rule, so the rounded corner does not clip it. */}
        <div className="ruled-paper relative min-h-42 rounded-md pb-2 focus-within:ring-2 focus-within:ring-ring">
          <div ref={sheet} aria-hidden="true" className={cn(SHEET, 'relative text-transparent')}>
            {value
              ? pieces(value, marks).map((piece) => (
                  <span
                    key={piece.start}
                    data-opens={piece.opens.length ? piece.opens.join(' ') : undefined}
                    data-mark={piece.kinds.size ? [...piece.kinds].join(' ') : undefined}
                    className={cn(
                      (piece.kinds.has('filler') || piece.kinds.has('pause')) && 'bg-love/20',
                      piece.kinds.has('pause') && 'shadow-pause-mark',
                      piece.kinds.has('found') &&
                        'underline decoration-love decoration-2 underline-offset-[6px]'
                    )}
                  >
                    {piece.text}
                  </span>
                ))
              : // Our words, so they are not set like the visitor's.
                placeholder && <span className="font-sans text-base">{placeholder}</span>}
            {/* A last line break still needs its line. */}
            {'​'}
          </div>
          <textarea
            id={id}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            onFocus={onFocus}
            placeholder={placeholder}
            className={cn(
              SHEET,
              'absolute inset-0 h-full resize-none overflow-hidden border-0 bg-transparent text-foreground outline-hidden placeholder:font-sans placeholder:text-base placeholder:text-muted-foreground'
            )}
          />
        </div>
        {marks.length > 0 && (
          <ul
            ref={margin}
            aria-label="Notes in the margin"
            data-testid="margin-notes"
            className="relative mt-2 space-y-1 text-xs leading-4 text-muted-foreground sm:mt-0 sm:min-h-(--margin-height) sm:space-y-0"
            style={{ '--margin-height': `${height}px` } as React.CSSProperties}
          >
            {lines.map((line) => (
              <li
                key={line.key}
                data-top={line.top}
                className="border-t border-love/40 pt-1 sm:absolute sm:inset-x-0 sm:top-(--note-top) sm:border-0 sm:pt-2"
              >
                {line.notes.map((note, at) => (
                  <React.Fragment key={note.label}>
                    {at > 0 && ', '}
                    {note.quote && (
                      <span className="text-foreground sm:sr-only">“{note.quote}” </span>
                    )}
                    {note.label}
                    {note.count > 1 && ` ${note.count} times`}
                  </React.Fragment>
                ))}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
