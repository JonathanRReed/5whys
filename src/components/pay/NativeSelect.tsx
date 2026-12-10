import { ChevronDownIcon } from 'lucide-react';
import type * as React from 'react';
import { cn } from '../../lib/utils';

/**
 * The browser's own select, so a phone gets its native picker, drawn to match
 * the Radix select used elsewhere: the same height, edge, and chevron.
 */
export default function NativeSelect({
  className,
  wrapperClassName,
  children,
  ...props
}: React.ComponentProps<'select'> & { wrapperClassName?: string }) {
  return (
    <span className={cn('relative block min-w-0 max-w-full', wrapperClassName)}>
      <select
        {...props}
        className={cn(
          'min-h-9 w-full min-w-0 max-w-full appearance-none truncate rounded-lg border border-input bg-transparent py-1 pr-9 pl-3 text-sm text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring max-sm:min-h-11 dark:bg-input/30',
          className
        )}
      >
        {children}
      </select>
      <ChevronDownIcon
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground opacity-50"
      />
    </span>
  );
}
