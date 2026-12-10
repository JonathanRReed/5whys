import type * as React from 'react';
import { localDate, shortDate } from '../../lib/applications';
import { cn } from '../../lib/utils';

/** The outline button the sent controls share. */
export function SentButton(props: Omit<React.ComponentProps<'button'>, 'type' | 'className'>) {
  return (
    <button
      {...props}
      type="button"
      className="inline-flex min-h-10 items-center rounded-lg border border-border px-3 text-sm font-medium text-foreground transition-colors hover:bg-overlay/40 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-foam disabled:opacity-50"
    />
  );
}

/**
 * Whether an application has gone out, as the visitor says. "Mark as sent"
 * records today; the date can be changed, and "Not sent yet" undoes it. A
 * sent application is never called late anywhere.
 */
export default function SentControl({
  sentOn,
  title,
  onChange,
  className,
  showDate = true,
}: {
  sentOn: string | null | undefined;
  /** The role, for the controls' accessible names. */
  title: string;
  onChange: (sentOn: string | null) => void;
  className?: string;
  /** False where the date is already shown beside it. */
  showDate?: boolean;
}) {
  if (!sentOn) {
    return (
      <div className={cn('flex flex-wrap items-center gap-2', className)}>
        <SentButton onClick={() => onChange(localDate())}>
          Mark as sent<span className="sr-only">: {title}</span>
        </SentButton>
      </div>
    );
  }
  return (
    <div className={cn('flex flex-wrap items-center gap-2 text-sm', className)}>
      {showDate && (
        <span className="text-foreground" data-testid="sent-on">
          Sent {shortDate(sentOn)}
        </span>
      )}
      <label className="flex items-center gap-2 text-xs text-muted-foreground">
        <span className="sr-only">Date {title} was sent</span>
        <input
          type="date"
          value={sentOn}
          max={localDate()}
          onChange={(event) => event.target.value && onChange(event.target.value)}
          className="h-10 rounded-lg border border-border bg-transparent px-2 text-sm text-foreground focus:outline-hidden focus-visible:ring-2 focus-visible:ring-foam"
        />
      </label>
      <SentButton onClick={() => onChange(null)}>
        Not sent yet<span className="sr-only">: {title}</span>
      </SentButton>
    </div>
  );
}
