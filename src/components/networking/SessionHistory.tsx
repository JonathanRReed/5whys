import { completeRatings, computeNextStep } from '../../lib/networking-advice';
import type { NetworkingPracticeSession } from '../../utils/storage';
import ConfirmButton from '../shared/ConfirmButton';
import { Button } from '../ui/button';

type Props = {
  sessions: NetworkingPracticeSession[];
  onExport: () => void;
  onClearHistory: () => void;
  onRemoveSession: (id: string) => void;
  /** True for a written scenario, whose next step comes from the message. */
  isWrittenScenario?: (scenarioId: string) => boolean;
};

export function repDate(createdAt: string | number) {
  return new Date(createdAt).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatDuration(seconds: number | undefined) {
  if (!seconds || seconds <= 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60)
    .toString()
    .padStart(2, '0');
  return `${mins}:${secs}`;
}

function averageRating(session: NetworkingPracticeSession) {
  const { confidence, clarity, rapport, authenticity } = session.ratings;
  return ((confidence + clarity + rapport + authenticity) / 4).toFixed(1);
}

const REFLECTION_LABELS = [
  { key: 'wins' as const, label: 'Worked' },
  { key: 'nervesNote' as const, label: 'Nerves' },
  { key: 'nextFocus' as const, label: 'Next fix' },
  { key: 'humanNote' as const, label: 'Notes' },
];

export default function SessionHistory({
  sessions,
  onExport,
  onClearHistory,
  onRemoveSession,
  isWrittenScenario = () => false,
}: Props) {
  return (
    <section className="w-full space-y-4 border-t border-border/40 pt-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-2xl font-semibold text-foreground">Recent sessions</h2>
        <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
          <span>Stored locally in your browser</span>
          <Button
            type="button"
            variant="outline"
            className="min-h-11 border-border/60 text-foreground focus-visible:ring-2 focus-visible:ring-foam focus-visible:ring-offset-2 sm:min-h-9"
            onClick={onExport}
          >
            Export sessions JSON
          </Button>
          {sessions.length > 0 && (
            <ConfirmButton
              tone="destructive"
              confirmLabel={`Clear all ${sessions.length === 1 ? '1 session' : `${sessions.length} sessions`}?`}
              onConfirm={onClearHistory}
              className="border-transparent bg-transparent text-destructive hover:bg-destructive/10"
            >
              Clear history
            </ConfirmButton>
          )}
        </div>
      </div>

      {sessions.length === 0 ? (
        <p className="max-w-prose text-sm text-muted-foreground">
          No saved sessions yet. Draft your intro, run a rep, and press{' '}
          <strong className="font-semibold text-foreground">Save this rep</strong>. Each entry
          stores the exact words you practiced, so you can watch the intro evolve.
        </p>
      ) : (
        <ul className="divide-y divide-border/40 border-y border-border/40">
          {sessions.map((session) => {
            const draft = session.attempts?.[0]?.script ?? '';
            const reflectionEntries = REFLECTION_LABELS.map(({ key, label }) => ({
              key,
              label,
              value: session.reflection?.[key]?.trim() ?? '',
            })).filter((entry) => entry.value.length > 0);
            // The step the ratings panel showed when this rep was saved, worked
            // out again from what was saved, so it is not lost on save.
            const rated = completeRatings(session.ratings);
            const nextStep = rated
              ? computeNextStep(rated, {
                  written: isWrittenScenario(session.scenarioId),
                  draft,
                })
              : '';
            const date = repDate(session.createdAt);

            return (
              <li
                key={session.id}
                className="grid gap-x-8 gap-y-3 py-6 md:grid-cols-[11rem_minmax(0,1fr)]"
                data-guide="saved-rep"
              >
                <div className="min-w-0 text-sm">
                  <p className="text-muted-foreground">{date}</p>
                  <p className="font-semibold text-foreground">{session.scenarioTitle}</p>
                  <p className="tnum mt-2 text-muted-foreground">
                    {formatDuration(session.attempts?.[0]?.durationSeconds)} practiced
                    <br />
                    {averageRating(session)} average of 5
                  </p>
                </div>
                <div className="min-w-0 space-y-3">
                  {draft ? (
                    <p className="font-display text-lg leading-relaxed wrap-anywhere whitespace-pre-line text-foreground">
                      {draft}
                    </p>
                  ) : (
                    <p className="text-sm text-muted-foreground">No draft captured for this rep.</p>
                  )}
                  {reflectionEntries.length > 0 ? (
                    <dl className="grid gap-2 sm:grid-cols-2">
                      {reflectionEntries.map((entry) => (
                        <div key={entry.key} className="min-w-0">
                          <dt className="text-xs font-medium text-muted-foreground">
                            {entry.label}
                          </dt>
                          <dd className="text-sm wrap-anywhere text-foreground">{entry.value}</dd>
                        </div>
                      ))}
                    </dl>
                  ) : null}
                  {nextStep && (
                    <p className="text-sm text-muted-foreground">
                      <span className="font-medium text-foreground">Next step:</span> {nextStep}
                    </p>
                  )}
                  <ConfirmButton
                    tone="destructive"
                    aria-label={`Delete rep: ${session.scenarioTitle}, ${date}`}
                    confirmLabel="Delete rep?"
                    onConfirm={() => onRemoveSession(session.id)}
                    className="border-border text-foreground hover:border-destructive/40 hover:bg-destructive/10 hover:text-destructive"
                  >
                    Delete
                  </ConfirmButton>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
