import * as React from 'react';
import { NEEDS_MORE } from '../../lib/pay-money';
import { cn } from '../../lib/utils';

/** One line of the worked-out figures: its name, the figure, and how it was reached. */
export interface FigureRow {
  term: string;
  value: string;
  /**
   * The arithmetic with the visitor's own numbers ("$800 × 52 ÷ 12"), "as
   * written" for a figure that is the number typed, or the inputs a blank
   * figure is waiting on ("needs weeks a year"). Empty when there is nothing
   * to say, such as before any pay is typed.
   */
  working: string;
  /** True when `working` is arithmetic, so a screen reader hears "worked out as" first. */
  arithmetic: boolean;
}

export const TOTAL_TERM = 'Total base pay';

/** Hours a week past which hourly work is usually paid as overtime in the United States. */
export const OVERTIME_AFTER_HOURS = 40;

/** A figure that fades in when it changes, so the eye finds what the last field moved. */
function Changing({ text, animate }: { text: string; animate: boolean }) {
  const ref = React.useRef<HTMLSpanElement>(null);
  const seen = React.useRef(text);
  React.useEffect(() => {
    if (seen.current === text) return;
    seen.current = text;
    if (!animate || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    ref.current?.animate?.([{ opacity: 0.1 }, { opacity: 1 }], {
      duration: 200,
      easing: 'ease-out',
    });
  }, [text, animate]);
  return <span ref={ref}>{text}</span>;
}

/**
 * The figures set like a receipt: each line has a dotted leader to its amount
 * and the arithmetic under it, with a double rule over the total. A figure
 * that cannot be worked out yet leaves its line blank.
 */
export function Tally({ rows, animate }: { rows: FigureRow[]; animate: boolean }) {
  return (
    <dl className="space-y-3">
      {rows.map(({ term, value, working, arithmetic }) => {
        const total = term === TOTAL_TERM;
        const blank = value === NEEDS_MORE;
        return (
          <div
            key={term}
            id={total ? 'pay-total' : undefined}
            className={cn(
              'flex flex-wrap items-baseline justify-end gap-x-3',
              total &&
                "before:rule-double before:mt-1 before:mb-3 before:basis-full before:content-['']"
            )}
          >
            <dt
              className={cn(
                'flex min-w-0 flex-1 basis-36 items-baseline gap-2 text-sm',
                total
                  ? 'font-medium text-foreground'
                  : "text-muted-foreground after:min-w-4 after:flex-1 after:border-b after:border-dotted after:border-muted-foreground/45 after:content-['']"
              )}
            >
              {term}
            </dt>
            <dd
              className={cn(
                // A long figure wraps inside the slip instead of widening the page,
                // between words where it can ("a month", not "a m onth").
                'min-w-0 max-w-full text-right tabular-nums wrap-anywhere text-foreground',
                total && !blank
                  ? 'font-display text-2xl font-semibold sm:text-3xl'
                  : 'font-mono text-base'
              )}
            >
              {blank ? (
                <span className="sr-only">{NEEDS_MORE}</span>
              ) : (
                <Changing text={value} animate={animate} />
              )}
            </dd>
            {working && (
              // The working belongs to the same term: a screen reader hears it
              // after the figure, as part of what the figure is.
              <dd
                className="basis-full text-right font-mono text-xs leading-relaxed tabular-nums text-muted-foreground wrap-anywhere"
                data-testid="pay-working"
              >
                {arithmetic && <span className="sr-only">Worked out as </span>}
                {/* An operator stays with the number after it when the line wraps. */}
                {working.replace(/ ([×÷+]) /g, ' $1 ')}
              </dd>
            )}
          </div>
        );
      })}
    </dl>
  );
}

const WEEKS_IN_A_YEAR = 52;

/**
 * The weeks and hours typed, drawn against a calendar year: one tick a week,
 * as tall as its hours, with overtime stacked on top in a lighter shade. The
 * caption says the same thing in words.
 */
export function ScheduleStrip({
  weeks,
  hours,
  overtime,
}: {
  weeks: number;
  hours: number;
  overtime: number;
}) {
  // A 40-hour week fills the strip; longer weeks rescale it rather than overflow.
  const scale = Math.max(OVERTIME_AFTER_HOURS, hours + overtime);
  const share = (value: number) => `${(value / scale) * 100}%`;
  const plural = (value: number, word: string) => `${value} ${word}${value === 1 ? '' : 's'}`;
  return (
    <figure className="space-y-1.5" data-testid="pay-schedule">
      <div aria-hidden="true" className="flex h-8 items-stretch gap-px">
        {Array.from({ length: WEEKS_IN_A_YEAR }, (_, week) => {
          const part = Math.min(1, Math.max(0, weeks - week));
          return (
            // biome-ignore lint/suspicious/noArrayIndexKey: the ticks are the weeks of a year, in order
            <span key={week} className="flex min-w-0 flex-1 flex-col justify-end">
              {part > 0 ? (
                <span
                  className="flex h-full flex-col justify-end"
                  style={{ width: `${part * 100}%` }}
                >
                  {overtime > 0 && (
                    <span className="bg-madder/40" style={{ height: share(overtime) }} />
                  )}
                  <span className="bg-madder" style={{ height: share(hours) }} />
                </span>
              ) : (
                <span className="h-px bg-muted-foreground/45" />
              )}
            </span>
          );
        })}
      </div>
      <figcaption className="text-xs text-muted-foreground">
        {weeks} of {WEEKS_IN_A_YEAR} weeks, {plural(hours, 'hour')} a week
        {overtime > 0 ? `, plus ${plural(overtime, 'overtime hour')}` : ''}.
      </figcaption>
    </figure>
  );
}

/**
 * On a narrow screen the figures sit below the fields, so while the fields are
 * on screen and the total is not, the hourly and total ride the bottom edge.
 */
export function TallyBar({ hourly, total }: { hourly: string; total: string }) {
  const [show, setShow] = React.useState(false);

  React.useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const fields = document.getElementById('pay-inputs');
    const figure = document.getElementById('pay-total');
    if (!fields || !figure) return;
    const seen = new Map<Element, boolean>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) seen.set(entry.target, entry.isIntersecting);
        setShow(seen.get(fields) === true && seen.get(figure) === false);
      },
      // A total hidden behind the bar itself does not count as seen.
      { rootMargin: '0px 0px -80px 0px' }
    );
    observer.observe(fields);
    observer.observe(figure);
    // The browser leaves a half-hidden field where it is on focus; this brings
    // it all the way above the room kept for the bar.
    const clear = (event: FocusEvent) =>
      (event.target as HTMLElement).scrollIntoView({ block: 'nearest', behavior: 'instant' });
    fields.addEventListener('focusin', clear);
    return () => {
      observer.disconnect();
      fields.removeEventListener('focusin', clear);
    };
  }, []);

  // Always in the page once there are figures, so the room fields keep under
  // them (see globals.css) does not appear only after the bar does.
  return (
    <a
      hidden={!show}
      href="#pay-figures"
      data-testid="pay-bar"
      // The right edge stops short of the scroll-to-top button.
      className="pay-bar fixed bottom-6 left-3 right-20 z-30 flex min-h-11 flex-wrap items-center justify-between gap-x-4 rounded-xl bg-popover px-4 py-2 font-mono text-sm tabular-nums text-popover-foreground shadow-lg ring-1 ring-border animate-in fade-in-0 slide-in-from-bottom-2 duration-200 motion-reduce:animate-none focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring lg:hidden print:hidden"
    >
      <span className="min-w-0 wrap-anywhere">{hourly}</span>
      <span className="min-w-0 font-semibold wrap-anywhere">{total}</span>
      <span className="sr-only">. See how each figure was worked out</span>
    </a>
  );
}
