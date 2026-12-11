import * as React from 'react';
import { createPortal } from 'react-dom';
import {
  advanceTo,
  currentStep,
  evaluateCheck,
  furthestNewlyPassed,
  type GuideProgress,
  type GuideTool,
  loadGuideProgress,
  markStepDone,
  passedSteps,
  reopenFrom,
  restartGuide,
  saveGuideProgress,
  stepBackIndex,
} from '../../lib/guide';
import { GUIDES } from '../../lib/guides';
import {
  type CareerPath,
  isPathId,
  loadPath,
  pathProgress,
  startPath,
  stopPosition,
} from '../../lib/path';
import { cn, scrollBehavior } from '../../lib/utils';
import { Button } from '../ui/button';

const WATCH_MS = 500;
const REACT_DEBOUNCE_MS = 120;
const TARGET_ATTR = 'data-guide-active';
/**
 * Screens where an open coach would sit on top of the thing it describes:
 * phones, tablets, and short laptops such as a 1366 by 768 Chromebook.
 */
const COMPACT_QUERY = '(max-width: 1279px), (max-height: 920px)';
/** Looks in a row a step's needs must be missing before the coach steps back. */
const MISSING_LOOKS = 2;
/** Room kept between a field and the coach bar. */
const CLEARANCE = 16;

// The coach's controls. None is filled: the one filled button on screen belongs
// to the tool the coach is talking about. 44px tall under a finger.
const CONTROL =
  'inline-flex min-h-9 items-center rounded-lg focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring active:bg-overlay pointer-coarse:min-h-11';
const BAR = `${CONTROL} px-2.5 text-[0.8125rem] text-muted-foreground hover:bg-overlay/40 hover:text-foreground`;
const QUIET = `${CONTROL} px-3 text-sm text-muted-foreground hover:bg-overlay/40 hover:text-foreground`;
const OUTLINE = `${CONTROL} border border-border px-3 text-sm text-foreground hover:bg-overlay/40`;
const LEAD = `${CONTROL} border border-foam px-3 text-sm font-medium text-foreground hover:bg-foam/12`;

function find(selector: string | undefined): HTMLElement | null {
  if (!selector) return null;
  try {
    return document.querySelector<HTMLElement>(selector);
  } catch {
    return null;
  }
}

/**
 * Scroll so an element sits above the coach rather than under it. A tall
 * element is brought to the top of the screen instead.
 */
function keepClearOfCoach(element: HTMLElement, coach: HTMLElement | null, smooth = false) {
  if (!coach) return;
  const bar = coach.getBoundingClientRect();
  const box = element.getBoundingClientRect();
  const overlapsSideways = box.left < bar.right && box.right > bar.left;
  if (!overlapsSideways || box.bottom <= bar.top - CLEARANCE || box.top >= bar.bottom) return;
  const lift = Math.min(box.bottom - (bar.top - CLEARANCE), box.top - CLEARANCE);
  if (lift > 0) window.scrollBy({ top: lift, behavior: smooth ? scrollBehavior() : 'auto' });
}

/**
 * Guided mode for one tool. Where it is mounted (the plate header) it offers
 * the walk-through as a margin note, and after a choice keeps one small
 * "Guide: on/off" switch. While guided, a coach panel stays out of the way:
 * docked to the corner on wide screens and to the bottom edge on phones. It is
 * not a modal and never blocks the tool.
 *
 * Steps complete by watching the page for what the visitor actually did.
 *
 * Before it has loaded, every form of the note is in the page and the header's
 * inline script (PlateHeader) shows the one this visitor will get, so nothing
 * moves when it arrives.
 */
