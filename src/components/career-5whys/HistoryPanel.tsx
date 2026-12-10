import ConfirmButton from '../shared/ConfirmButton';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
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
  return (
    <Card className="border-border/50 bg-card/86 text-foreground">
      <CardHeader className="space-y-4">
        <div className="space-y-2">
          <p className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Snapshots</p>
          <CardTitle className="text-xl">History dashboard</CardTitle>
          <p className="text-sm text-muted-foreground">
            Stored locally on this device. Up to {historyLimit} entries are kept. New saves will
            replace the oldest entries automatically.
          </p>
          {historyIsFull ? (
            <p className="text-xs text-gold">
              History is at capacity. Export or clear older snapshots to keep space free.
            </p>
          ) : null}
        </div>
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <label
              htmlFor="history-limit"
              className="text-xs uppercase tracking-[0.3em] text-muted-foreground"
            >
              History limit
            </label>
            <Select
              value={String(historyLimit)}
              onValueChange={(value) => onLimitChange(Number(value))}
            >
              <SelectTrigger
                id="history-limit"
                className="h-10 w-24 border-border/60 bg-overlay/30"
              >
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
              className="h-10 rounded-lg border border-border/50 bg-overlay/30 px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-overlay/50 focus-visible:ring-2 focus-visible:ring-foam focus-visible:ring-offset-2"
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
      </CardHeader>
      <CardContent className="space-y-3">
        {history.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border/50 bg-overlay/10 p-5 text-sm text-muted-foreground">
            Save a completed reflection to populate your personal archive. Snapshots stay on this
            browser only.
          </div>
        ) : (
          history.map((entry, index) => {
            const position = `snapshot ${index + 1} of ${history.length}`;
            const entryTitle = `${entry.topic || 'Untitled session'} (${formatSnapshotTime(entry.timestamp)}, ${position})`;
            return (
              <div
                key={`${entry.id}-${entry.timestamp}`}
                className="rounded-2xl border border-border/50 bg-overlay/20 p-5"
              >
                <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                  <div>
                    <p className="text-xs uppercase tracking-[0.3em] text-muted-foreground">
                      Snapshot {index + 1} of {history.length} ·{' '}
                      {formatSnapshotTime(entry.timestamp)} · {lensConfig(lensOf(entry)).label}
                    </p>
                    <p className="mt-1 text-sm font-semibold text-foreground">
                      {entry.topic || 'Untitled session'}
                    </p>
                    <p className="mt-2 text-sm text-muted-foreground">
                      {entry.whyStatement || 'Snapshot saved without a summary.'}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2 md:justify-end">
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
                        onClick={() => onRestoreSnapshot(entry)}
                        aria-label={`Load snapshot: ${entryTitle}`}
                        className="rounded-lg border border-border/50 bg-overlay/30 px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-overlay/50 focus-visible:ring-2 focus-visible:ring-foam focus-visible:ring-offset-2"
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
                      className="rounded-lg border border-border/50 bg-overlay/30 px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-overlay/50 focus-visible:ring-2 focus-visible:ring-foam focus-visible:ring-offset-2"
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
                </div>
              </div>
            );
          })
        )}
      </CardContent>
    </Card>
  );
}
