import * as React from 'react';
import { GLOSSARY, type GlossaryKey } from '../../lib/glossary';
import { cn } from '../../lib/utils';

/**
 * The words a first-time visitor may not know, each underlined with dots and
 * showing one plain sentence when pressed. It sits where the words are used,
 * for the people who never open the guide. The words run on inside one
 * sentence, so a narrow screen breaks it like any other line of text.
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
  const closeOnEscape = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape') setOpen(null);
  };
  return (
    <div className={cn('space-y-2', className)} data-word-help>
      {/* The tall line leaves each word room to be tapped. */}
      <p className="text-sm leading-8 text-muted-foreground">
        {words.length === 1 ? 'What this means: ' : 'What these words mean: '}
        {words.map((word, index) => (
          <React.Fragment key={word}>
            {index > 0 && (index === words.length - 1 ? ' and ' : ', ')}
            <button
              type="button"
              aria-expanded={open === word}
              aria-controls={id}
              onClick={() => setOpen((current) => (current === word ? null : word))}
              onKeyDown={closeOnEscape}
              className={cn(
                // The padded pseudo-element makes a line of text tall enough to tap.
                'relative max-w-full rounded-sm text-left text-foreground underline decoration-dotted decoration-1 underline-offset-4 after:absolute after:-inset-x-1 after:-inset-y-3',
                'hover:decoration-solid focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring active:bg-overlay',
                open === word ? 'decoration-foam decoration-solid' : 'decoration-muted-foreground'
              )}
              data-press="off"
            >
              {GLOSSARY[word].term}
            </button>
          </React.Fragment>
        ))}
      </p>
      <div aria-live="polite">
        <p
          id={id}
          role="note"
          hidden={open === null}
          className="max-w-[65ch] border-y border-border py-2 text-left text-sm leading-relaxed text-foreground"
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
