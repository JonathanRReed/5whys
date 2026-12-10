import * as React from 'react';
import { startPath } from '../lib/path';
import { PLATES, type PlateId, plateForPath, plateTag } from '../lib/plates';
import {
  clearProfile,
  FOCUS_LABELS,
  isFocus,
  isStageAnswer,
  profileSaved,
  readProfile,
  STAGE_LABELS,
  stageAnswer,
  writeProfile,
} from '../lib/profile';
import { cn } from '../lib/utils';
import ConfirmButton from './shared/ConfirmButton';
import PathCard from './shared/PathCard';
import { Button } from './ui/button';

/**
 * A second activation this soon after the question changed is the second tap
 * of a double tap (or a tremor), not a new answer, so it is ignored.
 */
const DOUBLE_TAP_MS = 400;

interface Step {
  question: string;
  subtitle: string;
  options: { label: string; value: string }[];
}

const STEPS: Step[] = [
  {
    question: 'Where are you in your career?',
    subtitle: 'This changes which tool you should start with.',
    options: [
      { label: 'Student', value: 'student' },
      { label: 'High school or first job', value: 'first-job' },
      { label: 'Early career', value: 'early' },
      { label: 'Mid-level', value: 'mid' },
      { label: 'Senior or lead at work', value: 'senior' },
      { label: 'Transitioning', value: 'transition' },
    ],
  },
  {
    question: 'What is your biggest challenge right now?',
    subtitle: 'Your answer picks the starting point.',
    options: [
      { label: 'Unclear direction', value: 'direction' },
      { label: 'I found a job I want to apply for', value: 'applying' },
      { label: 'Resume needs work', value: 'resume' },
      { label: 'I do not have much to show yet', value: 'starting' },
      { label: 'Interview prep', value: 'interview' },
      { label: 'Networking anxiety', value: 'networking' },
      { label: 'I have an offer to answer', value: 'offer' },
    ],
  },
];

interface Recommendation {
  title: string;
  description: string;
  url: string;
  steps: string[];
  /** Two plain facts about what the visitor brings and takes away. */
  stats: { label: string; value: string }[];
}

