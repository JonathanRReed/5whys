import * as React from 'react';
import { type ReflectionForReuse, readReflectionForReuse } from '../lib/bridge/reflection';
import { cn } from '../lib/utils';
import ConversationIngredients from './networking/ConversationIngredients';
import IntroDraft from './networking/IntroDraft';
import NetworkingHeader from './networking/NetworkingHeader';
import PracticeTimer from './networking/PracticeTimer';
import {
  countWords,
  estimateSpokenSeconds,
  isWritten,
  repSeconds,
} from './networking/practice-model';
import QuestionPrompts from './networking/QuestionPrompts';
import RapportWarmups from './networking/RapportWarmups';
import RatingsPanel from './networking/RatingsPanel';
import ReflectionPanel from './networking/ReflectionPanel';
import RepFlow from './networking/RepFlow';
import RepRecorder from './networking/RepRecorder';
import RepSlips from './networking/RepSlips';
import SavedIntros from './networking/SavedIntros';
import ScenarioBlueprint from './networking/ScenarioBlueprint';
import ScenarioEditor from './networking/ScenarioEditor';
import ScenarioPicker from './networking/ScenarioPicker';
import SessionHistory from './networking/SessionHistory';
import { useNetworkingPractice } from './networking/useNetworkingPractice';

type NetworkingPracticeProps = {
  showHeader?: boolean;
  className?: string;
};

