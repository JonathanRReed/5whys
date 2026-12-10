import * as React from 'react';
import { clearAllData, exportJSON, type GlowUpData } from '../../lib/glowup-store';
import { QUIET_DELETE } from '../../lib/quiet-delete';
import { cn } from '../../lib/utils';
import ConfirmButton from '../shared/ConfirmButton';
import { Button } from '../ui/button';

type Props = {
  onClearData: () => void;
  /** The workspace as it is on screen, which can be newer than storage. */
  data?: GlowUpData;
};

const EXPORT_FEEDBACK_MS = 2000;

export default function WorkspaceHeader({ onClearData, data }: Props) {
  const [exportCount, setExportCount] = React.useState(0);
  const [showExportFeedback, setShowExportFeedback] = React.useState(false);
  const timeoutRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => {
    return () => {
      if (timeoutRef.current !== null) clearTimeout(timeoutRef.current);
    };
  }, []);

  const handleExport = () => {
    exportJSON(data);
    setExportCount((count) => count + 1);
    setShowExportFeedback(true);
    if (timeoutRef.current !== null) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => {
      setShowExportFeedback(false);
      timeoutRef.current = null;
    }, EXPORT_FEEDBACK_MS);
  };

  // The button asks in place before this runs.
  const handleClear = () => {
    clearAllData();
    onClearData();
  };

  return (
    <div className="flex flex-wrap items-center gap-4">
      <div
        // Out of the row while empty, so the buttons line up with the text above.
        className="text-sm text-muted-foreground empty:absolute"
        role="status"
        aria-live="polite"
        aria-atomic="true"
      >
        {showExportFeedback && (
          <>
            <span className="sr-only">Export {exportCount}. </span>
            <span>Download started.</span>
          </>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" className="min-h-11" onClick={handleExport}>
          Download a backup file
        </Button>
        <ConfirmButton
          confirmLabel="Delete every role, story, and packet?"
          onConfirm={handleClear}
          className={cn('min-h-11', QUIET_DELETE)}
        >
          Clear data
        </ConfirmButton>
      </div>
    </div>
  );
}
