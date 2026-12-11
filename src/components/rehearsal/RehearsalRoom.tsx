import * as React from 'react';
import { abortable } from '../../lib/abortable';
import {
  type Audience,
  audienceFor,
  detectSkillsFromText,
  getQuestionById,
  optionalQuestionIds,
  packetQuestionLines,
  planRehearsal,
  type RehearsalPlanInput,
  type RehearsalQuestion,
  resolveQuestionText,
  selfCheckFor,
  storiesForQuestion,
  tidyQuestionText,
} from '../../lib/glowup-banks';
import { chosenQuestion } from '../../lib/glowup-banks/rehearsal';
import type { DecodedRole, GlowUpData, KeptAnswer, Story } from '../../lib/glowup-store';
import {
  loadData,
  openRole,
  removeStoredAnswer,
  requirementBullets,
  storeKeptAnswer,
  updateStoredAnswer,
} from '../../lib/glowup-store';
import { loadFeature, reportFeatureFailure, runFeature } from '../../lib/lazy-feature';
import type { HostedModel, ModelState } from '../../lib/models';
import { hiringCondition } from '../../lib/posting/conditions';
import { QUIET_DELETE } from '../../lib/quiet-delete';
import type { RecordedAudio, SpeechRecorder } from '../../lib/speech';
import { recorderMimeType } from '../../lib/speech/capabilities';
import { MAX_CAPTURE_SECONDS, MICROPHONE_OPEN_MS } from '../../lib/speech/recorder';
import { cn, focusWhenReady } from '../../lib/utils';
import { ReadinessPips } from '../interview-glow-up/ReadinessPips';
import { formatBytes } from '../StoragePanel';
import Announcer, { useAnnouncer } from '../shared/Announcer';
import ConfirmButton from '../shared/ConfirmButton';
import SavedRecordings from '../shared/SavedRecordings';
import { Button } from '../ui/button';
import RuledAnswer from './RuledAnswer';
import TakeReview, { type Take } from './TakeReview';

type Phase = 'asking' | 'review' | 'done';

/** The posting's line about work authorization or sponsorship, verbatim, if it has one. */
export function workAuthorizationLine(role: DecodedRole | null): string | null {
  if (!role) return null;
  const lines = [...role.bullets.map((b) => b.text), ...role.rawJdText.split('\n')];
  return (
    lines
      .map((line) => line.trim())
      .find((line) => line && hiringCondition(line)?.kind === 'work-authorization') ?? null
  );
}
type AnswerMode = 'speak' | 'type';

/** Where "Use as a story draft" opens the workspace's story editor on a kept answer. */
export const storyDraftHref = (answerId: string) =>
  `/interview-glow-up/workspace/?draft=${encodeURIComponent(answerId)}`;

/**
 * The questions in a role's packet the visitor can choose to rehearse: the
 * likely-questions list, then the questions attached to packed stories.
 */