// The recommendation is a matrix: the challenge picks the tool, and the career
// stage changes what you should do inside it. No AI involved, just a lookup.
function getRecommendation(level: string, challenge: string): Recommendation {
  const student = level === 'student' || level === 'first-job';
  const exploring = student || level === 'early';

  if (challenge === 'direction') {
    if (exploring) {
      return {
        title: 'Start with the Five Whys, on the Interest Path',
        description: student
          ? "You don't need a target job title yet. Follow something that already holds your attention until a real direction shows up."
          : 'Before tweaking the job you have, check what pulls you in. The Interest Path helps you trace that.',
        url: '/career/?guide=1',
        steps: [
          'Pick the Interest Path and type something you keep coming back to.',
          'Answer the five "why" prompts to see what sits underneath it.',
          'Save a snapshot so you can compare it against roles later.',
        ],
        stats: [
          { label: 'You answer', value: 'Five questions, in order' },
          { label: 'You leave with', value: 'A statement and a next step' },
        ],
      };
    }
    return {
      title: 'Start with the Five Whys',
      description:
        level === 'transition'
          ? 'Test whether your reason for switching fields holds up through five rounds of "why" before you rebuild everything around it.'
          : level === 'senior'
            ? 'Pin down what the next move is for. Five rounds of "why" tell a real reason apart from a restless week.'
            : 'Figure out what you want out of your next move before polishing anything else.',
      url: '/career/?guide=1',
      steps: [
        'Answer the five "why" prompts to get past your first surface answer.',
        'Read the statement it puts together from your own words.',
        'Save a snapshot so you can come back to it on the dashboard.',
      ],
      stats: [
        { label: 'You answer', value: 'Five questions, in order' },
        { label: 'You leave with', value: 'A statement and a next step' },
      ],
    };
  }
  if (challenge === 'starting') {
    return {
      title: 'Start a resume from nothing',
      description:
        "You don't need an old resume to make one. Answer a few quick questions about school, a job, or things you do outside class to get your first lines. Babysitting, sports, caring for family, and volunteering all count.",
      url: '/resume-game/?start=blank&guide=1',
      steps: [
        'Open the Resume Game on the start-from-nothing form.',
        'Fill in where you study, one job or activity, and what you did there in plain words.',
        'When you find a job posting, bring it to the Application Desk to fit your lines to it.',
      ],
      stats: [
        { label: 'You need', value: 'Nothing written yet' },
        { label: 'You leave with', value: 'Your first resume lines' },
      ],
    };
  }
  if (challenge === 'applying') {
    return {
      title: 'Take the posting to the Application Desk',
      description: exploring
        ? "You don't need a finished resume first. Paste the posting and see what it asks for and where you stand."
        : level === 'transition'
          ? 'Paste the posting and see which requirements your past work already covers, whether you use the same wording or not.'
          : 'Paste the posting once and work through the whole thing: what it asks for, where you stand, your resume, and a cover letter.',
      url: '/application/?guide=1',
      steps: [
        'Name the role and paste the whole posting.',
        'Check what it asks for and mark where you stand on each item.',
        exploring
          ? 'Turn one experience, like a class project or part-time job, into two bullets and a short letter.'
          : 'Tailor your resume to it, draft the letter, and run the final check before sending.',
      ],
      stats: [
        { label: 'You paste', value: 'The posting, once' },
        { label: 'You leave with', value: 'Bullets, a letter, a plan' },
      ],
    };
  }
  if (challenge === 'resume') {
    return {
      title: 'Jump into the Resume Game',
      description: exploring
        ? 'Class projects, internships, and part-time jobs all count. Score what you have and rewrite each line so it shows what you did.'
        : level === 'transition'
          ? 'Rewrite bullets from your old field so someone in the new one can follow what you did. Score them, then fix the weak ones.'
          : 'Score your bullets, pull out the skills they already show, and fix the weak ones.',
      url: '/resume-game/?guide=1',
      steps: [
        exploring
          ? 'Paste what you have, even a few rough lines about a class project, campus job, or club.'
          : 'Paste or upload your current resume.',
        'Run the scan to score each bullet on action, outcome, and numbers.',
        exploring
          ? 'Rewrite your weakest lines so a project shows what changed instead of reading like a chore list.'
          : 'Use the rewrite editor to tighten up the weakest bullets.',
      ],
      stats: [
        { label: 'You paste', value: 'What you have' },
        { label: 'You leave with', value: 'Stronger lines, in your words' },
      ],
    };
  }
  if (challenge === 'interview') {
    return {
      title: 'Prepare with Interview Glow Up',
      description:
        level === 'senior'
          ? 'At a senior level, vague leadership answers fall flat fast. Paste the posting and back up each skill with a specific story.'
          : level === 'transition'
            ? 'Paste a posting from the new field and write stories showing how your past work lines up with what it asks for.'
            : exploring
              ? 'First interviews usually come down to being prepared. Paste the posting and line up stories from classes and jobs you already have.'
              : 'Paste the posting and write one real story for each skill it asks for.',
      url: '/interview-glow-up/workspace/?guide=1',
      steps: [
        'Paste the job posting to see which skills it asks for.',
        level === 'senior'
          ? 'Write specific stories showing decisions you owned and what happened afterward.'
          : 'Write 3 to 5 short stories from your own experience with clear outcomes.',
        'Pull your best stories onto one screen to glance at before the call.',
      ],
      stats: [
        { label: 'You paste', value: 'The job posting' },
        { label: 'You leave with', value: 'Stories you can back up, on one page' },
      ],
    };
  }
  if (challenge === 'offer') {
    return {
      title: 'Put the offer into plain numbers on Pay',
      description: exploring
        ? 'Hourly rates, salaries, and bonuses are tough to compare in your head. Type in what the offer says and see it by the hour, week, and year.'
        : 'Enter base pay, bonuses, and hours as written to see the offer by the hour, week, and year alongside any other offer you have.',
      url: '/pay/?guide=1',
      steps: [
        'Enter the pay, how often it is paid, and the hours per week.',
        'Add another offer, or your current job, to compare them side by side.',
        'Jot down anything you still need to ask before giving an answer.',
      ],
      stats: [
        { label: 'You bring', value: 'The offer, as written' },
        { label: 'You leave with', value: 'The same pay in plain numbers' },
      ],
    };
  }
  return {
    title: 'Start with Networking Practice',
    description: student
      ? 'Career fairs and cold intros feel way less awkward after a few practice runs. Say your intro out loud before you need it.'
      : level === 'senior'
        ? 'Peer intros and panels need something better than reciting your title. Practice a tight opener against the clock.'
        : 'Real scenarios, a timer, and honest self-ratings, one round at a time.',
    url: '/networking-practice/?guide=1',
    steps: [
      'Pick the scenario closest to your next event.',
      'Say your intro out loud against the timer.',
      'Rate how it felt, tweak one thing, and run it once more.',
    ],
    stats: [
      { label: 'You bring', value: 'Your next event' },
      { label: 'You leave with', value: 'An intro you have said out loud' },
    ],
  };
}

