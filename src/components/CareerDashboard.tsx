import * as React from 'react';
import { shortDate } from '../lib/applications';
import { type CareerDashboardData, readCareerDashboard } from '../lib/career-bridge';
import { replayEarlyInput } from '../lib/early-input';
import { openRole } from '../lib/glowup-store';
import { calendarDaysAgo } from '../lib/local-date';
import { FOCUS_LABELS, STAGE_LABELS, stageAnswer } from '../lib/profile';
import { cn } from '../lib/utils';
import ApplicationsPanel, { NewApplicationForm } from './ApplicationsPanel';
import BackupControls from './BackupControls';
import PlateIndex from './dashboard/PlateIndex';
import StoragePanel from './StoragePanel';
import ErrorBoundary from './shared/ErrorBoundary';
import PathCard from './shared/PathCard';

function formatDate(iso: string | null): string {
  if (!iso) return 'Not started';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Not started';
  // Calendar days on the visitor's own clock: 23:55 read at 00:05 is yesterday.
  const diffDays = calendarDaysAgo(d);
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  if (diffDays > 1 && diffDays < 7) return `${diffDays} days ago`;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/** "today", "3 days ago", or "on Nov 12": a date that reads inside a sentence. */
function scoredWhen(iso: string): string {
  const when = formatDate(iso);
  return /^[A-Z][a-z]{2} \d/.test(when) ? `on ${when}` : when.toLowerCase();
}

/** The dashboard's data, or null when even the summary could not be read. */
function readSafely(): CareerDashboardData | null {
  try {
    return readCareerDashboard();
  } catch (error) {
    console.error('[dashboard] The summary could not be read:', error);
    return null;
  }
}

/** Shown in place of the summary when it cannot be drawn. The controls below it still work. */
function SummaryUnavailable() {
  return (
    <div role="alert" className="rounded-xl border border-gold/40 bg-gold/8 p-5 text-sm">
      <p className="font-medium text-foreground">This summary could not be read.</p>
      <p className="mt-1 text-muted-foreground">
        Something saved on this device is not in the shape the dashboard expects. Your saved work
        has not been changed. You can still export it, import a backup, or clear this device below.
      </p>
    </div>
  );
}

export default function CareerDashboard() {
  // undefined while loading; null when the summary could not be read.
  const [data, setData] = React.useState<CareerDashboardData | null | undefined>(undefined);
  // Counts every re-read, so the storage panel measures again.
  const [revision, setRevision] = React.useState(0);
  const refresh = React.useCallback(() => {
    setData(readSafely());
    setRevision((n) => n + 1);
  }, []);
  // An import replaces saved work, so a summary that failed to draw gets
  // another try with the new data. Other changes keep it mounted, with its
  // forms and focus.
  const [imports, setImports] = React.useState(0);
  const restored = React.useCallback(() => {
    refresh();
    setImports((n) => n + 1);
  }, [refresh]);

  React.useEffect(() => replayEarlyInput(), []);

  React.useEffect(() => {
    setData(readSafely());
    // Work is often done in another tab while this one stays open: read
    // again when storage changes and when the visitor comes back to it.
    const reread = () => setData(readSafely());
    const onVisible = () => {
      if (document.visibilityState === 'visible') reread();
    };
    window.addEventListener('storage', reread);
    window.addEventListener('focus', reread);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('storage', reread);
      window.removeEventListener('focus', reread);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  // Before storage is read, this is also what the server sends: the first
  // visit's page, ready to read at first paint. A returning visitor sees the
  // outline of their dashboard in its place (chosen before paint, in CSS).
  const loading = data === undefined;
  if (loading || (data && !data.hasData)) {
    return (
      <>
        {loading && <Placeholder />}
        <EmptyState
          className={loading ? 'dash-first' : undefined}
          onRestored={restored}
          revision={revision}
        />
      </>
    );
  }

  // Export, import and clear sit outside the summary's error boundary: if a
  // saved store cannot be summarized, they are how the visitor recovers.
  return (
    <div className="mx-auto w-full max-w-6xl space-y-10">
      <ErrorBoundary key={imports} fallback={<SummaryUnavailable />}>
        {data ? <Summary data={data} onChanged={refresh} /> : <SummaryUnavailable />}
      </ErrorBoundary>

      <Housekeeping onRestored={restored} revision={revision} />
    </div>
  );
}

/** Copies and storage, kept quietly at the foot of the page. */
function Housekeeping({ onRestored, revision }: { onRestored: () => void; revision: number }) {
  return (
    <div className="space-y-8 border-t border-border pt-8">
      <BackupControls onRestored={onRestored} />
      {/* Recordings and models can exist with no written work; they must
          always be measurable and deletable from here. */}
      <StoragePanel revision={revision} />
    </div>
  );
}

const heading = 'text-lg font-semibold';

/**
 * The top of the summary in outline, while saved work is read. It stops at
 * what fits a screen: everything below depends on how much is saved, and a
 * block drawn there would only have to move.
 */
function Placeholder() {
  const bar = 'block rounded-md bg-border/45';
  return (
    <div className="dash-returning mx-auto min-h-[100svh] w-full max-w-6xl space-y-8">
      <p className="sr-only" role="status">
        Reading your saved work.
      </p>
      {/* As tall as the heading beside the profile link, from a small screen up. */}
      <p className="font-display text-2xl font-semibold tracking-tight sm:flex sm:min-h-11 sm:items-end">
        Where things stand
      </p>
      <div className="animate-pulse space-y-8" aria-hidden="true">
        <div className="space-y-3 rounded-xl border border-border p-5">
          <span className={cn(bar, 'h-3 w-40')} />
          <span className={cn(bar, 'h-5 w-3/4 max-w-sm')} />
          <span className={cn(bar, 'h-10 w-24 rounded-lg max-sm:h-11')} />
        </div>
        <div className="space-y-4">
          <div className="space-y-2">
            <span className={cn(bar, 'h-3 w-24')} />
            <span className={cn(bar, 'h-6 w-56')} />
          </div>
          <div className="divide-y divide-border border-y border-border">
            {[1, 2, 3].map((row) => (
              <div key={row} className="space-y-3 py-4">
                <span className={cn(bar, 'h-5 w-4/5 max-w-md')} />
                <span className={cn(bar, 'h-4 w-1/2 max-w-xs')} />
                <span className={cn(bar, 'h-10 w-3/4 max-w-sm')} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/** A row of a hairline-divided list that is one link. */
const row =
  'flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3 text-sm transition-colors hover:bg-overlay/30 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-foam';

/** A stacked entry that is one link: the same hover and focus as `row`. */
const entry =
  'block space-y-1 py-3 transition-colors hover:bg-overlay/30 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-foam';

/** Everything the dashboard summarizes from saved work. */
function Summary({ data, onChanged }: { data: CareerDashboardData; onChanged: () => void }) {
  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <h2 className="text-2xl font-semibold tracking-tight">Where things stand</h2>
        </div>
        {data.profile && (
          <a
            href="/start/"
            className="flex min-h-11 max-w-full flex-wrap items-center gap-x-2 gap-y-1 self-start text-xs text-muted-foreground transition-colors wrap-anywhere hover:text-foreground"
          >
            <span className="font-medium text-foreground">
              {STAGE_LABELS[stageAnswer(data.profile)]}
            </span>
            <span aria-hidden="true">·</span>
            <span>{FOCUS_LABELS[data.profile.focus]}</span>
            <span className="text-foam underline underline-offset-4">Change</span>
          </a>
        )}
      </div>

      {/* The guided path, when the career review started one. */}
      <PathCard />

      {/* Coming back another day: the last thing saved, and the way back in. */}
      {data.leftOff && (
        <section
          aria-labelledby="left-off-title"
          className="border-t border-border pt-5"
          data-testid="left-off"
        >
          <h2 id="left-off-title" className="eyebrow text-foam">
            Where you left off
          </h2>
          <p className="mt-2 text-base leading-relaxed text-foreground wrap-anywhere">
            {data.leftOff.what}
            <span className="text-muted-foreground">
              {' '}
              · {data.leftOff.tool}, {scoredWhen(data.leftOff.date)}
            </span>
          </p>
          {data.leftOff.next && (
            <p className="mt-1 text-sm text-muted-foreground">Next: {data.leftOff.next}</p>
          )}
          <a
            href={data.leftOff.href}
            onClick={() => openRole(data.leftOff?.roleId)}
            data-press
            className="mt-3 inline-flex min-h-11 items-center rounded-lg border border-foam/50 px-5 text-sm font-semibold text-foreground transition-colors hover:bg-foam/10 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-foam focus-visible:ring-offset-2"
          >
            Pick it up
          </a>
        </section>
      )}

      {/* One quiet line when the whole loop is actually closed. */}
      {data.arcLine && <p className="text-sm text-foam">{data.arcLine}</p>}

      {/* Applications first: they are the deadlines the other work serves. */}
      <ApplicationsPanel
        applications={data.applications}
        readiness={{
          resumeScored: (data.resume?.bulletCount ?? 0) > 0,
          practiceRounds: data.networking?.sessionCount ?? 0,
          storyCount: data.glowup?.storyCount ?? 0,
        }}
        onChanged={onChanged}
      />

      <section aria-labelledby="saved-title" className="space-y-3">
        <h2 id="saved-title" className={heading}>
          What you have saved
        </h2>
        <PlateIndex data={data} />
      </section>

      {(data.nextActions.length > 0 || data.recommendations.length > 0) && (
        <div className="grid gap-x-12 gap-y-8 lg:grid-cols-2">
          {data.nextActions.length > 0 && (
            <section aria-labelledby="next-actions-title" className="space-y-3">
              <h2 id="next-actions-title" className={heading}>
                What the tools told you to do next
              </h2>
              <ul className="divide-y divide-border border-y border-border">
                {data.nextActions.map((action) => (
                  <li key={`${action.tool}-${action.text}`}>
                    <a href={action.href} className={entry}>
                      <span className="block text-xs text-muted-foreground">{action.tool}</span>
                      <span className="block text-sm leading-relaxed text-foreground">
                        {action.text}
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {data.recommendations.length > 0 && (
            <section aria-labelledby="suggested-title" className="space-y-3">
              <h2 id="suggested-title" className={heading}>
                Worth doing
              </h2>
              <ul className="divide-y divide-border border-y border-border">
                {data.recommendations.map((rec) => (
                  <li key={`${rec.tool}-${rec.href}-${rec.text}`}>
                    <a
                      href={rec.href}
                      // The interview tools open on the current role: make the one
                      // this row names current first.
                      onClick={() => openRole(rec.roleId)}
                      className={entry}
                    >
                      <span className="block text-xs text-muted-foreground">{rec.tool}</span>
                      <span className="block text-sm leading-relaxed text-foreground wrap-anywhere">
                        {rec.text}
                      </span>
                      <span className="block text-sm font-medium text-foam">{rec.cta}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

      {/* Dated steps from each application's action plan, soonest first. */}
      {data.actionSteps.length > 0 && (
        <section aria-labelledby="dated-steps-title" className="space-y-3">
          <h2 id="dated-steps-title" className={heading}>
            Steps you gave a date
          </h2>
          <ul className="divide-y divide-border border-y border-border">
            {data.actionSteps.slice(0, 6).map((step) => (
              <li key={`${step.applicationId}-${step.stepId}`}>
                <a
                  href={`/application/?id=${encodeURIComponent(step.applicationId)}&station=qualifications`}
                  className={row}
                >
                  <span className="min-w-0 text-foreground wrap-anywhere">
                    {step.text}
                    <span className="ml-2 text-muted-foreground">
                      for {step.applicationTitle}
                      {step.company ? ` at ${step.company}` : ''}
                    </span>
                  </span>
                  <span className="text-xs tabular-nums text-muted-foreground">
                    {shortDate(step.due)},{' '}
                    {step.daysUntil < 0
                      ? `${-step.daysUntil} ${step.daysUntil === -1 ? 'day' : 'days'} overdue`
                      : step.daysUntil === 0
                        ? 'today'
                        : step.daysUntil === 1
                          ? 'tomorrow'
                          : `in ${step.daysUntil} days`}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      {data.recentActivity.length > 0 && (
        <section aria-labelledby="activity-title" className="space-y-3">
          <h2 id="activity-title" className={heading}>
            Recent activity
          </h2>
          <ul className="divide-y divide-border border-y border-border">
            {data.recentActivity.map((activity) => (
              <li key={`${activity.tool}-${activity.action}-${activity.date}`}>
                <a href={activity.url} className={row}>
                  <span className="flex min-w-0 flex-wrap items-baseline gap-x-3 wrap-anywhere">
                    <span className="text-xs text-muted-foreground">{activity.tool}</span>
                    <span className="text-foreground">{activity.action}</span>
                  </span>
                  <span className="text-xs text-muted-foreground">{formatDate(activity.date)}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function EmptyState({
  className,
  onRestored,
  revision,
}: {
  className?: string;
  onRestored: () => void;
  revision: number;
}) {
  return (
    <div className={cn('mx-auto w-full max-w-6xl space-y-10', className)}>
      <div className="max-w-2xl space-y-3">
        <h2
          id="dashboard-empty-heading"
          tabIndex={-1}
          className="text-2xl font-semibold tracking-tight focus:outline-hidden"
        >
          Nothing saved yet
        </h2>
        <p className="text-muted-foreground">
          This page pulls together everything you save across the tools, and it all stays in your
          browser. Take the quick career review if you aren't sure where to start.
        </p>
        <a
          href="/start/"
          data-press
          className="inline-flex min-h-11 items-center rounded-lg bg-foam px-6 text-sm font-semibold text-background transition-colors hover:bg-foam/90 focus-visible:ring-2 focus-visible:ring-foam focus-visible:ring-offset-2"
        >
          Get started
        </a>
      </div>

      <PlateIndex data={null} />

      {/* Not a named region: "Deadline" must find only the date field. */}
      <div className="max-w-3xl border-t border-border pt-8">
        <h2 className={heading}>Have a deadline already?</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Track the application here and the tools fill in the prep.
        </p>
        <NewApplicationForm idPrefix="empty-app" onCreated={onRestored} />
      </div>

      <Housekeeping onRestored={onRestored} revision={revision} />
    </div>
  );
}
