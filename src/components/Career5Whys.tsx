import * as React from 'react';
import { loadFeature, reportFeatureFailure } from '../lib/lazy-feature';
import { localDate } from '../lib/local-date';
import { readProfile } from '../lib/profile';
import { cn, focusWhenReady } from '../lib/utils';
import CareerHeader from './career-5whys/CareerHeader';
import ExportActions from './career-5whys/ExportActions';
import HistoryPanel from './career-5whys/HistoryPanel';
import {
  buildPrompts,
  type Career5WhysProps,
  countSequential,
  createEmptySession,
  cryptoRandom,
  DEFAULT_HISTORY_LIMIT,
  downloadJson,
  ensureResponsesLength,
  HISTORY_KEY,
  HISTORY_LIMIT_KEY,
  HISTORY_LIMIT_OPTIONS,
  isBrowser,
  type Lens,
  lensConfig,
  lensOf,
  type Register,
  readOutcome,
  readStoredHistory,
  type StoredHistory,
  sameSnapshot,
  snapshotKey,
  toSlug,
  trackSamples,
  useStoredSession,
  useSynthesis,
  WHY_COUNT,
  type WhySnapshot,
} from './career-5whys/shared';
import WhyForm from './career-5whys/WhyForm';
import WhySummary from './career-5whys/WhySummary';
import WhyTaproot from './career-5whys/WhyTaproot';