/** One line for each plate in "other tools". */
const OTHER_TOOLS: Record<PlateId, string> = {
  'five-whys': 'Find the reason behind a direction',
  'resume-game': 'Score and rewrite lines',
  networking: 'Practice an introduction',
  interview: 'Stories with proof',
  application: 'Work one posting',
  pay: 'Weigh an offer',
};

/** The questions on the left, the answers on the right, from the page's edge. */
const SPREAD = 'grid w-full gap-x-14 gap-y-8 lg:grid-cols-[18rem_minmax(0,1fr)] lg:items-start';
const HEADING =
  'text-2xl font-semibold tracking-tight text-balance focus:outline-hidden focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-foam';
const QUIET =
  'inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring';

export default function OnboardingWizard() {
  const [step, setStep] = React.useState(0);
  const [answers, setAnswers] = React.useState<Record<number, string>>({});
  const [done, setDone] = React.useState(false);
  const [unsaved, setUnsaved] = React.useState(false);
  const [restored, setRestored] = React.useState(false);
  const headingRef = React.useRef<HTMLHeadingElement>(null);
  const [navigation, setNavigation] = React.useState(0);
  // When the question last changed, for the double-tap guard.
  const changedAt = React.useRef(Number.NEGATIVE_INFINITY);

  // A returning visitor sees their recommendation straight away and can
  // change the answers instead of re-taking the review.
  React.useEffect(() => {
    const profile = readProfile();
    if (!profile) return;
    setAnswers({ 0: stageAnswer(profile), 1: profile.focus });
    setDone(true);
    setRestored(true);
  }, []);

  const currentStep = STEPS[step];
  const recommendation = done
    ? getRecommendation(answers[0] || 'student', answers[1] || 'direction')
    : null;

  // Mounting and profile restoration leave focus where the visitor put it.
  // Only a visitor-initiated transition requests focus after React commits.
  React.useEffect(() => {
    if (navigation > 0) headingRef.current?.focus();
  }, [navigation]);

  const announcement =
    navigation === 0
      ? ''
      : done
        ? 'Career review complete.'
        : `Step ${step + 1} of ${STEPS.length}.`;

  const handleSelect = (value: string, event: React.MouseEvent) => {
    // A pointer activation (detail > 0) right after the question changed is
    // the second half of a double tap. Keyboard activations are never held back.
    if (event.detail > 0 && performance.now() - changedAt.current < DOUBLE_TAP_MS) return;
    changedAt.current = performance.now();
    setNavigation((n) => n + 1);
    const next = { ...answers, [step]: value };
    setAnswers(next);
    if (step < STEPS.length - 1) {
      setStep((s) => s + 1);
      return;
    }
    // The two answers become the studio's profile so every tool can default
    // to the right register (student samples, interest track first, and so on).
    if (isStageAnswer(next[0]) && isFocus(next[1])) {
      setUnsaved(!profileSaved(writeProfile(next[0], next[1])));
    }
    setDone(true);
  };

  const handleBack = () => {
    changedAt.current = performance.now();
    setNavigation((n) => n + 1);
    if (done) {
      setDone(false);
      setRestored(false);
      setStep(STEPS.length - 1);
      return;
    }
    if (step > 0) setStep((s) => s - 1);
  };

  const handleStartOver = () => {
    // "Clear both answers" means the saved ones too, not only this screen.
    clearProfile();
    setUnsaved(false);
    changedAt.current = performance.now();
    setNavigation((n) => n + 1);
    setAnswers({});
    setDone(false);
    setRestored(false);
    setStep(0);
  };

  const status = (
    <div
      key="review-status"
      className="sr-only"
      role="status"
      aria-live="polite"
      aria-atomic="true"
    >
      {announcement}
    </div>
  );

  if (done && recommendation) {
    const plate = plateForPath(recommendation.url);

    return (
      <div className={SPREAD}>
        {status}
        <div className="space-y-3">
          <p className="eyebrow">Your career review</p>
          <h2 ref={headingRef} tabIndex={-1} className={HEADING}>
            {restored ? 'Welcome back. Your starting point' : 'Here is your starting point'}
          </h2>
          <p className="text-sm text-muted-foreground">
            {isStageAnswer(answers[0]) ? STAGE_LABELS[answers[0]] : ''}
            {isStageAnswer(answers[0]) && isFocus(answers[1]) ? ' · ' : ''}
            {isFocus(answers[1]) ? FOCUS_LABELS[answers[1]] : ''}
          </p>
          {unsaved && (
            <p role="alert" className="rounded-lg bg-gold/12 px-3 py-2 text-sm text-foreground">
              This browser would not save your answers. The suggestion below is for this visit only,
              and the tools will use student examples until the review is saved.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={handleBack} className={QUIET}>
              Change the last answer
            </button>
            <ConfirmButton
              tone="neutral"
              confirmLabel="Clear both answers"
              onConfirm={handleStartOver}
              className="min-h-11"
            >
              Start over
            </ConfirmButton>
          </div>
        </div>

        <div className="min-w-0 max-w-2xl space-y-10">
          <section
            aria-labelledby="recommended-title"
            className="space-y-5"
            style={
              plate ? ({ '--plate-accent': `var(--${plate.accent})` } as React.CSSProperties) : {}
            }
          >
            <div className="rule-brass" aria-hidden="true" />
            {plate && (
              <div className="flex items-baseline gap-3 text-[hsl(var(--plate-accent))]">
                <span aria-hidden="true" className="plate-numeral text-4xl leading-none">
                  {plate.numeral}
                </span>
                <span className="eyebrow text-[hsl(var(--plate-accent))]">{plateTag(plate)}</span>
              </div>
            )}
            <div className="space-y-2">
              <h2 id="recommended-title" className="text-2xl font-semibold text-foreground">
                {recommendation.title}
              </h2>
              <p className="leading-relaxed text-muted-foreground">{recommendation.description}</p>
            </div>
            <ol className="border-t border-border text-sm">
              {recommendation.steps.map((s, i) => (
                <li key={s} className="flex items-baseline gap-3 border-b border-border py-2.5">
                  <span className="w-4 shrink-0 font-mono text-[0.8125rem] text-muted-foreground tabular-nums">
                    {i + 1}
                  </span>
                  <span className="min-w-0 text-foreground">{s}</span>
                </li>
              ))}
            </ol>
            <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
              {recommendation.stats.map((stat) => (
                <div key={stat.label} className="min-w-0">
                  <dt className="text-[0.8125rem] text-muted-foreground">{stat.label}</dt>
                  <dd className="font-medium text-foreground">{stat.value}</dd>
                </div>
              ))}
            </dl>
            <Button asChild size="lg" className="min-h-11 px-6">
              <a
                href={recommendation.url}
                onClick={() => {
                  // The first stop of the path for this answer is this tool.
                  if (isFocus(answers[1])) startPath(answers[1]);
                }}
              >
                Start now
              </a>
            </Button>
          </section>

          {isFocus(answers[1]) && <PathCard offer={answers[1]} />}

          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">Or explore other tools:</p>
            <ul className="border-t border-border">
              {PLATES.filter((tool) => tool.id !== plate?.id).map((tool) => (
                <li key={tool.id} className="border-b border-border">
                  <a
                    href={tool.href}
                    className="flex min-h-11 flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 px-2 py-3 text-sm transition-colors hover:bg-overlay/40 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring active:bg-overlay"
                  >
                    <span className="font-medium text-foreground">{tool.name}</span>
                    <span className="text-muted-foreground">{OTHER_TOOLS[tool.id]}</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={SPREAD}>
      {status}
      <div className="space-y-4">
        <p className="eyebrow">
          Step {step + 1} of {STEPS.length}
        </p>
        <div className="h-1 w-full overflow-hidden rounded-full bg-border" aria-hidden="true">
          <div
            className="forced-fill h-full origin-left rounded-full bg-foam transition-transform duration-300 motion-reduce:transition-none"
            style={{ transform: `scaleX(${(step + 1) / STEPS.length})` }}
          />
        </div>
        <div className="min-w-0 space-y-2" data-testid="review-question">
          <h2 ref={headingRef} tabIndex={-1} className={HEADING}>
            {currentStep.question}
          </h2>
          <p className="text-muted-foreground">{currentStep.subtitle}</p>
        </div>
        {step > 0 && (
          <button type="button" onClick={handleBack} className={cn(QUIET, '-ml-2')}>
            <svg
              aria-hidden="true"
              className="h-4 w-4"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
            </svg>
            Back
          </button>
        )}
      </div>

      <div className="max-w-2xl min-w-0 border-t border-border">
        {currentStep.options.map((option) => (
          <button
            key={option.value}
            type="button"
            data-press="off"
            onClick={(event) => handleSelect(option.value, event)}
            className="block min-h-14 w-full cursor-pointer border-b border-border px-2 py-3 text-left font-display text-xl break-words text-foreground transition-colors hover:bg-overlay/40 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring active:bg-overlay"
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}
