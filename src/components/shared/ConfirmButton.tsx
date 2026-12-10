import * as React from 'react';
import { cn } from '../../lib/utils';

type Props = {
  /** Resting label, e.g. "Clear history". */
  children: React.ReactNode;
  /** What the second press does, e.g. "Delete 12 snapshots". Names the stakes. */
  confirmLabel: string;
  onConfirm: () => void;
  className?: string;
  id?: string;
  disabled?: boolean;
  /** A separate control has already opened this confirmation. */
  initiallyArmed?: boolean;
  /** Styling for the armed state. Defaults to the destructive palette. */
  tone?: 'destructive' | 'neutral';
  'aria-label'?: string;
};

/** Ask in place. Escape and blur cancel the confirmation. */
export default function ConfirmButton({
  children,
  confirmLabel,
  onConfirm,
  className,
  id,
  disabled,
  initiallyArmed = false,
  tone = 'destructive',
  'aria-label': ariaLabel,
}: Props) {
  const [armed, setArmed] = React.useState(initiallyArmed);
  const armedAt = React.useRef<number | null>(initiallyArmed ? performance.now() : null);

  const disarm = () => {
    armedAt.current = null;
    setArmed(false);
  };

  const handleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    if (armedAt.current === null) {
      armedAt.current = event.timeStamp;
      setArmed(true);
      return;
    }
    // Match Start here's double-tap window. Separate keyboard presses still work.
    if (event.detail > 0 && event.timeStamp - armedAt.current < 400) return;
    disarm();
    onConfirm();
  };

  return (
    <button
      type="button"
      id={id}
      disabled={disabled}
      onClick={handleClick}
      onBlur={disarm}
      onKeyDown={(event) => {
        if (event.repeat && (event.key === 'Enter' || event.key === ' ')) {
          event.preventDefault();
        }
        if (event.key === 'Escape' && armed) {
          event.preventDefault();
          disarm();
        }
      }}
      aria-label={armed && ariaLabel ? confirmLabel : ariaLabel}
      data-armed={armed || undefined}
      // The label changes, so announce it rather than leaving the old one read out.
      aria-live="polite"
      className={cn(
        'rounded-lg border px-3 py-2 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-offset-2',
        tone === 'destructive'
          ? armed
            ? 'border-destructive bg-destructive text-destructive-foreground focus-visible:ring-destructive'
            : 'border-destructive/30 bg-destructive/8 text-destructive hover:bg-destructive/15 focus-visible:ring-destructive'
          : armed
            ? 'border-gold bg-gold text-background focus-visible:ring-gold'
            : 'border-border/50 bg-overlay/30 text-foreground hover:bg-overlay/50 focus-visible:ring-foam',
        className
      )}
    >
      {armed ? confirmLabel : children}
    </button>
  );
}
