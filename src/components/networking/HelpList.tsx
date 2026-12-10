import type * as React from 'react';
import { Button } from '../ui/button';

/** One part of the help: a small heading, then rows divided by hairlines. */
export function HelpSection({
  title,
  intro,
  children,
}: {
  title: string;
  intro: string;
  children: React.ReactNode;
}) {
  return (
    <section className="min-w-0 space-y-3">
      <div>
        <h3 className="font-display text-xl font-semibold text-foreground">{title}</h3>
        <p className="mt-1 max-w-prose text-sm text-muted-foreground">{intro}</p>
      </div>
      {children}
    </section>
  );
}

export const HELP_ROWS = 'divide-y divide-border/40 border-y border-border/40';

/** A line the visitor can copy. `name` finishes the button's "Copy ..." name. */
export function CopyRow({
  label,
  line,
  name,
  copied,
  onCopy,
}: {
  label?: string;
  line: string;
  name: string;
  copied: boolean;
  onCopy: () => void;
}) {
  return (
    <li className="flex items-start justify-between gap-3 py-3">
      <div className="min-w-0 flex-1 wrap-anywhere">
        {label && <p className="text-xs font-medium text-muted-foreground">{label}</p>}
        <p className="font-display text-base leading-snug text-foreground">{line}</p>
      </div>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        aria-label={copied ? `Copied ${name}` : `Copy ${name}`}
        className="min-h-11 text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-foam sm:min-h-9"
        onClick={onCopy}
      >
        {copied ? 'Copied' : 'Copy'}
      </Button>
    </li>
  );
}