export default function GuideCoach({ tool }: { tool: GuideTool }) {
  const guide = GUIDES[tool];
  const [progress, setProgress] = React.useState<GuideProgress | null>(null);
  const [chosen, setChosen] = React.useState(true);
  const [collapsed, setCollapsed] = React.useState(false);
  // What the visitor just did, said back with the reason it mattered. The
  // reason comes after the action, when it means something.
  const [justDone, setJustDone] = React.useState<string | null>(null);
  // The closing task counts only if it was not already true when the steps ended.
  const challengeArmed = React.useRef(false);
  const [coachHeight, setCoachHeight] = React.useState(0);
  // The path this visit belongs to, when the career review started one.
  const [path, setPath] = React.useState<CareerPath | null>(null);
  // Steps whose page state showed them done at the last look. Only a change
  // moves the coach forward, so restarting on a full page starts at step 1.
  const passedRef = React.useRef<Set<string>>(new Set());
  const missingLooks = React.useRef(0);
  // A step the visitor went back to stays open until its check stops holding.
  const heldRef = React.useRef<string | null>(null);
  // "Show me where" places the target itself; its focus must not be lifted again.
  const placing = React.useRef(false);
  const barRef = React.useRef<HTMLDivElement>(null);

  // On a small screen the coach is a one-line bar, so it never sits on top of the
  // control a step is asking for. It opens on demand and folds away again
  // each time a step changes.
  const stepId = guide && progress ? (currentStep(guide, progress)?.id ?? 'finished') : null;
  // Someone who moved the step on from inside the coach (Skip, I did this) is
  // reading it, so it stays open and keeps their focus.
  const hadFocus = React.useRef(false);
  const coachRef = React.useRef<HTMLElement>(null);
  /** True when the keyboard was in the coach and is still there, or was dropped by it. */
  const focusIsWithCoach = () => {
    if (!hadFocus.current) return false;
    const current = document.activeElement;
    return !current || current === document.body || Boolean(coachRef.current?.contains(current));
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: fold when the step changes
  React.useEffect(() => {
    if (focusIsWithCoach()) return;
    // A finished guide folds to one line with the way onward, on any screen:
    // open, it would sit on the result the visitor just worked for.
    if (stepId === 'finished' || window.matchMedia?.(COMPACT_QUERY).matches) setCollapsed(true);
  }, [stepId]);

  // Hydrate from empty state, then read the saved choice.
  React.useEffect(() => {
    const saved = loadGuideProgress(tool);
    // A link can open a tool with the guide already on (?guide=1), for
    // someone sent here by the career review or a teacher.
    const params = new URLSearchParams(window.location.search);
    const asked = params.get('guide') === '1';
    // A link can also put the visitor on a path (?path=offer).
    const wanted = params.get('path');
    setPath(isPathId(wanted) ? startPath(wanted) : loadPath());
    // The offer was pressed before this had loaded.
    const queued = barRef.current?.closest<HTMLElement>('[data-guide-queued]')?.dataset.guideQueued;
    if (!saved && !asked && (queued === 'guided' || queued === 'free')) {
      const next =
        queued === 'guided' ? restartGuide() : { ...restartGuide(), mode: 'free' as const };
      saveGuideProgress(tool, next);
      setChosen(true);
      setProgress(next);
      return;
    }
    if (asked && saved?.mode !== 'guided') {
      const next =
        saved && !saved.finished ? { ...saved, mode: 'guided' as const } : restartGuide();
      saveGuideProgress(tool, next);
      setChosen(true);
      setProgress(next);
      return;
    }
    setChosen(saved !== null);
    // A guide finished on an earlier visit does not come back docked over the
    // page. It can be started again from the bar.
    setProgress(
      saved?.finished && saved.mode === 'guided'
        ? { ...saved, mode: 'free' }
        : (saved ?? { mode: 'free', done: [], finished: false })
    );
  }, [tool]);

  const update = React.useCallback(
    (next: GuideProgress) => {
      setProgress(next);
      setChosen(true);
      saveGuideProgress(tool, next);
    },
    [tool]
  );

  const guided = progress?.mode === 'guided';
  const step = guide && progress && guided ? currentStep(guide, progress) : null;

  // Watch the page. The step follows what is on it: work already there on
  // load (a decoded posting, a saved story) moves the coach forward, a page
  // that no longer shows what the step needs (a reload back at the start)
  // moves it back, and the current step finishes when the visitor does it.
  // Reacts quickly to DOM mutations and input events while pausing in hidden tabs.
  React.useEffect(() => {
    if (!guide || !progress || progress.mode !== 'guided') return undefined;
    let debounceTimer: number | null = null;
    const look = () => {
      if (document.hidden) return;
      let next = progress;
      const now = passedSteps(guide, document);
      const furthest = furthestNewlyPassed(guide, now, passedRef.current);
      passedRef.current = now;
      if (furthest >= 0) next = advanceTo(guide, next, furthest);

      const back = stepBackIndex(guide, next, document);
      if (back === null) missingLooks.current = 0;
      else if (++missingLooks.current >= MISSING_LOOKS) {
        missingLooks.current = 0;
        next = reopenFrom(guide, next, back);
      }

      const step = currentStep(guide, next);
      if (step && step.done.kind !== 'manual') {
        const holds = evaluateCheck(step.done, document);
        if (heldRef.current === step.id) {
          if (!holds) heldRef.current = null;
        } else if (holds) {
          setJustDone(step.why ?? `${step.title}.`);
          next = markStepDone(guide, next, step.id);
        }
      }
      if (next !== progress) update(next);
    };
    const schedule = () => {
      if (debounceTimer !== null) return;
      debounceTimer = window.setTimeout(() => {
        debounceTimer = null;
        look();
      }, REACT_DEBOUNCE_MS);
    };
    const onMutations = (records: MutationRecord[]) => {
      const coach = coachRef.current;
      const relevant = records.some((record) => {
        if (record.type === 'attributes' && record.attributeName === TARGET_ATTR) return false;
        return !coach?.contains(record.target);
      });
      if (relevant) schedule();
    };
    const onActivity = (event: Event) => {
      const target = event.target;
      if (target instanceof Node && coachRef.current?.contains(target)) return;
      schedule();
    };
    const onVisible = () => {
      if (!document.hidden) look();
    };
    look();
    // React immediately to DOM mutations and user input, with a single
    // visibility-gated fallback interval for programmatic `.value` updates.
    const pollTimer = window.setInterval(look, WATCH_MS);
    const observer =
      typeof MutationObserver === 'undefined' ? null : new MutationObserver(onMutations);
    observer?.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      characterData: true,
    });
    document.addEventListener('input', onActivity, true);
    document.addEventListener('change', onActivity, true);
    document.addEventListener('click', onActivity, true);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      if (debounceTimer !== null) window.clearTimeout(debounceTimer);
      window.clearInterval(pollTimer);
      observer?.disconnect();
      document.removeEventListener('input', onActivity, true);
      document.removeEventListener('change', onActivity, true);
      document.removeEventListener('click', onActivity, true);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [guide, progress, update]);

  // Once the steps are done, watch for the closing task: the same thing
  // again, with no pointer. It is noticed, never demanded.
  React.useEffect(() => {
    const task = guide?.challenge;
    if (!task || !progress?.finished || progress.challenge || progress.mode !== 'guided') {
      return undefined;
    }
    let debounceTimer: number | null = null;
    const look = () => {
      if (document.hidden) return;
      const holds = evaluateCheck(task.done, document);
      if (!holds) challengeArmed.current = true;
      else if (challengeArmed.current) update({ ...progress, challenge: true });
    };
    const schedule = () => {
      if (debounceTimer !== null) return;
      debounceTimer = window.setTimeout(() => {
        debounceTimer = null;
        look();
      }, REACT_DEBOUNCE_MS);
    };
    const onMutations = (records: MutationRecord[]) => {
      const coach = coachRef.current;
      if (records.some((record) => !coach?.contains(record.target))) schedule();
    };
    const onActivity = (event: Event) => {
      const target = event.target;
      if (target instanceof Node && coachRef.current?.contains(target)) return;
      schedule();
    };
    look();
    const pollTimer = window.setInterval(look, WATCH_MS);
    const observer =
      typeof MutationObserver === 'undefined' ? null : new MutationObserver(onMutations);
    observer?.observe(document.body, { childList: true, subtree: true, attributes: true });
    document.addEventListener('input', onActivity, true);
    document.addEventListener('change', onActivity, true);
    document.addEventListener('click', onActivity, true);
    return () => {
      if (debounceTimer !== null) window.clearTimeout(debounceTimer);
      window.clearInterval(pollTimer);
      observer?.disconnect();
      document.removeEventListener('input', onActivity, true);
      document.removeEventListener('change', onActivity, true);
      document.removeEventListener('click', onActivity, true);
    };
  }, [guide, progress, update]);

  // Keep the coach off the field being used: measure it, leave that much room
  // at the end of the page, and lift a focused field that lands under it.
  React.useEffect(() => {
    if (!guided) return undefined;
    const coach = coachRef.current;
    if (!coach) return undefined;
    const measure = () => setCoachHeight(coach.offsetHeight);
    measure();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(coach);
    const onFocusIn = (event: FocusEvent) => {
      const field = event.target;
      if (!(field instanceof HTMLElement) || coach.contains(field)) return;
      if (placing.current) {
        placing.current = false;
        return;
      }
      window.requestAnimationFrame(() => keepClearOfCoach(field, coach));
    };
    document.addEventListener('focusin', onFocusIn);
    return () => {
      observer?.disconnect();
      document.removeEventListener('focusin', onFocusIn);
    };
  }, [guided]);

  // Mark the part of the page the current step is about.
  React.useEffect(() => {
    if (!step?.target) return undefined;
    let marked: Element | null = null;
    let frame = 0;
    const mark = () => {
      let found: Element | null = null;
      try {
        // When the target is on another tab, point at the tab that holds it.
        found =
          document.querySelector(step.target as string) ??
          (step.reveal ? document.querySelector(step.reveal) : null);
      } catch {
        found = null;
      }
      if (found === marked) return;
      marked?.removeAttribute(TARGET_ATTR);
      found?.setAttribute(TARGET_ATTR, '');
      marked = found;
    };
    const scheduleMark = (records: MutationRecord[]) => {
      if (frame) return;
      const relevant = records.some(
        (record) => !(record.type === 'attributes' && record.attributeName === TARGET_ATTR)
      );
      if (!relevant) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        mark();
      });
    };
    mark();
    const observer =
      typeof MutationObserver === 'undefined' ? null : new MutationObserver(scheduleMark);
    observer?.observe(document.body, { childList: true, subtree: true });
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      observer?.disconnect();
      marked?.removeAttribute(TARGET_ATTR);
    };
  }, [step]);

  // When a step finishes while the keyboard is inside the coach, the button
  // that had focus is replaced. Put focus on the new step's title instead of
  // letting it fall back to the top of the page.
  const switchRef = React.useRef<HTMLButtonElement>(null);
  /** The switch replaces the offer, or the coach goes: the keyboard moves to it. */
  const focusSwitch = () => {
    window.requestAnimationFrame(() => switchRef.current?.focus({ preventScroll: true }));
  };
  const titleRef = React.useRef<HTMLHeadingElement>(null);
  const finishTitleRef = React.useRef<HTMLHeadingElement>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the step changes
  React.useEffect(() => {
    if (focusIsWithCoach()) {
      (titleRef.current ?? finishTitleRef.current)?.focus({ preventScroll: true });
    }
    hadFocus.current = false;
  }, [stepId]);
  const noteFocus = () => {
    hadFocus.current = Boolean(coachRef.current?.contains(document.activeElement));
  };

  if (!guide) return null;

  // Before the saved choice is read, show the bar as a first-time visitor
  // would see it, so the page does not jump when it arrives.
  const view = progress ?? { mode: 'free' as const, done: [], finished: false };
  const total = guide.steps.length;
  const stopNumber = path ? stopPosition(path, tool) : null;
  // Where the finish card sends the visitor: the next stop of their path
  // when they are on one, otherwise the guide's own suggestion.
  const onward = (() => {
    if (!path || stopNumber === null) return guide.finish.link ?? null;
    const next = pathProgress(path, (other) =>
      other === tool ? true : loadGuideProgress(other)?.finished === true
    ).next;
    return next
      ? { label: `Next stop: ${next.label}`, href: next.href }
      : { label: 'Path finished. Open the dashboard', href: '/dashboard/' };
  })();
  const challenge = guide.challenge && (
    <span
      className="mt-2 block rounded-lg border border-border px-3 py-2 text-sm leading-relaxed"
      data-guide-challenge={view.challenge ? 'done' : 'open'}
    >
      <span className="block text-[0.8125rem] text-muted-foreground">
        {view.challenge ? 'Done on your own' : 'Now try one on your own'}
      </span>
      <span className="block font-medium text-foreground">
        {view.challenge && <span aria-hidden="true">✓ </span>}
        {guide.challenge.title}
      </span>
      {!view.challenge && guide.challenge.body && (
        <span className="block text-muted-foreground">{guide.challenge.body}</span>
      )}
    </span>
  );
  const position = step ? guide.steps.findIndex((s) => s.id === step.id) + 1 : total;

  const showTarget = () => {
    if (!step?.target) return;
    const targetSelector = step.target;
    // The target may be on another tab: open it first.
    if (!find(targetSelector) && step.reveal) find(step.reveal)?.click();
    // On a small screen the open coach would sit on top of the target: fold it.
    const compact = window.matchMedia?.(COMPACT_QUERY).matches ?? false;
    if (compact) setCollapsed(true);
    // Wait for the tab and the folded coach to be drawn before measuring.
    window.requestAnimationFrame(() =>
      window.requestAnimationFrame(() => {
        const target = find(targetSelector);
        if (!target) return;
        // Take the keyboard there too: the first control inside it, or the
        // region itself.
        const control = target.matches('input, textarea, select, button, a[href]')
          ? target
          : target.querySelector<HTMLElement>(
              'input:not([type="hidden"]), textarea, select, button, a[href]'
            );
        const coach = coachRef.current;
        const bottom = coach ? coach.getBoundingClientRect().top : window.innerHeight;
        const box = target.getBoundingClientRect();
        const room = bottom - 2 * CLEARANCE;
        // Center it in the space above the coach, or show its top when it is taller.
        const lift =
          box.height > room
            ? box.top - CLEARANCE
            : box.top + box.height / 2 - (CLEARANCE + room / 2);
        window.scrollBy({ top: lift, behavior: scrollBehavior() });
        placing.current = true;
        if (control) {
          control.focus({ preventScroll: true });
        } else {
          if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
          target.focus({ preventScroll: true });
        }
        // focusin runs during focus(); nothing later should be skipped.
        placing.current = false;
      })
    );
  };

  /** Go back one step. It stays open until the visitor does it again. */
  const goBack = () => {
    const at = step ? guide.steps.indexOf(step) : guide.steps.length;
    if (at <= 0) return;
    heldRef.current = guide.steps[at - 1].id;
    setJustDone(null);
    update(reopenFrom(guide, view, at - 1));
  };

  /** Start again from step 1, even on a page that already holds work. */
  const startAgain = () => {
    passedRef.current = passedSteps(guide, document);
    heldRef.current = null;
    setJustDone(null);
    update(restartGuide());
  };

  const useExample = () => {
    if (!step?.example) return;
    try {
      (document.querySelector(step.example.click) as HTMLElement | null)?.click();
    } catch {
      /* nothing to press */
    }
  };

  const choose = (mode: 'guided' | 'free') => {
    setJustDone(null);
    // Ending the guide from the coach removes the coach, and choosing from the
    // offer removes the offer: put focus on the switch, where it can be changed.
    if (!chosen || (mode === 'free' && coachRef.current?.contains(document.activeElement))) {
      focusSwitch();
    }
    // The folded bar already says the task. On a small or short screen it
    // opens folded, so it never starts on top of the thing it points at.
    if (mode === 'guided') setCollapsed(window.matchMedia?.(COMPACT_QUERY).matches ?? false);
    if (mode === 'free') update({ ...view, mode: 'free' });
    else if (view.finished) startAgain();
    else update({ ...view, mode: 'guided' });
  };

  // Not read yet: render every form, and let the header's attributes pick one.
  const early = progress === null;
  const offered = !chosen;

  return (
    <>
      <div
        ref={barRef}
        className="contents"
        data-guide-bar
        data-guide-offer={offered ? '' : undefined}
      >
        {(early || chosen) && (
          <button
            ref={switchRef}
            type="button"
            role="switch"
            aria-checked={guided}
            aria-label="Guide"
            onClick={() => choose(guided ? 'free' : 'guided')}
            data-guide-early={early ? 'switch' : undefined}
            className="guide-switch"
          >
            Guide: <span className="text-foreground">{guided ? 'on' : 'off'}</span>
          </button>
        )}
        {(early || stopNumber !== null) && (
          <p className="guide-path" data-guide-early={early ? 'path' : undefined}>
            {path && stopNumber !== null
              ? `Stop ${stopNumber} of ${path.stops.length} on your path.`
              : '\u00a0'}
          </p>
        )}
        {(early || offered) && (
          <fieldset className="guide-note" data-guide-early={early ? 'offer' : undefined}>
            <legend className="sr-only">How to use this tool</legend>
            <p className="text-sm leading-relaxed text-foreground">
              New here? Walk through it in {total} steps.
            </p>
            <div className="flex flex-wrap items-center gap-x-1 gap-y-1">
              <Button
                variant="outline"
                className="pointer-coarse:min-h-11"
                data-guide-choice="guided"
                onClick={() => choose('guided')}
              >
                Guide me
              </Button>
              <button
                type="button"
                data-guide-choice="free"
                onClick={() => choose('free')}
                className="min-h-9 rounded-lg px-3 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-11"
              >
                No thanks
              </button>
            </div>
          </fieldset>
        )}
        {(early || (chosen && view.finished)) && (
          <div className="guide-note" data-guide-early={early ? 'finished' : undefined}>
            <p className="text-sm leading-relaxed text-muted-foreground">
              You finished this guide. On a shared or lab computer, export your work from the
              dashboard and then clear this device.{' '}
              <a
                href="/dashboard/#storage-title"
                className="text-foreground underline underline-offset-4 hover:text-foam focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
              >
                Open the dashboard
              </a>
            </p>
          </div>
        )}
      </div>

      {guided &&
        createPortal(
          <>
            {/* Room at the end of the page, so the last field can scroll above the coach. */}
            <div
              aria-hidden="true"
              data-guide-spacer
              className="print:hidden"
              style={{ height: coachHeight ? coachHeight + 2 * CLEARANCE : 0 }}
            />
            <aside
              ref={coachRef}
              onClickCapture={noteFocus}
              onKeyDownCapture={noteFocus}
              aria-label="Guide"
              className={cn(
                'fixed inset-x-3 bottom-3 z-40 rounded-xl bg-popover text-popover-foreground shadow-float print:hidden',
                'animate-in fade-in-0 slide-in-from-bottom-2 duration-200 ease-out',
                // Never taller than the screen, so Hide and End guide stay reachable at large text sizes.
                'max-h-[calc(100dvh-1.5rem)] overflow-y-auto overscroll-contain',
                // A fixed width in pixels: in rem it doubles with a visitor's text size
                // and covers the page it describes.
                'sm:inset-x-auto sm:right-5 sm:bottom-5 sm:w-[352px] sm:max-w-[calc(100vw-2.5rem)]'
              )}
            >
              <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1 px-4 pt-3">
                <p className="min-w-[10rem] flex-1 text-[0.8125rem] text-muted-foreground">
                  <span className="font-mono tabular-nums">
                    {step ? `Step ${position} of ${total}` : 'Guide finished'}
                  </span>
                  {collapsed && (
                    <span className="mt-0.5 block text-sm font-medium text-foreground">
                      {step ? step.title : guide.finish.title}
                    </span>
                  )}
                </p>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    aria-expanded={!collapsed}
                    onClick={() => setCollapsed((value) => !value)}
                    className={BAR}
                  >
                    {collapsed ? 'Show' : 'Hide'}
                  </button>
                  <button type="button" onClick={() => choose('free')} className={BAR}>
                    End guide
                  </button>
                </div>
              </div>

              {/* Folded, the coach still says what just happened and where to go next. */}
              {collapsed && (step ? justDone : true) && (
                <div className="px-4 pt-1">
                  {step ? (
                    <p className="text-[0.8125rem] leading-relaxed text-foam">Done. {justDone}</p>
                  ) : (
                    <>
                      {challenge}
                      {onward && (
                        <a href={onward.href} className={cn(LEAD, 'mt-2 py-1.5')}>
                          {onward.label}
                        </a>
                      )}
                    </>
                  )}
                </div>
              )}

              <div
                className={cn(
                  'mx-4 mt-2 h-1 overflow-hidden rounded-full bg-foreground/10',
                  collapsed && 'mb-3'
                )}
                aria-hidden="true"
              >
                <div
                  className="forced-fill h-full origin-left rounded-full bg-foam transition-transform duration-300 motion-reduce:transition-none"
                  style={{ transform: `scaleX(${view.done.length / total})` }}
                />
              </div>

              <div className={cn('px-4 pb-4 pt-3', collapsed && 'hidden')}>
                {step ? (
                  <div className="space-y-2">
                    {justDone && (
                      <p className="text-sm leading-relaxed text-foam" data-guide-done>
                        Done. {justDone}
                      </p>
                    )}
                    <h2
                      ref={titleRef}
                      tabIndex={-1}
                      className="font-display text-lg font-semibold leading-snug focus-visible:outline-hidden"
                    >
                      {step.title}
                    </h2>
                    {step.body && <p className="text-sm leading-relaxed">{step.body}</p>}
                    <div className="flex flex-wrap gap-2 pt-1">
                      {step.target && (
                        <button type="button" onClick={showTarget} className={LEAD}>
                          Show me where
                        </button>
                      )}
                      {step.example && (
                        <button type="button" onClick={useExample} className={OUTLINE}>
                          {step.example.label}
                        </button>
                      )}
                      {position > 1 && (
                        <button type="button" onClick={goBack} className={QUIET}>
                          Back a step
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setJustDone(null);
                          update(markStepDone(guide, view, step.id));
                        }}
                        className={QUIET}
                      >
                        {step.done.kind === 'manual' ? 'I did this' : 'Skip this step'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <h2
                      ref={finishTitleRef}
                      tabIndex={-1}
                      className="font-display text-lg font-semibold leading-snug focus-visible:outline-hidden"
                    >
                      {guide.finish.title}
                    </h2>
                    <p className="text-sm leading-relaxed">{guide.finish.body}</p>
                    {challenge}
                    <div className="flex flex-wrap gap-2 pt-1">
                      {onward && (
                        <a href={onward.href} className={LEAD}>
                          {onward.label}
                        </a>
                      )}
                      <button type="button" onClick={goBack} className={QUIET}>
                        Back a step
                      </button>
                      <button type="button" onClick={startAgain} className={OUTLINE}>
                        Start the guide again
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </aside>
          </>,
          document.body
        )}
      {/* Read each new step aloud in full, whether the coach is open or folded. */}
      <p className="sr-only" role="status">
        {guided && step
          ? `${justDone ? `Done. ${justDone} ` : ''}Step ${position} of ${total}. ${step.title}. ${step.body ?? ''}`
          : guided
            ? `Guide finished. ${guide.finish.title}. ${guide.finish.body}${
                guide.challenge
                  ? view.challenge
                    ? ` Done on your own: ${guide.challenge.title}.`
                    : ` Now try one on your own: ${guide.challenge.title}.`
                  : ''
              }`
            : ''}
      </p>
    </>
  );
}