function Disclosure({
  id,
  title,
  hint,
  defaultOpen,
  children,
}: {
  id: string;
  title: string;
  hint: string;
  defaultOpen: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = React.useState(defaultOpen);
  React.useEffect(() => setOpen(defaultOpen), [defaultOpen]);
  return (
    <section className="border-t border-border">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls={id}
        className="flex w-full items-center justify-between gap-4 rounded-lg py-4 text-left transition-colors hover:bg-overlay/20 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span>
          <span className="block font-display text-xl font-semibold text-foreground">{title}</span>
          <span className="block max-w-prose text-sm text-muted-foreground">{hint}</span>
        </span>
        <svg
          aria-hidden="true"
          className={cn(
            'h-5 w-5 shrink-0 text-muted-foreground transition-transform duration-200 ease-out motion-reduce:transition-none',
            open && 'rotate-180'
          )}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={1.8}
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
        </svg>
      </button>
      <div id={id} hidden={!open} className="space-y-8 pt-2 pb-8">
        {children}
      </div>
    </section>
  );
}

export default function NetworkingPractice({
  showHeader = true,
  className,
}: NetworkingPracticeProps) {
  const state = useNetworkingPractice();
  const written = isWritten(state.currentScenario);
  const writtenIds = React.useMemo(
    () => new Set(state.scenarios.filter(isWritten).map((scenario) => scenario.id)),
    [state.scenarios]
  );
  const lastRep = state.sessions[0];
  const [recording, setRecording] = React.useState(false);
  const practicing = state.timer.isRunning || recording;
  const readyToSave =
    state.draft.trim().length > 0 && state.missingRatings.length === 0 && !practicing;
  const practicedSeconds = repSeconds(state.timer.elapsed, state.recordedSeconds);
  // A finished Five Whys reflection, offered beside the draft. Read only.
  const [reflection, setReflection] = React.useState<ReflectionForReuse | null>(null);
  React.useEffect(() => {
    setReflection(readReflectionForReuse());
  }, []);
  // Reference material opens by default on wide screens and stays folded on
  // phones, where the draft box and timer need to come first.
  const [wide, setWide] = React.useState(false);
  React.useEffect(() => {
    const query = window.matchMedia('(min-width: 1024px)');
    const update = () => setWide(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  const containerClasses = cn('text-foreground', showHeader && 'min-h-screen', className);
  const innerClasses = cn(
    'mx-auto w-full max-w-6xl space-y-10 pb-20',
    // Inside a page, the page's own gutter lines the tool up with the header.
    showHeader ? 'px-4 pt-12' : 'pt-6'
  );

  return (
    <div className={containerClasses}>
      <div className={innerClasses}>
        <NetworkingHeader showHeader={showHeader} />

        {/* Out of the flow while empty, so it leaves no gap above the scenario. */}
        <div aria-live="polite" aria-atomic="true" className="empty:absolute">
          {state.storageNotice ? (
            <div className="rounded-xl border border-border bg-overlay/40 px-4 py-3 text-sm text-foreground">
              {state.storageNotice}
            </div>
          ) : null}
        </div>

        <section>
          <ScenarioPicker
            scenarios={state.scenarios}
            currentScenario={state.currentScenario}
            onScenarioChange={state.handleScenarioChange}
            studentFirst={state.studentLike}
          />
        </section>

        {/* 2. One rep: write, say, rate, save. The last rep's fix comes first. */}
        <RepFlow
          activeStep={state.activeRepStep}
          written={written}
          lastRep={lastRep}
          lastRepWritten={lastRep ? writtenIds.has(lastRep.scenarioId) : false}
        />
        <div className="grid gap-x-10 gap-y-10 md:grid-cols-[1fr_minmax(0,18rem)]">
          <IntroDraft
            draft={state.draft}
            onDraftChange={state.setDraft}
            written={written}
            reflection={reflection}
          />
          <PracticeTimer
            timer={state.timer}
            onStart={state.startTimer}
            onPause={state.pauseTimer}
            onReset={state.resetTimer}
            onLengthChange={state.setTimerLength}
            draftSeconds={written ? 0 : estimateSpokenSeconds(countWords(state.draft))}
            primary={!readyToSave && !recording}
          />
        </div>

        <RepSlips
          sessions={state.sessions}
          current={
            !practicing && practicedSeconds > 0
              ? { seconds: practicedSeconds, title: state.currentScenario?.title ?? '' }
              : null
          }
        />

        <RepRecorder
          label={state.draft.trim().slice(0, 120) || 'Networking intro'}
          onStart={() => {
            setRecording(true);
            state.handleRecordingStart();
          }}
          onStop={(durationMs) => {
            setRecording(false);
            state.handleRecordingStop(durationMs);
          }}
        />

        {/* 3. Reference material, folded on phones */}
        <Disclosure
          id="networking-help"
          title="Help me write it"
          hint="The scenario's shape, honest lines that work with zero experience, warm-ups, and questions to ask."
          defaultOpen={wide}
        >
          <div className="grid gap-x-10 gap-y-8 lg:grid-cols-2">
            <ScenarioBlueprint
              currentScenario={state.currentScenario}
              scenarioSteps={state.scenarioSteps}
            />
            <ConversationIngredients
              currentScenario={state.currentScenario}
              onCopy={state.handleCopy}
              copiedKey={state.copiedKey}
              studentLike={state.studentLike}
              applicationLine={state.fromApplication?.line ?? null}
            />
          </div>
          <div className="grid gap-x-10 gap-y-8 lg:grid-cols-2">
            <RapportWarmups
              rapportSamples={state.rapportSamples}
              scenarioId={state.currentScenario?.id}
              onCopy={state.handleCopy}
              copiedKey={state.copiedKey}
              prepNote={state.currentScenario?.prepNote ?? null}
            />
            <QuestionPrompts
              questionTemplates={state.questionTemplates}
              scenarioId={state.currentScenario?.id}
              onCopy={state.handleCopy}
              copiedKey={state.copiedKey}
            />
          </div>
        </Disclosure>

        <Disclosure
          id="networking-customize"
          title="Customize this scenario"
          hint="Change who you are talking to, where, and what you are asking, or keep a second take of your intro."
          defaultOpen={false}
        >
          <ScenarioEditor
            currentVersion={state.currentVersion}
            onFieldChange={state.handleFieldChange}
          />
          <SavedIntros
            versions={state.versions}
            currentVersionId={state.currentVersionId}
            currentVersion={state.currentVersion}
            onVersionSelect={state.setCurrentVersionId}
            onCreateNewVersion={state.createNewVersion}
            onDeleteCurrentVersion={state.deleteCurrentVersion}
            onFieldChange={state.handleFieldChange}
          />
        </Disclosure>

        <section aria-labelledby="rate-rep-title" className="border-t border-border pt-6">
          <h2 id="rate-rep-title" className="font-display text-2xl font-semibold text-foreground">
            Rate this rep
          </h2>
          <p className="mt-2 max-w-prose text-sm text-muted-foreground">
            Rate it honestly after you say it out loud, 1 to 5 on each. Green means 4 or higher, and
            that is the target. The next step tracks your lowest rating, and it stays on the saved
            rep.
          </p>
          <div className="mt-6 grid gap-x-10 gap-y-6 lg:grid-cols-2">
            <RatingsPanel
              ratings={state.ratings}
              onRatingChange={state.handleRatingChange}
              written={written}
              draft={state.draft}
            />
            <ReflectionPanel
              reflection={state.reflection}
              onReflectionField={state.handleReflectionField}
              onSaveSession={state.saveCurrentSession}
              onResetReview={state.handleResetReview}
              sessionsAtCapacity={state.sessionsAtCapacity}
              repSaveFailed={state.repSaveFailed}
              draftEmpty={state.draft.trim().length === 0}
              missingRatings={state.missingRatings}
              practicing={practicing}
            />
          </div>
        </section>

        <SessionHistory
          sessions={state.sessions}
          onExport={state.exportSessions}
          onClearHistory={state.clearSessionHistory}
          onRemoveSession={state.removeSession}
          isWrittenScenario={(id) => writtenIds.has(id)}
        />
      </div>
    </div>
  );
}
