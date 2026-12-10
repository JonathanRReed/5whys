import { cn } from '../../lib/utils';
import ConfirmButton from '../shared/ConfirmButton';
import { Button } from '../ui/button';

type ExportActionsProps = {
  onSaveSnapshot: () => void;
  onExport: () => void;
  onReset: () => void;
  /** True when the session holds answers a reset would discard. */
  hasWork: boolean;
  canExport: boolean;
  status: string | null;
  storageNotice: string | null;
  snapshotError: string | null;
};

/**
 * Nothing here until there is something to act on. Saving appears once enough
 * is answered to be worth keeping, and it is the one filled button.
 */
export default function ExportActions({
  onSaveSnapshot,
  onExport,
  onReset,
  hasWork,
  canExport,
  status,
  storageNotice,
  snapshotError,
}: ExportActionsProps) {
  return (
    <div className={cn('space-y-3', canExport && 'border-t border-border pt-5')}>
      {!canExport && (
        <p className="text-sm text-muted-foreground">
          Answer the first four questions to save a snapshot.
        </p>
      )}
      {hasWork && (
        <div className="flex flex-wrap items-center gap-2">
          {canExport && (
            <Button type="button" size="lg" onClick={onSaveSnapshot} data-guide="why-save">
              Save snapshot
            </Button>
          )}
          <Button type="button" size="lg" variant="outline" onClick={onExport}>
            Export JSON
          </Button>
          <ConfirmButton
            tone="neutral"
            confirmLabel="Clear all five answers?"
            onConfirm={onReset}
            className="min-h-10 border-transparent bg-transparent text-muted-foreground hover:text-foreground"
          >
            Reset session
          </ConfirmButton>
        </div>
      )}
      {storageNotice && (
        <p role="alert" className="text-sm text-destructive">
          {storageNotice}
        </p>
      )}
      {snapshotError && (
        <p role="alert" className="text-sm text-destructive">
          {snapshotError}
        </p>
      )}
      {/* Always in the page, so each new message is read when it arrives. */}
      <p className={status ? 'text-sm text-primary' : 'sr-only'} role="status">
        {status}
      </p>
    </div>
  );
}
