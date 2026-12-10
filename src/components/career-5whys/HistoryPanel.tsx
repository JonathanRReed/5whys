import * as React from 'react';
import ConfirmButton from '../shared/ConfirmButton';
import { Button } from '../ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { HISTORY_LIMIT_OPTIONS, lensConfig, lensOf, type WhySnapshot } from './shared';

function formatSnapshotTime(value: string) {
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(value));
  } catch {
    return value;
  }
}

type HistoryPanelProps = {
  history: WhySnapshot[];
  historyLimit: number;
  historyIsFull: boolean;
  historyError: string | null;
  hasWork: boolean;
  pendingLimit: { limit: number; trim: number } | null;
  onLimitChange: (limit: number, approvedTrim?: number) => void;
  onCancelLimit: () => void;
  onExportOpen: () => void;
  onExportHistory: () => void;
  onClearHistory: () => void;
  onRestoreSnapshot: (snapshot: WhySnapshot) => void;
  onExportSnapshot: (snapshot: WhySnapshot) => void;
  onDeleteSnapshot: (snapshot: WhySnapshot) => void;
};

export default function HistoryPanel({
  history,
  historyLimit,
  historyIsFull,
  historyError,
  hasWork,
  pendingLimit,
  onLimitChange,
  onCancelLimit,
  onExportOpen,
  onExportHistory,
  onClearHistory,
  onRestoreSnapshot,
  onExportSnapshot,
  onDeleteSnapshot,
}: HistoryPanelProps) {
  const [open, setOpen] = React.useState(false);
  // A question or a failure is never left behind a closed heading.
  const needsAttention = Boolean(historyError) || Boolean(pendingLimit);
  React.useEffect(() => {
    if (needsAttention) setOpen(true);
  }, [needsAttention]);

  return (
    <details
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
      className="group border-y border-border/60 text-foreground"
    >
      <summary className="flex min-h-12 cursor-pointer list-none flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-md py-3 focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <span
            aria-hidden="true"
            className="inline-block w-3 text-muted-foreground transition-transform duration-150 group-open:rotate-90 motion-reduce:transition-none"
          >
            ›
          </span>
          Saved snapshots
        </h2>
        <span className="num-index text-xs text-muted-foreground">
          {history.length} of {historyLimit} kept
        </span>
      </summary>
      <div className="space-y-4 pb-5">
        <p className="max-w-[68ch] text-sm text-muted-foreground">
          Stored locally on this device. Up to {historyLimit} entries are kept. New saves will
          replace the oldest entries automatically.
        </p>
        {historyIsFull ? (
          <p className="text-sm text-gold">
            History is at capacity. Export or clear older snapshots to keep space free.
          </p>
        ) : null}
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <label htmlFor="history-limit" className="eyebrow text-muted-foreground">
              History limit
            </label>
            <Select
              value={String(historyLimit)}
              onValueChange={(value) => onLimitChange(Number(value))}
            >
              <SelectTrigger id="history-limit" className="h-10 w-24 border-border bg-transparent">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="border border-border/60 bg-popover">
                {HISTORY_LIMIT_OPTIONS.map((option) => (
                  <SelectItem key={option} value={String(option)}>
                    {option}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={onExportHistory}
              disabled={history.length === 0}
              className="h-10"
            >
              Export all snapshots
            </Button>
            {hasWork && history.length > 0 && (
              <Button type="button" variant="outline" onClick={onExportOpen} className="h-10">
                Export open reflection
              </Button>
            )}
            {history.length > 0 && (
              // On its own line: arming makes the label longer, and a button that
              // wraps away from the pointer loses the second press.
              <div className="basis-full">
                <ConfirmButton
                  key={history.length}
                  confirmLabel={`Delete ${history.length === 1 ? 'the snapshot' : `all ${history.length} snapshots`}?`}
                  onConfirm={onClearHistory}
                  className="h-10"
                >
                  Clear history
                </ConfirmButton>
              </div>
            )}
          </div>
        </div>
        {pendingLimit && (
          <div className="flex flex-wrap items-center gap-2">
            <ConfirmButton
              key={`${pendingLimit.limit}-${pendingLimit.trim}`}
              initiallyArmed
              confirmLabel={
                pendingLimit.trim === 0
                  ? `Use limit of ${pendingLimit.limit}`
                  : `Delete the oldest ${pendingLimit.trim === 1 ? 'snapshot' : `${pendingLimit.trim} snapshots`}?`
              }
              onConfirm={() => onLimitChange(pendingLimit.limit, pendingLimit.trim)}
            >
              Use limit of {pendingLimit.limit}
            </ConfirmButton>
            <Button type="button" variant="ghost" onClick={onCancelLimit}>
              Cancel
            </Button>
          </div>
        )}
        {historyError && (
          <p role="alert" className="text-sm text-destructive">
            {historyError}
          </p>
        )}
        {history.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Save a completed reflection to populate your personal archive. Snapshots stay on this
            browser only.
          </p>
        ) : (
          <ul className="m-0 list-none border-t border-border/40 p-0">
            {history.map((entry, index) => {
              const position = `snapshot ${index + 1} of ${history.length}`;
              const entryTitle = `${entry.topic || 'Untitled session'} (${formatSnapshotTime(entry.timestamp)}, ${position})`;
              return (
                <li
                  key={`${entry.id}-${entry.timestamp}`}
                  className="flex flex-col gap-3 border-b border-border/40 py-4 md:flex-row md:items-start md:justify-between"
                >
                  <div className="min-w-0">
                    <p className="text-xs text-muted-foreground">
                      Snapshot {index + 1} of {history.length} ·{' '}
                      {formatSnapshotTime(entry.timestamp)} · {lensConfig(lensOf(entry)).label}
                    </p>
                    <p className="mt-1 break-words font-display text-lg text-foreground">
                      {entry.topic || 'Untitled session'}
                    </p>
                    <p className="mt-1 max-w-[68ch] text-sm text-muted-foreground">
                      {entry.whyStatement || 'Snapshot saved without a summary.'}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2 md:justify-end">
                    {hasWork ? (
                      <ConfirmButton
                        id={`why-load-${entry.id}-${entry.timestamp}`}
                        tone="neutral"
                        confirmLabel="Load and replace the open reflection?"
                        onConfirm={() => onRestoreSnapshot(entry)}
                        aria-label={`Load snapshot: ${entryTitle}`}
                      >
                        Load snapshot
                      </ConfirmButton>
                    ) : (
                      <Button
                        id={`why-load-${entry.id}-${entry.timestamp}`}
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => onRestoreSnapshot(entry)}
                        aria-label={`Load snapshot: ${entryTitle}`}
                      >
                        Load snapshot
                      </Button>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => onExportSnapshot(entry)}
                      aria-label={`Export snapshot: ${entryTitle}`}
                    >
                      Export
                    </Button>
                    <ConfirmButton
                      tone="destructive"
                      confirmLabel={`Delete snapshot: ${entryTitle}?`}
                      onConfirm={() => onDeleteSnapshot(entry)}
                      aria-label={`Delete snapshot: ${entryTitle}`}
                      className="min-h-9 max-w-full break-words px-3 text-left text-xs"
                    >
                      Delete
                    </ConfirmButton>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </details>
  );
}