export default function Career5Whys({
  showHeader = true,
  showFooter = true,
  className,
}: Career5WhysProps) {
  const { session, setSession, storageNotice } = useStoredSession();
  const [exampleOpen, setExampleOpen] = React.useState<Record<number, boolean>>({});
  const [status, setStatus] = React.useState<string | null>(null);
  const [historyError, setHistoryError] = React.useState<{
    message: string;
    location: 'save' | 'history';
  } | null>(null);
  const [pendingLimit, setPendingLimit] = React.useState<{
    limit: number;
    trim: number;
    deleteKey: string;
  } | null>(null);
  const lastSave = React.useRef<{ session: typeof session; at: number } | null>(null);
  const [{ entries: history, keys: historyKeys }, setHistory] = React.useState<StoredHistory>({
    entries: [],
    keys: [],
  });
  const showHistory = React.useCallback((latest: StoredHistory) => {
    setHistory(latest);
    setPendingLimit((pending) =>
      pending && pending.deleteKey === JSON.stringify(latest.keys.slice(pending.limit))
        ? pending
        : null
    );
  }, []);
  const [historyLimit, setHistoryLimit] = React.useState<number>(DEFAULT_HISTORY_LIMIT);
  // Samples speak to students unless a saved profile says otherwise.
  const [register, setRegister] = React.useState<Register>('student');
  React.useEffect(() => {
    const profile = readProfile();
    if (profile && profile.stage !== 'student' && profile.stage !== 'early') {
      setRegister('professional');
    }
  }, []);
  const lens = lensOf(session);
  const samples = trackSamples(lens, register);
  const outcome = readOutcome(session as unknown as Record<string, unknown>);
  const hasWork =
    !!session.topic.trim() ||
    session.responses.some((response) => response.trim()) ||
    Object.values(outcome).some((value) => value.trim());

  // Offer model-written follow-ups only when the browser already has its own
  // model. This check never downloads anything.
  const [modelReady, setModelReady] = React.useState(false);
  React.useEffect(() => {
    let cancelled = false;
    void loadFeature(import('../lib/local-ai/browser-model'))
      .then(async ({ getBrowserModelCapability }) => {
        const capability = await getBrowserModelCapability();
        if (!cancelled) setModelReady(capability.state === 'available');
      })
      .catch(reportFeatureFailure);
    return () => {
      cancelled = true;
    };
  }, []);
  const historyIsFull = history.length >= historyLimit;
  const { surface, root, chain, sequentialCount, isComplete, whyStatement, nextStep } =
    useSynthesis(session.responses, session.topic, lens, session.rootIndex);
  // Depths answered by typing here. Only these draw their root: a reflection
  // restored from storage or a snapshot is already grown.
  const [grown, setGrown] = React.useState<ReadonlySet<number>>(() => new Set());
  const prompts = React.useMemo(
    () => buildPrompts(lens, session.topic, session.responses),
    [lens, session.topic, session.responses]
  );

  const persistHistory = (entries: WhySnapshot[], location: 'save' | 'history' = 'history') => {
    if (!isBrowser()) return true;
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(entries));
      showHistory({ entries, keys: entries.map(snapshotKey) });
      setHistoryError((error) => (error?.location === location ? null : error));
      return true;
    } catch (err) {
      console.warn('Unable to persist why snapshot history', err);
      setStatus(null);
      setHistoryError({
        location,
        message:
          'Could not save the snapshot history. Export your work, free up space, or check your browser settings, then try again.',
      });
      return false;
    }
  };

  React.useEffect(() => {
    const readLimit = () => {
      try {
        const saved = Number(window.localStorage.getItem(HISTORY_LIMIT_KEY));
        setHistoryLimit(
          HISTORY_LIMIT_OPTIONS.includes(saved as (typeof HISTORY_LIMIT_OPTIONS)[number])
            ? saved
            : DEFAULT_HISTORY_LIMIT
        );
      } catch (err) {
        console.warn('Unable to load snapshot preference', err);
      }
    };
    readLimit();
    const stored = readStoredHistory();
    if (stored) showHistory(stored);
    else
      setHistoryError({
        location: 'history',
        message: 'Could not load snapshot history. Check your browser settings, then reload.',
      });

    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === HISTORY_LIMIT_KEY) {
        readLimit();
        setPendingLimit(null);
      }
      if (event.key === null || event.key === HISTORY_KEY) {
        const latest = readStoredHistory();
        if (latest) showHistory(latest);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [showHistory]);

  const readHistoryForChange = (location: 'save' | 'history' = 'history') => {
    const latest = readStoredHistory();
    if (!latest) {
      setStatus(null);
      setHistoryError({
        location,
        message: 'Could not read the saved snapshots. Check your browser settings and try again.',
      });
    }
    return latest;
  };

  const handleLimitChange = (limit: number, approvedKey?: string) => {
    const latest = readHistoryForChange();
    if (!latest) return;
    const trim = Math.max(0, latest.entries.length - limit);
    const deleteKey = JSON.stringify(latest.keys.slice(limit));
    if (approvedKey !== undefined && approvedKey !== deleteKey) {
      showHistory(latest);
      setPendingLimit(null);
      setHistoryError({
        location: 'history',
        message: 'Snapshot history changed. Review it before lowering the limit.',
      });
      focusWhenReady('history-limit');
      return;
    }
    if (trim > 0 && approvedKey === undefined) {
      showHistory(latest);
      setPendingLimit({ limit, trim, deleteKey });
      return;
    }

    try {
      const previous = window.localStorage.getItem(HISTORY_LIMIT_KEY);
      window.localStorage.setItem(HISTORY_LIMIT_KEY, String(limit));
      if (trim > 0 && !persistHistory(latest.entries.slice(0, limit))) {
        if (previous === null) window.localStorage.removeItem(HISTORY_LIMIT_KEY);
        else window.localStorage.setItem(HISTORY_LIMIT_KEY, previous);
        return;
      }
    } catch (err) {
      console.warn('Unable to persist snapshot limit preference', err);
      setStatus(null);
      setHistoryError({
        location: 'history',
        message: 'Could not save the history limit. Check your browser settings and try again.',
      });
      return;
    }

    if (trim === 0) showHistory(latest);
    setHistoryLimit(limit);
    setPendingLimit(null);
    setHistoryError((error) => (error?.location === 'history' ? null : error));
    if (approvedKey !== undefined) focusWhenReady('history-limit');
  };

  React.useEffect(() => {
    if (!status) return;
    const timeout = window.setTimeout(() => setStatus(null), 3000);
    return () => window.clearTimeout(timeout);
  }, [status]);

  const updateSession = React.useCallback(
    (partial: Partial<typeof session>) => {
      setSession((prev) => ({ ...prev, ...partial, updatedAt: new Date().toISOString() }));
    },
    [setSession]
  );

  const handleResponseChange = (index: number, value: string) => {
    const nextResponses = session.responses.map((response, i) => (i === index ? value : response));
    updateSession({ responses: nextResponses });
    const reached = countSequential(nextResponses);
    if (reached > sequentialCount) {
      setGrown((previous) => {
        const next = new Set(previous);
        for (let depth = sequentialCount; depth < reached; depth += 1) next.add(depth);
        return next;
      });
    }
  };

  const handleSaveSnapshot = () => {
    if (!isBrowser()) return;
    const now = performance.now();
    if (lastSave.current?.session === session && now - lastSave.current.at < 400) {
      lastSave.current.at = now;
      return;
    }
    const latest = readHistoryForChange('save');
    if (!latest) return;
    // Every snapshot gets its own id, so deleting one never takes the other
    // snapshots of the same session with it.
    const payload: WhySnapshot = {
      id: `snapshot_${cryptoRandom()}${Date.now().toString(36)}`,
      timestamp: new Date().toISOString(),
      whyStatement,
      rootReason: root,
      nextStep,
      track: session.track,
      topic: session.topic,
      responses: [...session.responses],
      ...(session.rootIndex !== undefined ? { rootIndex: session.rootIndex } : {}),
      ...(session.start ? { start: session.start } : {}),
      ...outcome,
      updatedAt: session.updatedAt,
      version: 3,
    };
    const nextHistory = [payload, ...latest.entries].slice(0, historyLimit);
    if (persistHistory(nextHistory, 'save')) {
      lastSave.current = { session, at: now };
      setStatus('Saved to local dashboard');
    }
  };

  const handleExport = () => {
    const exportPayload = {
      ...session,
      whyStatement,
      surfaceReason: surface,
      rootReason: root,
      chain,
      nextStep,
      createdAt: new Date().toISOString(),
    };
    const topicSlug = toSlug(session.topic || lensConfig(lens).label) || session.track;
    downloadJson(`career-why-${topicSlug}-${localDate()}.json`, exportPayload);
    setStatus('Export ready. Check your downloads.');
  };

  const handleExportSnapshot = (snapshot: WhySnapshot) => {
    const topicSlug =
      toSlug(snapshot.topic || lensConfig(lensOf(snapshot)).label) || snapshot.track;
    downloadJson(
      `career-why-snapshot-${topicSlug}-${snapshot.timestamp.slice(0, 10)}.json`,
      snapshot
    );
  };

  const handleExportHistory = () => {
    if (history.length === 0) {
      setStatus('No snapshots to export yet.');
      return;
    }
    downloadJson(`career-why-history-${localDate()}.json`, history);
    setStatus('History exported.');
  };

  const handleDeleteSnapshot = (snapshot: WhySnapshot) => {
    // Older snapshots of one session can share an id; the time tells them apart.
    const latest = readHistoryForChange();
    if (!latest) return;
    const index = latest.entries.findIndex((entry) => sameSnapshot(entry, snapshot));
    if (index < 0) return;
    const nextHistory = latest.entries.filter((entry) => !sameSnapshot(entry, snapshot));
    if (persistHistory(nextHistory)) {
      setStatus('Snapshot removed.');
      const neighbor = nextHistory[index] ?? nextHistory[index - 1];
      focusWhenReady(neighbor ? `why-load-${neighbor.id}-${neighbor.timestamp}` : 'history-limit');
    }
  };

  const handleClearHistory = () => {
    const latest = readHistoryForChange();
    if (!latest) return;
    if (JSON.stringify(latest.keys) !== JSON.stringify(historyKeys)) {
      showHistory(latest);
      setHistoryError({
        location: 'history',
        message: 'Snapshot history changed. Review it before clearing.',
      });
      return;
    }
    if (persistHistory([])) {
      setStatus('Snapshot history cleared.');
      focusWhenReady('history-limit');
    }
  };

  const handleRestoreSnapshot = (snapshot: WhySnapshot) => {
    const restored = createEmptySession(snapshot.track);
    setSession({
      ...restored,
      topic: snapshot.topic,
      responses: ensureResponsesLength(snapshot.responses),
      ...(snapshot.rootIndex !== undefined ? { rootIndex: snapshot.rootIndex } : {}),
      ...(snapshot.start ? { start: snapshot.start } : {}),
      ...readOutcome(snapshot as unknown as Record<string, unknown>),
      updatedAt: new Date().toISOString(),
    });
    setExampleOpen({});
    setGrown(new Set());
    setStatus('Snapshot loaded into the editor.');
  };

  const handleReset = () => {
    // A new session in place of the old one, not merged into it: the
    // statement, the two lists and the chosen root go with the answers. Only
    // how the visitor chose to start is kept.
    setSession({
      ...createEmptySession(session.track),
      ...(session.start ? { start: session.start } : {}),
    });
    setExampleOpen({});
    setGrown(new Set());
    setStatus('Session cleared.');
    // The reset button leaves with the work, so focus goes to where it starts.
    focusWhenReady('career-topic');
  };

  // Changing the lens keeps what the visitor wrote; only the questions
  // change. Pressing the track already chosen does nothing. "Reset session"
  // is the one control that clears the work.
  // An experience start is stored as the Interest Path plus a marker, so
  // every reader that knows only the two tracks still reads it.
  const handleTrackChange = (next: Lens) => {
    if (next === lens) return;
    setExampleOpen({});
    setSession((previous) => {
      const { start: _start, ...rest } = previous;
      return {
        ...rest,
        ...(next === 'experience'
          ? { track: 'interest' as const, start: 'experience' as const }
          : { track: next }),
        updatedAt: new Date().toISOString(),
      };
    });
    if (session.topic.trim() || session.responses.some((response) => response.trim())) {
      setStatus(`Switched to ${lensConfig(next).label}. Your answers are kept.`);
    }
  };

  const handleOutcomeChange = (field: keyof typeof outcome, value: string) => {
    updateSession({ [field]: value });
  };

  return (
    <div className={cn('tool-touch relative text-foreground', className)}>
      <div className={cn('mx-auto w-full max-w-6xl space-y-8 px-4 py-8', !showHeader && 'py-6')}>
        <div aria-live="polite" aria-atomic="true" className="sr-only">
          {status ? status : ''}
        </div>
        {/* The root grows beside the questions on wide screens. On a phone it
            appears once the chain is whole, between the answers and the summary. */}
        <div className="grid gap-x-12 gap-y-10 lg:grid-cols-[minmax(14rem,19rem)_minmax(0,1fr)]">
          <div className="min-w-0 space-y-8 lg:col-start-2 lg:row-start-1">
            <CareerHeader
              showHeader={showHeader}
              track={lens}
              topic={session.topic}
              onTrackChange={handleTrackChange}
              onTopicChange={(topic) => updateSession({ topic })}
              topicPlaceholder={samples.topicPlaceholder}
            />
            <WhyForm
              responses={session.responses}
              sequentialCount={sequentialCount}
              prompts={prompts}
              example={samples.example}
              exampleOpen={exampleOpen}
              sharper={modelReady ? { track: session.track, topic: session.topic } : undefined}
              onResponseChange={handleResponseChange}
              onToggleExample={(index) =>
                setExampleOpen((prev) => ({ ...prev, [index]: !prev[index] }))
              }
            />
          </div>
          <div
            className={cn(
              'min-w-0 lg:col-start-1 lg:row-span-2 lg:row-start-1',
              !isComplete && 'hidden lg:block'
            )}
          >
            <WhyTaproot
              chain={chain}
              sequentialCount={sequentialCount}
              grown={grown}
              why={outcome.statement?.trim() || root}
              lit={grown.has(WHY_COUNT - 1)}
              className="mx-auto max-w-sm lg:sticky lg:top-24 lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto"
            />
          </div>
          <div className="min-w-0 space-y-10 lg:col-start-2 lg:row-start-2">
            <WhySummary
              whyStatement={whyStatement}
              isComplete={isComplete}
              sequentialCount={sequentialCount}
              nextStep={nextStep}
              answers={session.responses}
              rootIndex={session.rootIndex}
              root={root}
              outcome={outcome}
              fromExperience={lens === 'experience'}
              onOutcomeChange={handleOutcomeChange}
              onRootChange={(rootIndex) =>
                setSession((previous) => ({
                  ...previous,
                  rootIndex,
                  updatedAt: new Date().toISOString(),
                }))
              }
            >
              <ExportActions
                onSaveSnapshot={handleSaveSnapshot}
                onExport={handleExport}
                onReset={handleReset}
                hasWork={hasWork}
                canExport={sequentialCount >= 4}
                status={status}
                storageNotice={storageNotice}
                snapshotError={historyError?.location === 'save' ? historyError.message : null}
              />
            </WhySummary>
          </div>
        </div>
        <HistoryPanel
          history={history}
          historyKey={JSON.stringify(historyKeys)}
          historyLimit={historyLimit}
          historyIsFull={historyIsFull}
          historyError={historyError?.location === 'history' ? historyError.message : null}
          hasWork={hasWork}
          pendingLimit={pendingLimit}
          onCancelLimit={() => setPendingLimit(null)}
          onLimitChange={handleLimitChange}
          onExportOpen={handleExport}
          onExportHistory={handleExportHistory}
          onClearHistory={handleClearHistory}
          onRestoreSnapshot={handleRestoreSnapshot}
          onExportSnapshot={handleExportSnapshot}
          onDeleteSnapshot={handleDeleteSnapshot}
        />
        {showFooter && (
          <footer className="border-t border-border pt-8 text-center text-sm text-muted-foreground">
            <p>Insight is cumulative. Revisit your entries whenever your path evolves.</p>
          </footer>
        )}
      </div>
    </div>
  );
}
