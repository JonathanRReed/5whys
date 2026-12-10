import { Check } from 'lucide-react';
import * as React from 'react';
import { localDate, shortDate } from '../lib/applications';
import {
  BACKUP_SIZE_MESSAGE,
  type BackupSummary,
  backupExclusions,
  describeExclusions,
  downloadBackup,
  MAX_BACKUP_BYTES,
  MAX_BACKUP_MB,
  parseBackup,
  RESUME_DOCUMENT_RECORD,
  restoreBackup,
  type StudioBackup,
  summarizeBackup,
} from '../lib/studio-backup';
import ConfirmButton from './shared/ConfirmButton';

type Props = {
  /** Called after an import so the page can re-read storage. */
  onRestored?: () => void;
  className?: string;
};

function describe(summary: BackupSummary, stores: StudioBackup['stores']): string {
  const parts: string[] = [];
  if (summary.reflections)
    parts.push(
      `${summary.reflections} ${summary.reflections === 1 ? 'reflection' : 'reflections'}`
    );
  if (summary.resumeBullets)
    parts.push(
      `${summary.resumeBullets} resume ${summary.resumeBullets === 1 ? 'bullet' : 'bullets'}`
    );
  if (summary.practiceRounds)
    parts.push(
      `${summary.practiceRounds} practice ${summary.practiceRounds === 1 ? 'round' : 'rounds'}`
    );
  if (summary.stories)
    parts.push(`${summary.stories} interview ${summary.stories === 1 ? 'story' : 'stories'}`);
  if (summary.applications)
    parts.push(
      `${summary.applications} tracked ${summary.applications === 1 ? 'application' : 'applications'}`
    );
  if (summary.applicationDesks)
    parts.push(
      // "Desk" is the tool's own name; on its own it reads as jargon.
      `desk work for ${summary.applicationDesks} ${summary.applicationDesks === 1 ? 'application' : 'applications'}`
    );
  if (summary.hasResumeDocument) parts.push('your structured resume');
  if (summary.hasProfile) parts.push('your career profile');
  const otherStores: [keyof typeof stores, boolean, string][] = [
    ['career-why-session-v2', true, 'your current reflection'],
    ['career-why-history-limit', true, 'your reflection history limit'],
    ['networking-practice-versions', true, 'your saved introductions'],
    ['networking-practice-draft', true, 'your networking draft'],
    ['career-why-history', !summary.reflections, 'your reflection history'],
    ['resume-game-session-v2', !summary.resumeBullets, 'your resume session'],
    ['networking-practice-sessions', !summary.practiceRounds, 'your practice history'],
    ['interview-glow-up-data', !summary.stories, 'your interview preparation'],
    ['career-applications', !summary.applications, 'your application list'],
    ['career-application-desk', !summary.applicationDesks, 'your desk work'],
    ['career-tools-path', true, 'the path you started'],
    ['career-tools-guides', true, 'your guide progress'],
  ];
  for (const [key, include, label] of otherStores) {
    if (include && stores[key] !== undefined) parts.push(label);
  }
  if (parts.length === 0) return 'nothing yet';
  return parts.join(', ');
}

const BACKUP_TOOLS = {
  'career-tools-profile': 'Career profile',
  'career-why-session-v2': 'Five Whys',
  'career-why-history': 'Five Whys',
  'career-why-history-limit': 'Five Whys',
  'resume-game-session-v2': 'Resume Game',
  'networking-practice-versions': 'Networking Practice',
  'networking-practice-sessions': 'Networking Practice',
  'networking-practice-draft': 'Networking Practice',
  'interview-glow-up-data': 'Interview Glow Up',
  'career-applications': 'Tracked applications',
  'career-application-desk': 'Application Desk and Pay',
  'career-tools-path': 'Start here',
  'career-tools-guides': 'Tool guides',
} satisfies Record<keyof StudioBackup['stores'], string>;

