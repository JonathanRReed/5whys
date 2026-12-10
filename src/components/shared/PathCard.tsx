import * as React from 'react';
import {
  type CareerPath,
  endPath,
  loadPath,
  PATH_STORAGE_KEY,
  PATHS,
  type PathId,
  type PathProgress,
  pathProgress,
  startPath,
} from '../../lib/path';
import { cn } from '../../lib/utils';
import { Button } from '../ui/button';

/**
 * The guided path: the tools for one situation, in order, each opened with
 * its guide on. With `offer` it proposes that path (the career review);
 * without it, it shows the path the visitor is on, or nothing.
 */
export default function PathCard({
  offer,
  ruled = true,
}: {
  offer?: PathId;
  /** False when the block above has already drawn the rule. */
  ruled?: boolean;
}) {
  // Hydrate from empty state: the saved path is read after mount.
  const [active, setActive] = React.useState<CareerPath | null>(null);
  const [progress, setProgress] = React.useState<PathProgress | null>(null);
  React.useEffect(() => {
    const read = () => {
      const saved = loadPath();
      setActive(saved);
      const shown = offer ? PATHS[offer] : saved;
      setProgress(shown ? pathProgress(shown) : null);
    };
    read();
    // Another tab, or a guide finished there, changes what is done.
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === PATH_STORAGE_KEY || event.key.includes('guide')) {
        read();
      }
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', read);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', read);
    };
  }, [offer]);

  const path = offer ? PATHS[offer] : active;
  if (!path) return null;
  const done = progress?.done ?? path.stops.map(() => false);
  const next = progress ? progress.next : path.stops[0];
  const onThisPath = active?.id === path.id;
  const finished = next === null;
  const doneCount = done.filter(Boolean).length;

  return (
    // Paper, not a box: a brass rule, the path named in the left column on wide
    // spreads, and its stops as ruled lines. The action stays outlined, since
    // every screen that shows this already has its one filled button.
    <section aria-labelledby="path-title" data-testid="path-card" className="@container">
      {ruled && <div className="rule-brass mb-5" aria-hidden="true" />}
      <div className="grid gap-x-14 gap-y-4 @3xl:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
        <div className="min-w-0 space-y-2">
          <p className="eyebrow">{onThisPath ? 'Your guided path' : 'Guided path'}</p>
          <h2 id="path-title" className="text-2xl font-semibold text-foreground">
            {path.title}
          </h2>
          <p className="max-w-[60ch] text-sm leading-relaxed text-muted-foreground">
            {finished
              ? 'You have been through every stop. Your work is on the dashboard.'
              : onThisPath
                ? `${doneCount} of ${path.stops.length} stops done. Each one opens with a guide that shows you where to press.`
                : `${path.stops.length} stops, one tool each. A guide walks you through every stop and then takes you to the next one.`}
          </p>
        </div>
        <div className="min-w-0 space-y-3">
          <ol className="border-t border-border">
            {path.stops.map((item, index) => {
              const current = onThisPath && item.tool === next?.tool;
              return (
                <li
                  key={item.tool}
                  aria-current={current ? 'step' : undefined}
                  className="flex items-baseline gap-3 border-b border-border py-2.5 text-sm"
                >
                  <span
                    className={cn(
                      'num-index w-4 shrink-0',
                      done[index] || current ? 'text-foam' : 'text-muted-foreground'
                    )}
                    aria-hidden="true"
                  >
                    {done[index] ? '✓' : index + 1}
                  </span>
                  <span className="min-w-0">
                    <span className="block font-medium text-foreground">
                      {item.label}
                      <span className="sr-only">{done[index] ? ', done' : ''}</span>
                    </span>
                    <span className="block leading-relaxed text-muted-foreground">{item.gain}</span>
                  </span>
                </li>
              );
            })}
          </ol>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            {finished ? (
              <Button asChild variant="outline" className="min-h-11 px-5">
                <a href="/dashboard/">Open the dashboard</a>
              </Button>
            ) : offer && !(onThisPath && doneCount > 0) ? (
              <p className="text-sm text-muted-foreground">
                “Start now” above opens the first stop with its guide on.
              </p>
            ) : (
              <Button asChild variant="outline" className="min-h-11 px-5">
                <a href={next?.href} onClick={() => startPath(path.id)}>
                  Continue the path
                </a>
              </Button>
            )}
            {onThisPath && (
              <button
                type="button"
                onClick={() => {
                  endPath();
                  setActive(null);
                  if (!offer) setProgress(null);
                }}
                className="-ml-3 inline-flex min-h-11 items-center rounded-lg px-3 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
              >
                Leave the path
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
