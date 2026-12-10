import * as React from 'react';
import { GLOSSARY, type GlossaryKey } from '../../lib/glossary';
import { cn } from '../../lib/utils';

/**
 * The words a first-time visitor may not know, each underlined with dots and
 * showing one plain sentence when pressed. It sits where the words are used,
 * for the people who never open the guide.
 */
export default function WordHelp({
  words,
  className,
}: {
  words: readonly GlossaryKey[];
  className?: string;
}) {
  const [open, setOpen] = React.useState<GlossaryKey | null>(null);
  const id = React.useId();
  return (
    <div className={cn('space-y-2', className)} data-word-help>
      <p className="flex flex-wrap items-baseline gap-x-3 gap-y-3 text-sm text-muted-foreground">
        <span>{words.length === 1 ? 'What this means:' : 'What these words mean:'}</span>
        {words.map((word) => (
          <button
            key={word}
            type="button"
            aria-expanded={open === word}
            aria-controls={id}
            onClick={() => setOpen((current) => (current === word ? null : word))}
            onKeyDown={(event) => {
              if (event.key === 'Escape') setOpen(null);
            }}
            className={cn(
              // The padded pseudo-element makes a line of text tall enough to tap.
              'relative max-w-full rounded-sm text-left text-foreground underline decoration-dotted decoration-1 underline-offset-4 after:absolute after:-inset-x-1 after:-inset-y-2.5',
              'hover:decoration-solid focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring',
              open === word ? 'decoration-foam decoration-solid' : 'decoration-muted-foreground'
            )}
          >
            {GLOSSARY[word].term}
          </button>
        ))}
      </p>
      <div aria-live="polite">
        <p
          id={id}
          role="note"
          hidden={open === null}
          className="border-y border-border py-2 text-sm leading-relaxed text-foreground"
        >
          {open && (
            <>
              <span className="font-medium">{GLOSSARY[open].term}:</span> {GLOSSARY[open].means}
            </>
          )}
        </p>
      </div>
    </div>
  );
}
