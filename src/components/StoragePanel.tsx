import * as React from 'react';
import { loadFeature, runFeature } from '../lib/lazy-feature';
import type { StorageMeasurements } from '../lib/local-db';
import ConfirmButton from './shared/ConfirmButton';

/** Bytes in the unit a person would say out loud. */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  const mb = bytes / (1024 * 1024);
  return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`;
}

/**
 * What this site keeps on the device, measured, with a way to delete the
 * large things. It only measures when opened, and it never writes. While
 * open it measures again whenever `revision` changes (the page imported or
 * deleted something) and when another tab changes saved work.
 */
export default function StoragePanel({ revision = 0 }: { revision?: number }) {
  const [report, setReport] = React.useState<Partial<StorageMeasurements>>({});
  const [measured, setMeasured] = React.useState(false);
  const [measurementFailed, setMeasurementFailed] = React.useState(false);
  const measurement = React.useRef(0);
  const [open, setOpen] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);

  const measure = React.useCallback(async () => {
    const current = ++measurement.current;
    setReport({});
    setMeasured(false);
    setMeasurementFailed(false);
    try {
      const { storageReport } = await import('../lib/local-db');
      if (current !== measurement.current) return;
      await storageReport((part) => {
        if (current === measurement.current) setReport((rows) => ({ ...rows, ...part }));
      });
    } catch {
      if (current === measurement.current) setMeasurementFailed(true);
    } finally {
      if (current === measurement.current) setMeasured(true);
    }
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new revision means the stored work changed, so measure again
  React.useEffect(() => {
    if (open) void measure();
  }, [open, measure, revision]);

  React.useEffect(() => {
    if (!open) return undefined;
    const onStorage = () => void measure();
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [open, measure]);

  const removeRecordings = async () => {
    const { deleteAllRecordings } = await loadFeature(import('../lib/local-db'));
    const result = await deleteAllRecordings();
    setNotice(
      result.ok
        ? `Deleted ${result.value} ${result.value === 1 ? 'recording' : 'recordings'}.`
        : result.message
    );
    await measure();
  };

  const removeModels = async () => {
    const { deleteModels } = await loadFeature(import('../lib/local-db'));
    const result = await deleteModels();
    setNotice(result.ok ? 'Deleted downloaded models.' : result.message);
    await measure();
  };

  const clearAll = async () => {
    const { clearDevice } = await loadFeature(import('../lib/clear-device'));
    const result = await clearDevice();
    if (!result.complete) {
      setNotice(
        'Most of it is gone, but something is still open in another tab. Close the other tabs for this site and clear again.'
      );
      // The message is shown with the details, so open them: someone clearing
      // a shared computer must see that work may remain.
      setOpen(true);
      await measure();
      return;
    }
    // Start again from an empty page so nothing stays on screen.
    window.location.assign('/');
  };

  const removeResumeFile = async () => {
    const { deleteResumeFile } = await loadFeature(import('../lib/local-db'));
    const result = await deleteResumeFile();
    setNotice(result.ok ? 'Deleted the original resume file.' : result.message);
    await measure();
  };

  const rows = [
    {
      label: 'Your writing and settings',
      detail: `${report.localStorage?.entries.length ?? 0} saved items`,
      result: report.localStorage,
    },
    {
      label: 'Structured resume',
      detail: report.resumeDocument?.count ? 'Included in your backup' : 'None saved',
      result: report.resumeDocument,
    },
    {
      label: 'Original resume file',
      detail: report.resumeFile?.count ? 'Not in your backup' : 'None saved',
      result: report.resumeFile,
      remove: report.resumeFile?.count ? removeResumeFile : undefined,
      confirm: 'Delete the original file? Your structured resume stays.',
    },
    {
      label: 'Practice recordings',
      detail: `${report.recordings?.count ?? 0} saved. Not in your backup`,
      result: report.recordings,
      remove: report.recordings?.count ? removeRecordings : undefined,
      confirm: 'Delete every recording? Transcripts go with them.',
    },
    {
      label: 'Downloaded models',
      detail: report.models?.caches.length ? 'Not in your backup' : 'None downloaded',
      result: report.models,
      remove: report.models?.caches.length ? removeModels : undefined,
      confirm: 'Delete downloaded models? You can download them again.',
    },
  ];
  const missing = rows.some((row) => !row.result?.available);
  const haveResults = rows.some((row) => row.result?.available);
  const measuredBytes = rows.reduce((bytes, row) => bytes + (row.result?.bytes ?? 0), 0);

  return (
    <section aria-labelledby="storage-title" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="storage-title" className="text-lg font-semibold">
          What is stored on this device
        </h2>
        <button
          type="button"
          aria-expanded={open}
          data-early="measure"
          onClick={() => setOpen((value) => !value)}
          className="min-h-11 rounded-lg border border-border px-4 text-sm transition-colors hover:bg-overlay/40 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-foam"
        >
          {open ? 'Hide' : 'Measure it'}
        </button>
      </div>

      <div className="space-y-3">
        <div className="max-w-[68ch] space-y-1 text-sm leading-relaxed text-muted-foreground">
          <p>
            On a shared or lab computer, the next person can see what you wrote. Clear everything
            before you leave, or use a private window.
          </p>
          <p>
            Clearing deletes everything you wrote, uploaded and recorded here, and it cannot be
            undone. Export first if you want a copy. Your theme and typeface choices are kept.
          </p>
        </div>
        <ConfirmButton
          confirmLabel="Delete everything now"
          onConfirm={() => runFeature(clearAll)}
          className="min-h-10"
        >
          Clear everything on this device
        </ConfirmButton>
      </div>

      {open && (
        <div className="space-y-3">
          {Object.keys(report).length > 0 && (
            <ul className="divide-y divide-border border-y border-border">
              {rows.map((row) => {
                if (!row.result && !measured) return null;
                return (
                  <li
                    key={row.label}
                    className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm text-foreground">{row.label}</p>
                      <p className="text-xs text-muted-foreground">
                        {row.result?.available ? row.detail : 'Unavailable'}
                      </p>
                    </div>
                    {row.result?.available && (
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-sm tabular-nums text-muted-foreground">
                          {formatBytes(row.result.bytes)}
                        </span>
                        {row.remove && row.confirm && (
                          <ConfirmButton
                            confirmLabel={row.confirm}
                            onConfirm={() => runFeature(row.remove ?? (async () => {}))}
                            className="px-3 py-1.5 text-xs"
                          >
                            Delete
                          </ConfirmButton>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {!measured && (
            <p role="status" className="text-sm text-muted-foreground">
              Measuring…
            </p>
          )}
          {measured && haveResults && (
            <p className="text-sm text-muted-foreground" data-testid="storage-total">
              {missing
                ? `${formatBytes(measuredBytes)} measured.`
                : `${formatBytes(measuredBytes)} in all.`}{' '}
              None of it has left this device.
            </p>
          )}
          {measured && (measurementFailed || missing) && (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <p role="alert">
                {haveResults
                  ? 'Could not measure all stored work.'
                  : 'Could not measure stored work.'}
              </p>
              <button
                type="button"
                className="min-h-10 rounded-lg border border-border px-3 font-medium transition-colors hover:bg-overlay/40 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-foam"
                onClick={measure}
              >
                Retry
              </button>
            </div>
          )}
          <p role="status" className="min-h-5 text-sm text-foreground">
            {notice}
          </p>
        </div>
      )}
    </section>
  );
}