function affectedTools(backup: StudioBackup) {
  const tools = new Set(
    (Object.keys(BACKUP_TOOLS) as (keyof typeof BACKUP_TOOLS)[])
      .filter((key) => backup.stores[key] != null)
      .map((key) => BACKUP_TOOLS[key])
  );
  if (backup.records?.[RESUME_DOCUMENT_RECORD] != null) tools.add('Resume Game');
  return [...tools];
}

// The dashboard can remount this card when its first saved work arrives.
let importNotice: string | null = null;

/**
 * Export everything the four tools saved as one file, and bring such a file
 * back on another device. Lives on the dashboard because that is the one
 * page that already reads every store.
 */
export default function BackupControls({ onRestored, className }: Props) {
  const fileRef = React.useRef<HTMLInputElement>(null);
  const [pending, setPending] = React.useState<{
    backup: StudioBackup;
    name: string;
    readId: number;
  } | null>(null);
  const [status, setStatus] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [exported, setExported] = React.useState(false);
  // Shown after an export until the page closes: the file is now in this
  // computer's Downloads folder, which clearing the site does not reach.
  const [carryHome, setCarryHome] = React.useState(false);
  const [exclusions, setExclusions] = React.useState<string | null>(null);
  const [importing, setImporting] = React.useState(false);
  const importBusy = React.useRef(false);
  const [reading, setReading] = React.useState(false);
  const readId = React.useRef(0);
  const [exporting, setExporting] = React.useState(false);
  const exportBusy = React.useRef(false);
  const exportTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => {
    if (importNotice) {
      setStatus(importNotice);
      importNotice = null;
    }
  });

  React.useEffect(() => {
    let cancelled = false;
    void backupExclusions().then((leftOut) => {
      if (!cancelled) setExclusions(describeExclusions(leftOut));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  React.useEffect(() => {
    return () => {
      if (exportTimer.current) clearTimeout(exportTimer.current);
    };
  }, []);

  const handleExport = async () => {
    if (exportBusy.current || importBusy.current) return;
    exportBusy.current = true;
    setExporting(true);
    setError(null);
    setStatus(null);
    let backup: StudioBackup;
    try {
      backup = await downloadBackup();
    } catch (err) {
      setStatus(null);
      setError(err instanceof Error ? err.message : 'Could not export your work.');
      return;
    } finally {
      exportBusy.current = false;
      setExporting(false);
    }
    void backupExclusions().then((leftOut) => setExclusions(describeExclusions(leftOut)));
    setError(null);
    setStatus(
      `Exported ${describe(summarizeBackup(backup), backup.stores)}. Check your downloads.`
    );
    setExported(true);
    setCarryHome(true);
    if (exportTimer.current) clearTimeout(exportTimer.current);
    exportTimer.current = setTimeout(() => {
      setExported(false);
    }, 2000);
  };

  const handleFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || importBusy.current) return;
    const current = ++readId.current;
    setPending(null);
    setReading(true);
    setError(null);
    setStatus(null);
    try {
      if (file.size > MAX_BACKUP_BYTES) throw new Error(BACKUP_SIZE_MESSAGE);
      const backup = parseBackup(await file.text());
      if (readId.current === current) setPending({ backup, name: file.name, readId: current });
    } catch (err) {
      if (readId.current === current) {
        setError(err instanceof Error ? err.message : 'Could not read that file.');
      }
    } finally {
      if (readId.current === current) setReading(false);
    }
  };

  const finishImport = async (replace: boolean) => {
    if (!pending || importBusy.current || readId.current !== pending.readId) return;
    const { backup } = pending;
    importBusy.current = true;
    setImporting(true);
    setError(null);
    setStatus(null);
    let written: Awaited<ReturnType<typeof restoreBackup>>;
    try {
      written = await restoreBackup(backup, replace);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save that file in this browser.');
      return;
    } finally {
      importBusy.current = false;
      setImporting(false);
    }
    setPending(null);
    const message =
      written.length === 0
        ? 'That file had nothing to bring in.'
        : `Brought in ${describe(summarizeBackup(backup), backup.stores)}.`;
    setStatus(message);
    importNotice = message;
    if (written.length > 0) onRestored?.();
  };

  const tools = pending ? affectedTools(pending.backup) : [];

  return (
    <div className={className}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 max-w-[68ch] flex-1 basis-64">
          <h2 className="text-lg font-semibold text-foreground">Keep a copy of your work</h2>
          <p className="mt-1 text-sm leading-relaxed text-foreground">
            Everything stays in this browser. To move it to another device, export it as one file
            and import it there.
          </p>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            The file holds everything you wrote, in plain text that anyone can open. Keep it
            somewhere private. Your theme, typeface and voice stay with this browser.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            aria-disabled={exporting || importing}
            onClick={handleExport}
            className="relative inline-flex min-h-11 items-center justify-center rounded-lg border border-border bg-overlay/30 px-8 text-sm font-medium text-foreground transition-colors hover:bg-overlay/50 focus-visible:ring-2 focus-visible:ring-foam focus-visible:ring-offset-2"
          >
            {exported && (
              <Check aria-hidden="true" className="absolute left-2.5 size-4 text-foam" />
            )}
            Export my work
          </button>
          <button
            type="button"
            disabled={importing}
            onClick={() => fileRef.current?.click()}
            className="min-h-11 rounded-lg border border-border bg-overlay/30 px-4 text-sm font-medium text-foreground transition-colors hover:bg-overlay/50 focus-visible:ring-2 focus-visible:ring-foam focus-visible:ring-offset-2"
          >
            Import a file (up to {MAX_BACKUP_MB} MB)
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            onChange={handleFile}
            // The "Import a file" button opens it; a second, invisible Tab stop helps no one.
            tabIndex={-1}
            className="sr-only"
            aria-label="Import a 5 Whys Career Studio export file"
          />
        </div>
      </div>
      {exclusions && <p className="mt-2 text-sm text-muted-foreground">{exclusions}</p>}
      {carryHome && (
        <p className="mt-2 text-sm text-foreground" data-testid="export-carry-home">
          Send this file to yourself, then delete it from this computer's Downloads folder. It is
          plain text with your writing in it.
        </p>
      )}

      {pending && (
        <div
          key={pending.readId}
          className="mt-4 rounded-xl border border-gold/40 bg-gold/8 p-4 text-sm"
        >
          <p className="font-medium text-foreground wrap-anywhere">{pending.name}</p>
          <p className="text-foreground">
            This file holds {describe(summarizeBackup(pending.backup), pending.backup.stores)}
            {pending.backup.exportedAt && !Number.isNaN(Date.parse(pending.backup.exportedAt))
              ? `, exported ${shortDate(localDate(new Date(pending.backup.exportedAt)))}`
              : ''}
            .
          </p>
          <p className="mt-2 text-xs text-muted-foreground">
            {tools.length
              ? `Work in this file comes from ${tools.join(', ')}. Replacing all work covered by backups also clears saved work from tools missing from the file.`
              : 'There is no saved work to import.'}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {tools.length > 0 && (
              <>
                <ConfirmButton
                  tone="neutral"
                  disabled={importing}
                  confirmLabel="Overwrite saved work included in this file?"
                  onConfirm={() => finishImport(false)}
                >
                  Overwrite work included in this file
                </ConfirmButton>
                <ConfirmButton
                  disabled={importing}
                  confirmLabel="Replace all work covered by backups?"
                  onConfirm={() => finishImport(true)}
                >
                  Replace all work covered by backups
                </ConfirmButton>
              </>
            )}
            <button
              type="button"
              disabled={importing}
              onClick={() => setPending(null)}
              className="rounded-lg px-4 py-2 text-sm text-muted-foreground transition-colors hover:bg-overlay/40 hover:text-foreground focus-visible:ring-2 focus-visible:ring-foam focus-visible:ring-offset-2"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="mt-3 min-h-5 text-sm">
        <p role="status" aria-live="polite" aria-atomic="true" className="text-foam">
          {reading
            ? 'Reading the backup file…'
            : importing
              ? 'Importing…'
              : exporting
                ? 'Exporting…'
                : status}
        </p>
        {error && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
