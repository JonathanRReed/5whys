import type * as React from 'react';
import { cn } from '../../lib/utils';
import { WHY_COUNT } from './shared';

type Props = {
  /** The condensed answers accepted so far, in the visitor's words. */
  chain: string[];
  sequentialCount: number;
  /** Depths the visitor has just answered here, whose root segment draws itself. */
  grown: ReadonlySet<number>;
  /** The visitor's own why, set under the tip once all five are answered. */
  why: string;
  /** The last answer was just typed here, so the tip and the why fade in. */
  lit?: boolean;
  className?: string;
};

/*
 * The drawing keeps the homepage's Fig. 1 language: a ground line, a small
 * plant above it, a taproot running from green to brass, rootlets, and a
 * numbered node for each depth. Rows have a fixed height so the root and the
 * labels beside it stay together in every typeface.
 */
const SURFACE = 52;
const PITCH = 76;
const X = 40;
const nodeY = (index: number) => SURFACE + PITCH * index + PITCH / 2 + 4;
const HEIGHT = nodeY(WHY_COUNT - 1) + 22;

/** The stretch of root that ends at a depth, swaying a little each way. */
function segment(index: number) {
  const from = index === 0 ? SURFACE : nodeY(index - 1);
  const to = nodeY(index);
  const sway = index % 2 === 0 ? -7 : 7;
  const mid = (to - from) / 3;
  return `M${X} ${from} C${X + sway} ${from + mid} ${X - sway} ${to - mid} ${X} ${to}`;
}

function rootlet(index: number) {
  const y = nodeY(index) - 34;
  const side = index % 2 === 0 ? -1 : 1;
  return `M${X} ${y} C${X + side * 12} ${y + 5} ${X + side * 19} ${y + 13} ${X + side * 28} ${y + 26}`;
}

export default function WhyTaproot({
  chain,
  sequentialCount,
  grown,
  why,
  lit = false,
  className,
}: Props) {
  const complete = sequentialCount === WHY_COUNT;
  return (
    <figure className={cn('m-0', className)} data-testid="why-taproot">
      <div className="relative" style={{ height: HEIGHT }}>
        <span
          aria-hidden="true"
          className="absolute inset-x-0 border-t border-dashed border-border"
          style={{ top: SURFACE }}
        />
        <svg
          aria-hidden="true"
          width="80"
          height={HEIGHT}
          viewBox={`0 0 80 ${HEIGHT}`}
          className="absolute left-0 top-0 overflow-visible"
          fill="none"
        >
          <defs>
            <linearGradient
              id="why-taproot-ink"
              gradientUnits="userSpaceOnUse"
              x1="0"
              y1={SURFACE}
              x2="0"
              y2={HEIGHT}
            >
              <stop offset="0%" stopColor="hsl(var(--foam))" />
              <stop offset="100%" stopColor="hsl(var(--gold))" />
            </linearGradient>
          </defs>
          <g stroke="hsl(var(--foam))" strokeWidth="1.8" strokeLinecap="round">
            <path d={`M${X} ${SURFACE} C${X} 38 ${X} 26 ${X} 14`} />
            <path
              d="M40 36 C27 33 19 23 20 12 C31 15 40 23 40 36 Z"
              fill="hsl(var(--foam) / 0.14)"
            />
            <path d="M40 27 C53 24 61 14 60 4 C49 7 40 15 40 27 Z" fill="hsl(var(--foam) / 0.14)" />
          </g>
          {Array.from({ length: WHY_COUNT }, (_, index) => {
            const reached = index < sequentialCount;
            return (
              <g key={index} style={{ '--depth': index } as React.CSSProperties}>
                {/* Where the root has not gone yet. */}
                <path d={segment(index)} stroke="hsl(var(--border))" strokeDasharray="2 5" />
                {/* Always in the page, so a drawn segment never draws twice. */}
                <g opacity={reached ? 1 : 0}>
                  <path
                    d={rootlet(index)}
                    stroke="hsl(var(--foam))"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    opacity="0.7"
                    className={grown.has(index) ? 'why-after' : undefined}
                  />
                  <path
                    d={segment(index)}
                    pathLength="1"
                    stroke="url(#why-taproot-ink)"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                    data-grown={grown.has(index) ? '' : undefined}
                    className={grown.has(index) ? 'why-grow' : undefined}
                  />
                </g>
                <line
                  x1={X + 6}
                  y1={nodeY(index)}
                  x2="80"
                  y2={nodeY(index)}
                  stroke="hsl(var(--border))"
                  strokeDasharray="2 4"
                />
              </g>
            );
          })}
          {complete && (
            <circle
              cx={X}
              cy={nodeY(WHY_COUNT - 1)}
              r="15"
              fill="hsl(var(--gold) / 0.24)"
              className={lit ? 'why-tip' : undefined}
            />
          )}
        </svg>
        <p className="eyebrow absolute right-0 text-muted-foreground" style={{ top: SURFACE - 20 }}>
          Surface
        </p>
        <ol className="m-0 list-none p-0">
          {Array.from({ length: WHY_COUNT }, (_, index) => {
            const reached = index < sequentialCount;
            const current = index === sequentialCount;
            const tip = index === WHY_COUNT - 1;
            return (
              <li key={index}>
                <span
                  role="img"
                  aria-label={`Depth ${index + 1}: ${
                    reached ? 'Completed' : current ? 'Current step' : 'Pending'
                  }`}
                  aria-current={current ? 'step' : undefined}
                  className={cn(
                    'absolute flex size-5 items-center justify-center rounded-full border-[1.6px] font-mono text-[0.65rem] leading-none',
                    reached
                      ? tip
                        ? 'border-gold bg-gold text-background'
                        : 'border-foam bg-background text-foreground'
                      : current
                        ? 'border-foam bg-foam text-background'
                        : 'border-border bg-background text-muted-foreground'
                  )}
                  style={{ left: X - 10, top: nodeY(index) - 10 }}
                >
                  {index + 1}
                </span>
                <span
                  className="absolute left-[5.5rem] right-0 flex items-center"
                  style={
                    {
                      top: nodeY(index) - PITCH / 2,
                      height: PITCH,
                      '--depth': index,
                    } as React.CSSProperties
                  }
                >
                  <span
                    className={cn(
                      'line-clamp-2 break-words leading-snug',
                      grown.has(index) && 'why-after',
                      reached
                        ? 'font-display text-sm text-foreground'
                        : 'text-xs text-muted-foreground'
                    )}
                  >
                    {reached ? chain[index] : current ? 'You are here' : ''}
                  </span>
                </span>
              </li>
            );
          })}
        </ol>
      </div>

      {complete && why && (
        <div className={cn('mt-2 border-t border-gold/50 pt-4', lit && 'why-tip')}>
          <p className="eyebrow text-gold">Your why</p>
          <p className="mt-2 line-clamp-6 break-words font-display text-2xl leading-snug text-foreground">
            {why}
          </p>
        </div>
      )}
      <figcaption className="mt-4 flex justify-between gap-3 border-t border-border pt-2">
        <span className="eyebrow">Fig. 1</span>
        <span className="eyebrow text-right text-muted-foreground">
          {sequentialCount} of {WHY_COUNT} down
        </span>
      </figcaption>
    </figure>
  );
}