export function packetQuestions(roleId: string | null): string[] {
  if (!roleId) return [];
  const data = loadData();
  const packet = data.packets.find((p) => p.roleId === roleId);
  if (!packet) return [];
  const packed = new Set(packet.topStoryIds);
  const attached = data.stories
    .filter((story) => packed.has(story.id))
    .flatMap((story) => story.questionPrompts.map(resolveQuestionText));
  const seen = new Set<string>();
  return [...packetQuestionLines(packet.aiQuestions ?? ''), ...attached].filter((line) => {
    const key = line.trim().toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * The role and application a link asked for: "?role=r1" names a saved role,
 * "?application=a1" a tracked application (and, through it, its role). An id
 * that matches nothing is ignored. Without either, the current role and the
 * application tracking it.
 */
export function roomTarget(
  data: GlowUpData,
  applications: readonly { id: string; roleId: string | null }[],
  search: string
): { role: DecodedRole | null; applicationId: string | null; asked: boolean } {
  const params = new URLSearchParams(search);
  const app = applications.find((a) => a.id === params.get('application'));
  const named =
    data.roles.find((r) => r.id === params.get('role')) ??
    (app?.roleId ? data.roles.find((r) => r.id === app.roleId) : undefined);
  const role =
    named ?? data.roles.find((r) => r.id === data.currentRoleId) ?? data.roles[0] ?? null;
  const applicationId =
    (app && (!app.roleId || app.roleId === role?.id) ? app.id : null) ??
    (role ? (applications.find((a) => a.roleId === role.id)?.id ?? null) : null);
  return { role, applicationId, asked: Boolean(named) };
}

const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

const BIG = 'h-auto min-h-11 max-w-full whitespace-normal py-2';

/**
 * The rehearsal room: one interview question at a time, answered in writing or
 * out loud, then played back and described. It opens on the first question;
 * the rest of the room's choices wait in one disclosure below it. The microphone is only asked
 * for when the visitor presses record, recordings stay in memory unless they
 * choose to keep one, and nothing is sent anywhere.
 */
export default function RehearsalRoom() {
  const [role, setRole] = React.useState<DecodedRole | null>(null);
  // What the session is built from, read once; the questions follow it and
  // the extra questions the visitor adds for this visit.
  const [planBase, setPlanBase] = React.useState<RehearsalPlanInput | null>(null);
  const [extras, setExtras] = React.useState<string[]>([]);
  // Questions from the packet: listed, never asked until the visitor ticks one.
  const [packetLines, setPacketLines] = React.useState<string[]>([]);
  const [picked, setPicked] = React.useState<string[]>([]);
  const questions = React.useMemo<RehearsalQuestion[]>(
    () =>
      planBase
        ? planRehearsal({ ...planBase, extras, chosen: picked.map((q) => chosenQuestion(q)) })
        : [],
    [planBase, extras, picked]
  );
  // Answers kept on this device for this role, and which of this visit's
  // answers were kept, by question number.
  const [keptAnswers, setKeptAnswers] = React.useState<KeptAnswer[]>([]);
  const [keptByIndex, setKeptByIndex] = React.useState<
    Record<number, { id: string; text: string }>
  >({});
  // Every answer given this visit, by question number, so the end of the
  // session can list them and offer to keep them.
  const [sessionTakes, setSessionTakes] = React.useState<Record<number, Take>>({});
  // The tracked application for this role, so a kept recording belongs to it.
  const [applicationId, setApplicationId] = React.useState<string | null>(null);
  const [audience, setAudience] = React.useState<Audience>('student');
  const [requirementCount, setRequirementCount] = React.useState(0);
  // The visitor's saved stories, read once. The room never writes them.
  const [stories, setStories] = React.useState<Story[]>([]);
  const [showStory, setShowStory] = React.useState(false);
  const [phase, setPhase] = React.useState<Phase>('asking');
  const [index, setIndex] = React.useState(0);
  // Unchosen until the first answer; the choice then holds for the visit.
  const [mode, setMode] = React.useState<AnswerMode | null>(null);
  // Whether this question has been read aloud, for the button's wording.
  const [heard, setHeard] = React.useState(false);
  const [canRecord, setCanRecord] = React.useState(false);
  const [voices, setVoices] = React.useState<SpeechSynthesisVoice[]>([]);
  const [voiceURI, setVoiceURI] = React.useState<string | null>(null);
  // Off until the visitor asks: built-in voices vary a lot from device to device.
  const [readAloud, setReadAloud] = React.useState(false);
  const hasVoice = voices.length > 0;
  const [models, setModels] = React.useState<(HostedModel & { state: ModelState })[]>([]);
  const [downloading, setDownloading] = React.useState<{ id: string; fraction: number } | null>(
    null
  );
  const [downloadResult, setDownloadResult] = React.useState<{
    id: string;
    message: string;
  } | null>(null);
  const modelDownload = React.useRef<AbortController | null>(null);
  const voicePreparation = React.useRef<AbortController | null>(null);
  const transcription = React.useRef<AbortController | null>(null);
  const [prepared, setPrepared] = React.useState<Map<string, Blob> | null>(null);
  const [preparing, setPreparing] = React.useState<string | null>(null);
  const [mic, setMic] = React.useState<'idle' | 'opening' | 'recording' | 'stopping'>('idle');
  const recording = mic === 'recording';
  const [level, setLevel] = React.useState(0);
  const [elapsed, setElapsed] = React.useState(0);
  const [typed, setTyped] = React.useState('');
  const [take, setTake] = React.useState<Take | null>(null);
  const [transcribing, setTranscribing] = React.useState(false);
  // The audio that was saved. Tied to one take, so a save that finishes after
  // the visitor has moved on cannot mark the next answer as kept.
  const [keptAudio, setKeptAudio] = React.useState<RecordedAudio | null>(null);
  const kept = Boolean(take?.audio && take.audio === keptAudio);
  // Kept for the visit, not saved: the choice applies to every answer until the page closes.
  const [countDelivery, setCountDelivery] = React.useState(true);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [announcement, announce] = useAnnouncer();
  const recorder = React.useRef<SpeechRecorder | null>(null);
  const microphone = React.useRef<AbortController | null>(null);
  /** Counts recording attempts, so a start that was called off can tell. */
  const startRun = React.useRef(0);
  const startedAt = React.useRef(0);
  const speech = React.useRef<AbortController | null>(null);

  const whisperReady = models.some((m) => m.id === 'whisper-tiny-en' && m.state === 'ready');
  const voicePrepared = Boolean(prepared && questions.every((q) => prepared.has(q.question)));
  const kokoroReady = models.some((m) => m.id === 'kokoro' && m.state === 'ready');

  // Read the role being prepared for and build its questions. Reading only,
  // except that a role named in the address becomes the current one.
  React.useEffect(() => {
    const init = new AbortController();
    const signal = AbortSignal.any([init.signal, AbortSignal.timeout(5_000)]);
    const canRecord = Boolean(recorderMimeType());
    setCanRecord(canRecord);
    if (!canRecord) setMode('type');
    // The role this room is for, once read. Used if the questions fail to load.
    let opened: ReturnType<typeof roomTarget>['role'] | undefined;
    const open = (applications: Parameters<typeof roomTarget>[1]) => {
      const data = loadData();
      const target = roomTarget(data, applications, window.location.search);
      const current = target.role;
      // A link that names a role (from the dashboard, opened in a new tab, say)
      // makes it current, as choosing it would; the workspace then opens on the
      // same job. With no role named, nothing is written.
      if (target.asked && current) openRole(current.id);
      setRole(current);
      setStories(data.stories);
      setPacketLines(packetQuestions(current?.id ?? null));
      setKeptAnswers((data.answers ?? []).filter((a) => a.roleId === (current?.id ?? null)));
      setApplicationId(target.applicationId);
      opened = current;
      return current;
    };
    void (async () => {
      const [
        { likelyQuestions },
        { readProfile },
        { readResumeText },
        { readTrackedApplications },
      ] = await abortable(
        Promise.all([
          import('../../lib/local-ai'),
          import('../../lib/profile'),
          // The cross-tool readers for the resume and tracked applications.
          import('../../lib/bridge/resume'),
          import('../../lib/bridge/roles'),
        ]),
        signal
      );
      signal.throwIfAborted();
      const current = open(readTrackedApplications());
      // The career review decides; without one, years of dated work on the
      // resume keep a long-time worker from being asked about coursework.
      const who = audienceFor(readProfile(), readResumeText());
      // Only real requirements: confirmed lines, or lines sorted as required,
      // preferred, or a duty. Never the header, the address, or the pitch.
      const requirementLines = requirementBullets(current?.bullets ?? []);
      const requirements = requirementLines.map((b) => b.text);
      const result = await likelyQuestions(
        {
          jobTitle: current?.jobTitle || undefined,
          company: current?.company || undefined,
          requirements,
          audience: who,
        },
        { rulesOnly: true }
      );
      signal.throwIfAborted();
      const fromPosting: RehearsalQuestion[] = result.value.questions
        .filter((q) => q.requirement)
        .map((q) => ({
          question: tidyQuestionText(q.question),
          requirement: q.requirement,
          skillIds: q.skillIds ?? [],
          questionId: q.questionId,
          strongAnswer: q.strongAnswer,
          commonMistake: q.commonMistake,
        }));
      const postingSkillIds = new Set(
        requirements.flatMap((line) => detectSkillsFromText(line).map((s) => s.skillId))
      );
      setAudience(who);
      setRequirementCount(requirements.length);
      setPlanBase({
        audience: who,
        fromPosting,
        postingSkillIds,
        requirements: requirementLines.map((b) => ({
          text: b.text,
          skillIds: [
            ...[b.primarySkillId, ...(b.secondarySkillIds ?? [])].filter((id): id is string =>
              Boolean(id)
            ),
            ...detectSkillsFromText(b.text).map((s) => s.skillId),
          ],
        })),
        workAuthorizationLine: workAuthorizationLine(current),
      });
    })().catch((error) => {
      // The question bank could not load (offline, first visit): say so, and
      // still give the room its standing questions.
      reportFeatureFailure(error);
      if (!init.signal.aborted) {
        // The reader itself may be what failed: open the room on the role the
        // address or the workspace names, without the application behind it.
        const current = opened === undefined ? open([]) : opened;
        setPlanBase({
          audience: 'student',
          fromPosting: [],
          postingSkillIds: new Set(),
          workAuthorizationLine: workAuthorizationLine(current),
        });
      }
    });
    void (async () => {
      const { speechCapabilities, rankVoices, loadVoiceChoice } = await abortable(
        import('../../lib/speech'),
        signal
      );
      const capabilities = await speechCapabilities();
      if (signal.aborted) return;
      // The saved local voice wins among the device's English voices.
      const accent = /^en\b/i.test(navigator.language) ? navigator.language : 'en-US';
      const ranked = rankVoices(capabilities.localVoices, accent).slice(0, 8);
      setVoices(ranked);
      const savedVoice = loadVoiceChoice();
      setVoiceURI(
        ranked.find((v) => v.voiceURI === savedVoice)?.voiceURI ?? ranked[0]?.voiceURI ?? null
      );
    })().catch(() => {});
    return () => init.abort();
  }, []);

  const questionsReady = questions.length > 0;
  // The written questions render first. Discovery is optional and retries once.
  React.useEffect(() => {
    if (!questionsReady) return undefined;
    const controller = new AbortController();
    const { signal } = controller;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const discover = async (canRetry: boolean) => {
      try {
        const lib = await abortable(
          import('../../lib/models'),
          AbortSignal.any([signal, AbortSignal.timeout(5_000)])
        );
        if (!lib.hostedModelsSupported().supported) return;
        const catalogue = await lib.hostedModelCatalogue();
        if (signal.aborted) return;
        if (!catalogue.length && canRetry) {
          retry = setTimeout(() => void discover(false), 1_000);
          return;
        }
        const withState = await abortable(
          Promise.all(
            catalogue.map(async (model) => ({ ...model, state: await lib.getModelState(model.id) }))
          ),
          AbortSignal.any([signal, AbortSignal.timeout(5_000)])
        );
        if (!signal.aborted) setModels(withState);
      } catch {
        if (!signal.aborted && canRetry) retry = setTimeout(() => void discover(false), 1_000);
      }
    };
    void discover(true);
    return () => {
      controller.abort();
      clearTimeout(retry);
    };
  }, [questionsReady]);

  React.useEffect(
    () => () => {
      startRun.current += 1;
      microphone.current?.abort();
      recorder.current?.cancel();
      speech.current?.abort();
      modelDownload.current?.abort();
      voicePreparation.current?.abort();
      transcription.current?.abort();
    },
    []
  );

  React.useEffect(() => {
    if (!recording) return undefined;
    const timer = window.setInterval(
      () => setElapsed((performance.now() - startedAt.current) / 1000),
      250
    );
    return () => window.clearInterval(timer);
  }, [recording]);

  const current = questions[index] ?? null;

  // Every answer this visit, as the visitor last left it (corrections included).
  React.useEffect(() => {
    if (take) setSessionTakes((all) => (all[index] === take ? all : { ...all, [index]: take }));
  }, [take, index]);

  /**
   * Keep an answer's words on this device, tied to the role and question.
   * Only on the visitor's press. Returns the kept answer's id, or null.
   */
  const keepText = (at: number): string | null => {
    const answer = at === index && take ? take : sessionTakes[at];
    const question = questions[at];
    const text = answer?.text.trim() ?? '';
    if (!answer || !question || !text) return null;
    const already = keptByIndex[at];
    if (already) {
      if (already.text === text) return already.id;
      // Corrected since it was kept: the kept copy follows the correction.
      if (!updateStoredAnswer(already.id, text)) {
        setNotice('This browser would not keep the change. Copy it somewhere before you leave.');
        return null;
      }
      setKeptByIndex((all) => ({ ...all, [at]: { id: already.id, text } }));
      setKeptAnswers((all) => all.map((a) => (a.id === already.id ? { ...a, text } : a)));
      return already.id;
    }
    const kept = storeKeptAnswer({
      roleId: role?.id ?? null,
      question: question.question,
      ...(question.questionId ? { questionId: question.questionId } : {}),
      requirement: question.requirement,
      skillIds: question.skillIds,
      text,
      mode: answer.audio ? 'spoken' : 'typed',
    });
    if (!kept) {
      setNotice('This browser would not keep the answer. Copy it somewhere before you leave.');
      return null;
    }
    setKeptByIndex((all) => ({ ...all, [at]: { id: kept.id, text } }));
    setKeptAnswers((all) => [...all, kept]);
    announce('Answer kept on this device.');
    return kept.id;
  };

  const draftStoryFrom = (at: number) => {
    const id = keepText(at);
    if (id) window.location.assign(storyDraftHref(id));
  };

  const forget = (answerId: string) => {
    if (!removeStoredAnswer(answerId)) {
      setNotice('This browser would not delete the answer. Try again.');
      return;
    }
    setKeptAnswers((all) => all.filter((a) => a.id !== answerId));
    setKeptByIndex((all) =>
      Object.fromEntries(Object.entries(all).filter(([, kept]) => kept.id !== answerId))
    );
  };
  const storyMatch = React.useMemo(
    () => (current ? (storiesForQuestion(current, stories, 1)[0] ?? null) : null),
    [current, stories]
  );

  const speak = React.useCallback(
    async (text: string) => {
      speech.current?.abort();
      const controller = new AbortController();
      speech.current = controller;
      try {
        const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(30_000)]);
        const lib = await abortable(import('../../lib/speech'), signal);
        const clip = prepared?.get(text);
        if (clip) await lib.playAudio(clip, { signal });
        else
          await lib.speakBuiltIn(text, {
            signal,
            voiceURI: voiceURI ?? undefined,
          });
      } catch {
        /* no local voice, or stopped: the question is on screen either way */
      }
    },
    [prepared, voiceURI]
  );

  const ask = React.useCallback(
    (next: number) => {
      transcription.current?.abort();
      transcription.current = null;
      setTranscribing(false);
      speech.current?.abort();
      setIndex(next);
      setTake(null);
      setTyped('');
      setKeptAudio(null);
      setElapsed(0);
      setNotice(null);
      setShowStory(false);
      setPhase('asking');
      // The button pressed is gone; the question that replaced it takes focus.
      focusWhenReady('rehearsal-question');
      announce(`Question ${next + 1} of ${questions.length}.`);
      const text = questions[next]?.question;
      const read = Boolean(text && readAloud && (hasVoice || prepared?.has(text)));
      setHeard(read);
      if (text && read) void speak(text);
    },
    [questions, readAloud, hasVoice, prepared, speak, announce]
  );

  const download = async (id: HostedModel['id']) => {
    if (modelDownload.current) return;
    const controller = new AbortController();
    modelDownload.current = controller;
    setDownloadResult(null);
    setDownloading({ id, fraction: 0 });
    try {
      const { downloadModel } = await abortable(
        import('../../lib/models'),
        AbortSignal.any([controller.signal, AbortSignal.timeout(5_000)])
      );
      await downloadModel(id, {
        signal: controller.signal,
        onProgress: ({ loaded, total }) => setDownloading({ id, fraction: loaded / total }),
      });
      setModels((models) =>
        models.map((model) => (model.id === id ? { ...model, state: 'ready' } : model))
      );
      setDownloadResult({ id, message: 'Download ready.' });
    } catch {
      setDownloadResult({
        id,
        message: controller.signal.aborted ? 'Download cancelled.' : 'Download failed. Try again.',
      });
    } finally {
      modelDownload.current = null;
      setDownloading(null);
    }
  };

  const prepareVoice = async () => {
    if (voicePreparation.current) return;
    const controller = new AbortController();
    voicePreparation.current = controller;
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(120_000)]);
    setPreparing('Preparing the spoken questions.');
    try {
      const { prepareSpokenQuestions } = await abortable(import('../../lib/speech'), signal);
      const clips = await abortable(
        prepareSpokenQuestions(
          questions.map((q) => q.question),
          {
            signal,
            onProgress: (progress) =>
              setPreparing(`Preparing question ${progress.completed + 1} of ${progress.total}.`),
          }
        ),
        signal
      );
      signal.throwIfAborted();
      setPrepared(clips);
    } catch {
      if (!controller.signal.aborted)
        setNotice('Could not prepare the voice. You can carry on with the questions on screen.');
    } finally {
      voicePreparation.current = null;
      setPreparing(null);
    }
  };

  const cancelRecording = () => {
    startRun.current += 1;
    microphone.current?.abort();
    microphone.current = null;
    recorder.current?.cancel();
    recorder.current = null;
    setMic('idle');
  };

  const startRecording = async () => {
    if (microphone.current || recorder.current) return;
    const controller = new AbortController();
    microphone.current = controller;
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(MICROPHONE_OPEN_MS)]);
    speech.current?.abort();
    setMic('opening');
    setNotice(null);
    try {
      const { createRecorder } = await abortable(import('../../lib/speech'), signal);
      signal.throwIfAborted();
      const created = createRecorder({ onLevel: setLevel });
      recorder.current = created;
      await abortable(created.start(signal), signal);
      signal.throwIfAborted();
      startedAt.current = performance.now();
      setElapsed(0);
      setMic('recording');
    } catch (error) {
      if (controller.signal.aborted) return;
      const reason = (error as { reason?: string } | null)?.reason;
      setNotice(
        signal.aborted
          ? 'The microphone took too long to open. You can type your answer.'
          : reason === 'permission-denied'
            ? 'The microphone was not allowed. You can allow it in the browser, or type your answer.'
            : reason === 'no-device'
              ? 'No microphone was found. You can type your answer instead.'
              : 'Recording could not start. You can type your answer instead.'
      );
      recorder.current?.cancel();
      recorder.current = null;
      setMic('idle');
      setMode('type');
    } finally {
      if (microphone.current === controller) microphone.current = null;
    }
  };

  const typeInstead = () => {
    cancelRecording();
    setMode('type');
    focusWhenReady('rehearsal-answer');
  };

  const recordInstead = () => {
    setMode('speak');
    void startRecording();
  };

  const finishWith = async (audio: RecordedAudio | null, text: string, seconds: number) => {
    if (!current) return;
    const next: Take = {
      question: current.question,
      audio,
      text,
      segments: [],
      durationSeconds: seconds,
    };
    setTake(next);
    // A new answer to the same question is not the one that was kept.
    setKeptByIndex((all) => {
      if (!(index in all)) return all;
      const { [index]: _dropped, ...rest } = all;
      return rest;
    });
    setPhase('review');
    focusWhenReady('rehearsal-review-heading');
    announce(`Review. Question ${index + 1} of ${questions.length}.`);
    if (!audio || !whisperReady) return;
    const controller = new AbortController();
    transcription.current = controller;
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(60_000)]);
    setTranscribing(true);
    try {
      const { transcribe } = await abortable(import('../../lib/speech'), signal);
      const transcript = await abortable(transcribe(audio.blob, { signal }), signal);
      signal.throwIfAborted();
      // Only an untouched answer is filled in. If the visitor has started
      // writing or correcting it while this ran, their words stay.
      setTake((existing) =>
        existing && existing.audio === audio && !existing.text.trim()
          ? { ...existing, text: transcript.text, segments: transcript.segments }
          : existing
      );
    } catch {
      if (transcription.current === controller && !controller.signal.aborted)
        setNotice(
          'Could not write the transcript. You can play the recording or type your answer.'
        );
    } finally {
      if (transcription.current === controller) {
        transcription.current = null;
        setTranscribing(false);
      }
    }
  };

  const stopRecording = async () => {
    const stopped = recorder.current;
    if (!stopped || microphone.current) return;
    const run = startRun.current;
    // A stop must finish before another press can open a recorder.
    const stop = new AbortController();
    microphone.current = stop;
    setMic('stopping');
    setLevel(0);
    try {
      const audio = await stopped.stop();
      if (run !== startRun.current) return;
      void finishWith(audio, '', audio.durationMs / 1000);
    } catch {
      if (run === startRun.current) setNotice('Could not finish the recording. Try again or type.');
    } finally {
      if (run === startRun.current) {
        recorder.current = null;
        microphone.current = null;
        setMic('idle');
      }
    }
  };

  const stopAtLimit = React.useEffectEvent(() => void stopRecording());
  React.useEffect(() => {
    if (!recording) return undefined;
    const timer = window.setTimeout(() => stopAtLimit(), MAX_CAPTURE_SECONDS * 1000);
    return () => window.clearTimeout(timer);
  }, [recording]);

  const startTyping = () => {
    startedAt.current = performance.now();
  };

  const keep = async () => {
    if (!take?.audio) return;
    const saving = take.audio;
    const { saveRecording } = await loadFeature(import('../../lib/local-db'));
    const result = await saveRecording({
      tool: 'interview-glow-up',
      question: take.question,
      durationMs: Math.round(take.durationSeconds * 1000),
      audio: take.audio.blob,
      mimeType: take.audio.mimeType,
      transcript: take.text,
      // The tracked application for this role, so its recordings can be told apart.
      applicationId,
    });
    if (result.ok) setKeptAudio(saving);
    else setNotice(result.message);
  };

  /** Move on without answering. Nothing is counted for a skipped question. */
  const skip = () => {
    // Call off a microphone that is still being opened, keeping the answer mode.
    cancelRecording();
    if (index + 1 < questions.length) {
      ask(index + 1);
      return;
    }
    setPhase('done');
    focusWhenReady('rehearsal-done-heading');
  };

  if (!questions.length) {
    return <p className="text-sm text-muted-foreground">Setting up the room.</p>;
  }

  if (phase === 'done') {
    const answeredAt = Object.keys(sessionTakes)
      .map(Number)
      .filter((at) => at < questions.length)
      .sort((a, b) => a - b);
    return (
      <div className="max-w-2xl space-y-6">
        <div className="space-y-2">
          <h2
            id="rehearsal-done-heading"
            tabIndex={-1}
            className="text-2xl font-semibold focus-visible:outline-hidden"
          >
            That was the last question
          </h2>
          <p
            className="text-sm leading-relaxed text-muted-foreground"
            data-testid="rehearsal-summary"
          >
            {answeredAt.length === 0
              ? `You skipped all ${questions.length} questions this time.`
              : `You answered ${answeredAt.length} of ${questions.length} questions.`}
          </p>
        </div>
        {answeredAt.length > 0 && (
          <section aria-labelledby="session-answers-title" className="space-y-3">
            <h3 id="session-answers-title" className="text-lg font-semibold">
              Your answers from this session
            </h3>
            <p className="text-xs leading-relaxed text-muted-foreground">
              They are gone when you leave this page, unless you keep them. A kept answer stays on
              this device, and you can turn it into a story.
            </p>
            <ul className="divide-y divide-border/30 border-y border-border/40">
              {answeredAt.map((at) => {
                const answer = sessionTakes[at];
                const question = questions[at];
                const hasText = Boolean(answer.text.trim());
                const keptEntry = keptByIndex[at];
                const keptId = keptEntry && keptEntry.text === answer.text.trim();
                return (
                  <li key={at} className="space-y-2 py-3" data-testid="session-answer">
                    <p className="text-sm font-medium text-foreground">{question.question}</p>
                    {hasText ? (
                      <p className="line-clamp-3 text-sm text-muted-foreground">{answer.text}</p>
                    ) : (
                      <p className="text-sm text-muted-foreground">
                        A recording with no words written down.
                      </p>
                    )}
                    {hasText && (
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={Boolean(keptId)}
                          onClick={() => keepText(at)}
                        >
                          {keptId ? 'Kept on this device' : 'Keep this answer'}
                          <span className="sr-only">: {question.question}</span>
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => draftStoryFrom(at)}
                        >
                          Use as a story draft<span className="sr-only">: {question.question}</span>
                        </Button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            onClick={() => {
              setSessionTakes({});
              setKeptByIndex({});
              ask(0);
            }}
          >
            Go again
          </Button>
          <Button asChild variant="outline">
            <a href="/interview-glow-up/workspace/?tab=stories">Work on your stories</a>
          </Button>
        </div>
        <p role="status" className="min-h-5 text-sm text-foreground">
          {notice}
        </p>
        <Announcer message={announcement} />
      </div>
    );
  }

  if (phase === 'review' && take) {
    return (
      <div className="space-y-4" data-guide-review={index}>
        <p className="font-mono text-xs tabular-nums text-muted-foreground">
          Question {index + 1} of {questions.length}
        </p>
        <TakeReview
          take={take}
          transcribing={transcribing}
          canTranscribe={whisperReady}
          onStopTranscribing={() => transcription.current?.abort()}
          onTextChange={(text) => setTake({ ...take, text })}
          onKeep={take.audio ? () => runFeature(keep) : null}
          kept={kept}
          onKeepText={() => keepText(index)}
          textKept={keptByIndex[index]?.text === take.text.trim()}
          onUseAsStory={() => draftStoryFrom(index)}
          checklist={selfCheckFor(current)}
          noteContext={{
            company: role?.company,
            jobTitle: role?.jobTitle,
            askAboutJob: Boolean(
              current?.questionId && getQuestionById(current.questionId)?.category === 'general'
            ),
            terms:
              current?.questionId === 'q-work-authorization' ||
              current?.questionId === 'q-salary-expectations' ||
              current?.questionId === 'q-availability',
          }}
          countDelivery={countDelivery}
          onCountDeliveryChange={setCountDelivery}
          notes={
            current?.strongAnswer || current?.commonMistake
              ? { strongAnswer: current.strongAnswer, commonMistake: current.commonMistake }
              : undefined
          }
          onRetry={() => ask(index)}
          onNext={() => {
            if (index + 1 < questions.length) {
              ask(index + 1);
              return;
            }
            transcription.current?.abort();
            transcription.current = null;
            setTranscribing(false);
            setPhase('done');
            focusWhenReady('rehearsal-done-heading');
          }}
          isLast={index + 1 >= questions.length}
        />
        <p role="status" className="min-h-5 text-sm text-foreground">
          {notice}
        </p>
        <Announcer message={announcement} />
      </div>
    );
  }

  // The questions can change only before the first one is answered or passed,
  // so an answer never ends up under a different question.
  const fresh = index === 0 && Object.keys(sessionTakes).length === 0;
  const forRole = role
    ? `for ${role.jobTitle || 'your role'}${role.company ? ` at ${role.company}` : ''}`
    : '';
  const answerable = /[\p{L}\p{N}]/u.test(typed);
  const canHear = Boolean(readAloud && current && (hasVoice || prepared?.has(current.question)));

  return (
    <div className="max-w-3xl space-y-8">
      <div className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <p className="font-mono text-xs tabular-nums text-muted-foreground">
            Question {index + 1} of {questions.length}
          </p>
          <p className="min-w-0 text-xs wrap-anywhere text-muted-foreground">
            {role ? `Questions ${forRole}` : 'Common first-interview questions'}
          </p>
        </div>
        <h2
          id="rehearsal-question"
          tabIndex={-1}
          className="text-balance font-display text-3xl font-semibold leading-tight focus-visible:outline-hidden sm:text-4xl"
          data-testid="rehearsal-question"
        >
          {current?.question}
        </h2>
        {current?.requirement && (
          <p className="text-sm leading-relaxed text-muted-foreground">
            <span className="text-love">From the posting: </span>
            <mark className="rounded-[3px] bg-love/15 px-0.5 text-foreground">
              {current.requirement}
            </mark>
          </p>
        )}
        {storyMatch && (
          <div className="space-y-1 text-sm" data-testid="rehearsal-story">
            <p className="text-muted-foreground">
              You have a story that fits:{' '}
              <span className="font-medium text-foreground">
                {storyMatch.story.trigger || 'Untitled story'}
              </span>
            </p>
            <div className="flex flex-wrap items-center gap-x-3">
              <ReadinessPips story={storyMatch.story} />
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="min-h-11"
                aria-expanded={showStory}
                onClick={() => setShowStory((open) => !open)}
              >
                {showStory ? 'Hide my story' : 'Show my story'}
              </Button>
            </div>
            {showStory && (
              <p className="leading-relaxed text-foreground">
                {storyMatch.story.hook || storyMatch.story.play}
              </p>
            )}
          </div>
        )}
        {/* Only offered once the visitor asked for questions to be read aloud. */}
        {canHear && current && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              setHeard(true);
              void speak(current.question);
            }}
          >
            {heard ? 'Hear it again' : 'Hear the question'}
          </Button>
        )}
      </div>

      <div className="space-y-4" data-guide="rehearsal-start" data-guide-path={mode ?? undefined}>
        {mode === null && (
          <div className="flex flex-wrap gap-3">
            <Button
              type="button"
              size="lg"
              className={BIG}
              onClick={() => {
                setMode('type');
                focusWhenReady('rehearsal-answer');
              }}
            >
              Write answer
            </Button>
            <Button
              type="button"
              size="lg"
              variant="outline"
              className={BIG}
              onClick={recordInstead}
            >
              Record my answer
            </Button>
          </div>
        )}
        {mode === 'speak' && (
          <>
            <div className="flex flex-wrap items-center gap-4">
              {recording ? (
                <Button type="button" size="lg" className={BIG} onClick={stopRecording}>
                  Stop and review
                </Button>
              ) : (
                <Button
                  type="button"
                  size="lg"
                  className={BIG}
                  variant={mic === 'idle' ? 'default' : 'outline'}
                  onClick={startRecording}
                  disabled={mic !== 'idle'}
                >
                  {mic === 'opening'
                    ? 'Opening microphone'
                    : mic === 'stopping'
                      ? 'Finishing recording'
                      : 'Record my answer'}
                </Button>
              )}
              <span className="font-mono text-2xl tabular-nums text-foreground" aria-live="off">
                {clock(elapsed)}
              </span>
              {recording && (
                <span
                  className="h-2 w-28 overflow-hidden rounded-full bg-foreground/10"
                  role="img"
                  aria-label="Microphone level"
                >
                  <span
                    className="block h-full origin-left rounded-full bg-love transition-transform duration-100 motion-reduce:transition-none"
                    style={{ transform: `scaleX(${Math.min(1, level * 1.4)})` }}
                  />
                </span>
              )}
            </div>
            <p className="sr-only" role="status">
              {mic === 'opening'
                ? 'Opening microphone.'
                : mic === 'stopping'
                  ? 'Finishing recording.'
                  : recording
                    ? 'Recording.'
                    : ''}
            </p>
            {!recording && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="min-h-11"
                onClick={typeInstead}
              >
                Type this answer instead
              </Button>
            )}
          </>
        )}
        {mode === 'type' && (
          <div className="space-y-3">
            <RuledAnswer
              id="rehearsal-answer"
              label="Your answer"
              value={typed}
              onFocus={() => {
                if (!typed) startTyping();
              }}
              onChange={setTyped}
              placeholder="Write it the way you would say it."
            />
            <div className="flex flex-wrap items-center gap-3">
              <Button
                type="button"
                size="lg"
                className={BIG}
                variant={answerable ? 'default' : 'outline'}
                disabled={!answerable}
                aria-describedby="typed-answer-needs"
                onClick={() =>
                  finishWith(
                    null,
                    typed,
                    Math.max(0, (performance.now() - startedAt.current) / 1000)
                  )
                }
              >
                Review my answer
              </Button>
              {/* Not offered over typed words, which a recording would replace. */}
              {canRecord && !typed.trim() && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="min-h-11"
                  onClick={recordInstead}
                >
                  Record my answer instead
                </Button>
              )}
            </div>
            {!answerable && (
              <p id="typed-answer-needs" className="text-sm text-muted-foreground">
                {typed.trim()
                  ? 'Write your answer in words to review it.'
                  : 'Write an answer to review it. One sentence is enough to start.'}
              </p>
            )}
          </div>
        )}
        <p className="text-xs leading-relaxed text-muted-foreground">
          {!canRecord
            ? 'This browser cannot record audio, so answers are written here.'
            : `The browser asks for the microphone when you press record. Recording stops after ${MAX_CAPTURE_SECONDS / 60} minutes. Recordings stay in this tab unless you keep one, and none is ever sent anywhere.`}
        </p>
      </div>

      <div>
        <p role="status" className="text-sm text-foreground not-empty:mb-2">
          {notice}
        </p>
        {!recording && (
          <Button type="button" size="sm" variant="ghost" className="-ml-3 min-h-11" onClick={skip}>
            {index + 1 < questions.length ? 'Skip to the next question' : 'Skip and finish'}
          </Button>
        )}
      </div>

      {/* Out of the way while the microphone is on, so nothing plays into the take. */}
      <details
        className="group border-y border-border/40"
        data-testid="rehearsal-setup"
        hidden={mic !== 'idle'}
      >
        <summary className="flex min-h-12 cursor-pointer flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring">
          <span className="inline-flex items-center gap-2 text-sm font-medium text-foreground">
            <svg
              aria-hidden="true"
              viewBox="0 0 16 16"
              className="size-4 shrink-0 text-love transition-transform duration-200 ease-out group-open:rotate-90 motion-reduce:transition-none"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
            >
              <path d="m6 3.5 4.5 4.5L6 12.5" />
            </svg>
            Questions, voice and saved answers
          </span>
          <span className="text-xs text-muted-foreground">
            {downloading
              ? `Downloading ${Math.round(downloading.fraction * 100)} percent`
              : keptAnswers.length > 0
                ? `${keptAnswers.length} ${keptAnswers.length === 1 ? 'answer' : 'answers'} kept`
                : ''}
          </span>
        </summary>
        <div className="space-y-8 pb-8 pt-4">
          <div className="space-y-2">
            <h3 className="font-display text-lg font-semibold">
              {questions.length} questions {forRole}
            </h3>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {!role
                ? 'These are common first-interview questions. Decode a posting on the Application Desk and the room will ask about that job instead.'
                : requirementCount > 0
                  ? 'Most of these come from what the posting asks for, and each of those shows the requirement it is testing.'
                  : 'None of the lines in this posting is sorted as a requirement yet, so these are common questions. Parse the posting again in the workspace and the room will ask about its requirements.'}
            </p>
            {audience === 'career-changer' && (
              <p className="text-sm leading-relaxed text-muted-foreground">
                You said you are changing careers, so the room also asks why you are changing
                fields, about leaving your last job, and about the time since.
              </p>
            )}
            {!fresh && (
              <p className="text-sm leading-relaxed text-muted-foreground">
                The list of questions can be changed when you start the next run.
              </p>
            )}
          </div>
          {fresh && (
            <>
              <fieldset
                className="mx-0 min-w-0 space-y-1 border-0 p-0"
                data-guide="rehearsal-extras"
              >
                <legend className="font-display text-lg font-semibold">
                  Other questions that often come up
                </legend>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Add any that could be asked of you: a change of field, a gap, the terms of the
                  job.
                </p>
                {optionalQuestionIds(audience).map((id) => {
                  const question = getQuestionById(id);
                  if (!question) return null;
                  const fromPosting =
                    id === 'q-work-authorization' && planBase?.workAuthorizationLine;
                  return (
                    <label
                      key={id}
                      className="flex min-h-11 cursor-pointer items-center gap-3 py-1 text-sm sm:min-h-8"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(fromPosting) || extras.includes(id)}
                        disabled={Boolean(fromPosting)}
                        onChange={(event) =>
                          setExtras((current) =>
                            event.target.checked
                              ? [...current, id]
                              : current.filter((value) => value !== id)
                          )
                        }
                        className="h-4 w-4 shrink-0 accent-love"
                      />
                      <span>
                        {question.text}
                        {fromPosting && (
                          <span className="block text-xs text-muted-foreground">
                            Included, because the posting mentions work authorization.
                          </span>
                        )}
                      </span>
                    </label>
                  );
                })}
              </fieldset>
              {packetLines.length > 0 && (
                <fieldset
                  className="mx-0 min-w-0 space-y-1 border-0 p-0"
                  data-testid="rehearsal-packet-questions"
                >
                  <legend className="font-display text-lg font-semibold">From your packet</legend>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    The likely questions you saved in Pack the proof, and the questions attached to
                    your packed stories. Tick the ones to ask first.
                  </p>
                  {packetLines.map((line) => (
                    <label
                      key={line}
                      className="flex min-h-11 cursor-pointer items-center gap-3 py-1 text-sm sm:min-h-8"
                    >
                      <input
                        type="checkbox"
                        checked={picked.includes(line)}
                        onChange={(event) =>
                          setPicked((current) =>
                            event.target.checked
                              ? [...current, line]
                              : current.filter((value) => value !== line)
                          )
                        }
                        className="h-4 w-4 shrink-0 accent-love"
                      />
                      <span className="min-w-0 wrap-anywhere">{line}</span>
                    </label>
                  ))}
                </fieldset>
              )}
            </>
          )}
          {hasVoice || prepared?.size ? (
            <div className="space-y-3">
              <label className="flex min-h-11 cursor-pointer items-center gap-3 py-1 text-sm sm:min-h-8">
                <input
                  type="checkbox"
                  checked={readAloud}
                  onChange={(event) => setReadAloud(event.target.checked)}
                  className="h-4 w-4 shrink-0 accent-love"
                />
                <span>
                  Read each question aloud
                  <span className="block text-xs text-muted-foreground">
                    {prepared?.size
                      ? 'Uses the questions you prepared on this device.'
                      : 'Uses a voice already on this device.'}
                  </span>
                </span>
              </label>
              {readAloud && hasVoice && (
                <div className="flex flex-wrap items-end gap-2">
                  <label className="min-w-0 space-y-1">
                    <span className="block text-sm text-muted-foreground">Voice</span>
                    <select
                      value={voiceURI ?? ''}
                      onChange={(event) => {
                        setVoiceURI(event.target.value);
                        void loadFeature(import('../../lib/speech'))
                          .then(({ saveVoiceChoice }) => saveVoiceChoice(event.target.value))
                          .catch(reportFeatureFailure);
                      }}
                      className="h-11 max-w-full rounded-lg border border-border bg-transparent sm:h-9 px-2 text-sm text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {voices.map((voice) => (
                        <option key={voice.voiceURI} value={voice.voiceURI}>
                          {voice.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => speak('Tell me about a time you solved a problem.')}
                  >
                    Hear a sample
                  </Button>
                </div>
              )}
            </div>
          ) : null}
          {models.length > 0 && (
            <section
              aria-labelledby="extras-title"
              className="space-y-3 border-t border-border/40 pt-6"
            >
              <h3 id="extras-title" className="text-lg font-semibold">
                Optional downloads
              </h3>
              <p className="text-sm leading-relaxed text-muted-foreground">
                These run entirely on this device and are downloaded from this site only when you
                ask. You can delete them from the dashboard.
              </p>
              <ul className="divide-y divide-border/30 border-y border-border/40">
                {models.map((model) => (
                  <li
                    key={model.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3"
                  >
                    <div className="min-w-0 flex-1 basis-40">
                      <p className="text-sm font-medium text-foreground">
                        {model.purpose === 'transcription'
                          ? 'A written transcript of what you say'
                          : 'A more natural interviewer voice'}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {model.displayName}, {formatBytes(model.downloadBytes)}
                      </p>
                    </div>
                    {model.state === 'ready' ? (
                      model.id === 'kokoro' && !voicePrepared ? (
                        <div className="flex flex-wrap gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={prepareVoice}
                            disabled={Boolean(preparing)}
                          >
                            {preparing ? 'Preparing' : 'Prepare the questions'}
                          </Button>
                          {preparing && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => voicePreparation.current?.abort()}
                            >
                              Stop
                            </Button>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs font-medium text-foam">Ready</span>
                      )
                    ) : (
                      // One button for both, so focus stays on it from Download to Cancel and back.
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="min-h-11 sm:min-h-8"
                        disabled={Boolean(downloading) && downloading?.id !== model.id}
                        onClick={(event) => {
                          if (downloading?.id !== model.id) void download(model.id);
                          // The second click of a double click is not a change of mind.
                          else if (event.detail < 2) modelDownload.current?.abort();
                        }}
                      >
                        {downloading?.id === model.id
                          ? 'Cancel'
                          : `Download ${formatBytes(model.downloadBytes)}`}
                      </Button>
                    )}
                    <p
                      role="status"
                      className="w-full text-xs tabular-nums text-muted-foreground empty:absolute"
                    >
                      {downloading?.id === model.id
                        ? `Downloading ${Math.round(downloading.fraction * 100)} percent`
                        : downloadResult?.id === model.id
                          ? downloadResult.message
                          : ''}
                    </p>
                    {downloading?.id === model.id && (
                      <span
                        aria-hidden="true"
                        className="-mt-1 h-1 w-full overflow-hidden rounded-full bg-foreground/10"
                      >
                        <span
                          className="block h-full origin-left bg-love transition-transform duration-200 ease-out motion-reduce:transition-none"
                          style={{ transform: `scaleX(${downloading.fraction})` }}
                        />
                      </span>
                    )}
                  </li>
                ))}
              </ul>
              {kokoroReady && !voicePrepared && !preparing && (
                <p className="text-xs text-muted-foreground">
                  The natural voice takes a while to speak, so the questions are prepared before you
                  start.
                </p>
              )}
              <p role="status" className="min-h-4 text-xs text-muted-foreground">
                {preparing}
              </p>
            </section>
          )}
          {keptAnswers.length > 0 && (
            <section
              aria-labelledby="kept-answers-title"
              className="space-y-3"
              data-testid="kept-answers"
            >
              <h3 id="kept-answers-title" className="text-lg font-semibold">
                Answers you kept
              </h3>
              <ul className="divide-y divide-border/30 border-y border-border/40">
                {keptAnswers.map((answer) => {
                  const short =
                    answer.question.length > 60
                      ? `${answer.question.slice(0, 57).trimEnd()}...`
                      : answer.question;
                  return (
                    <li key={answer.id} className="space-y-2 py-3">
                      <p className="text-sm font-medium text-foreground">{answer.question}</p>
                      <p className="line-clamp-3 text-sm text-muted-foreground">{answer.text}</p>
                      <div className="flex flex-wrap items-center gap-2">
                        <Button asChild size="sm" variant="outline">
                          <a href={storyDraftHref(answer.id)}>
                            Use as a story draft<span className="sr-only">: {short}</span>
                          </a>
                        </Button>
                        <ConfirmButton
                          confirmLabel="Delete this answer?"
                          onConfirm={() => forget(answer.id)}
                          className={cn('min-h-11 px-3 py-1.5 text-xs sm:min-h-8', QUIET_DELETE)}
                        >
                          Delete<span className="sr-only">: {short}</span>
                        </ConfirmButton>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
          {/* With a tracked application in view, only its own recordings. */}
          <SavedRecordings tool="interview-glow-up" applicationId={applicationId ?? undefined} />
        </div>
      </details>
      <Announcer message={announcement} />
    </div>
  );
}
