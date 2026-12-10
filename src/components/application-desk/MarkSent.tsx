import { localDate } from '../../lib/applications';
import { cn } from '../../lib/utils';
import ConfirmButton from '../shared/ConfirmButton';
import SentControl, { SentButton } from './SentControl';

/**
 * "Mark as sent", which asks in place first when something is still open:
 * the first press names it ("The letter still has [your proof]"), the second
 * marks it. Once sent, or with nothing open, it is the plain control.
 */
export default function MarkSent({
  sentOn,
  title,
  blocker,
  onChange,
  className,
  showDate,
  pending = false,
}: {
  sentOn: string | null | undefined;
  title: string;
  blocker: string | null;
  onChange: (sentOn: string | null) => void;
  className?: string;
  /** False where the date is already shown beside it. */
  showDate?: boolean;
  /** The checks are still loading, so a press cannot yet be answered honestly. */
  pending?: boolean;
}) {
  if (!sentOn && pending) {
    return (
      <div className={cn('flex flex-wrap items-center gap-2', className)}>
        <SentButton disabled aria-busy="true">
          Mark as sent<span className="sr-only">: {title}</span>
        </SentButton>
      </div>
    );
  }
  if (sentOn || !blocker) {
    return (
      <SentControl
        className={className}
        sentOn={sentOn}
        title={title}
        onChange={onChange}
        showDate={showDate}
      />
    );
  }
  return (
    <div className={cn('flex flex-wrap items-center gap-2', className)}>
      <ConfirmButton
        tone="neutral"
        confirmLabel={`${blocker} Mark as sent anyway`}
        onConfirm={() => onChange(localDate())}
        // Looks like the plain control until the first press arms it.
        className="min-h-10 not-data-armed:border-border not-data-armed:bg-transparent not-data-armed:hover:bg-overlay/40"
      >
        Mark as sent<span className="sr-only">: {title}</span>
      </ConfirmButton>
    </div>
  );
}
