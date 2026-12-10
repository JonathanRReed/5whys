import type { NetworkingPracticeSession } from '../../utils/storage';
import { formatDuration, repDate } from './SessionHistory';

type Props = {
  /** Newest first, as saved. */
  sessions: NetworkingPracticeSession[];
  /** The rep that has just stopped and is not saved yet. */
  current: { seconds: number; title: string } | null;
};

/** The strip stays one glance wide. Every saved rep is still listed below. */
const SHOWN = 5;

function Slip({
  date,
  seconds,
  title,
  note,
  pending,
}: {
  date: string;
  seconds: number | undefined;
  title: string;
  note: string;
  pending?: boolean;
}) {
  return (
    <li
      data-guide={pending ? 'pending-slip' : 'rep-slip'}
      className={`relative flex min-w-0 flex-col rounded-md border bg-card px-3 pt-4 pb-3 ${
        pending ? 'animate-slide-up border-dashed border-iris/70' : 'border-border/60'
      }`}
    >
      <span
        aria-hidden="true"
        className="absolute -top-1.5 left-1/2 size-3 -translate-x-1/2 rounded-full bg-gold"
      />
      <span className="text-xs text-muted-foreground">{date}</span>
      <span className="tnum font-display text-2xl font-semibold text-foreground">
        {formatDuration(seconds)}
      </span>
      <span className="line-clamp-2 text-xs wrap-anywhere text-muted-foreground">{title}</span>
      <span className="mt-1 text-xs font-medium text-foreground">{note}</span>
    </li>
  );
}

/**
 * Reps side by side. A rep that has just stopped is pinned first, marked as not
 * saved; it is never written to storage until the visitor saves it.
 */
export default function RepSlips({ sessions, current }: Props) {
  if (!current && sessions.length === 0) return null;
  return (
    <section aria-labelledby="rep-strip-title" className="border-t border-border/40 pt-6">
      <h2 id="rep-strip-title" className="eyebrow">
        Your reps side by side
      </h2>
      <ol className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-3">
        {current && (
          <Slip
            pending
            date="Just now"
            seconds={current.seconds}
            title={current.title}
            note="Not saved yet"
          />
        )}
        {sessions.slice(0, SHOWN).map((session) => (
          <Slip
            key={session.id}
            date={repDate(session.createdAt)}
            seconds={session.attempts?.[0]?.durationSeconds}
            title={session.scenarioTitle}
            note="Saved"
          />
        ))}
      </ol>
    </section>
  );
}
