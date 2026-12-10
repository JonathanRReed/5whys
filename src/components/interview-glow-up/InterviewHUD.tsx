import * as React from 'react';
import { getSkillName, resolveQuestionText } from '../../lib/glowup-banks';
import type { DecodedRole, InterviewPacket, Story } from '../../lib/glowup-store';
import { cn } from '../../lib/utils';
import { ChartIcon } from '../interview-glow-up/icons';
import { Dialog, DialogContent, DialogTitle } from '../ui/dialog';
import { PrinterIcon } from './icons';
import { roleHeading } from './PacketPrint';
import { ReadinessPips, storySkillName } from './StoryMarks';

/** The first sentence of a story's play, the line that says what the visitor did. */
export function firstSentence(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  return (clean.split(/(?<=[.!?])\s+/)[0] ?? '').trim();
}

/** What the cheat sheet is missing, named so the packet and the HUD say the same thing. */
export function missingFromCheatSheet(packet: InterviewPacket): string[] {
  const missing: string[] = [];
  if ((packet.companyIntel?.keywords ?? []).length === 0) missing.push('keywords');
  if (!packet.panicAnswer?.trim()) missing.push('a fallback story');
  if (packet.customQuestions.filter((q) => q.trim()).length === 0) {
    missing.push('questions to ask them');
  }
  return missing;
}

/** "a, b, and c", for a short list in a sentence. */
export function listInWords(items: string[]): string {
  if (items.length <= 1) return items.join('');
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`;
}

const HEADER_ACTION =
  'inline-flex min-h-11 max-w-full min-w-0 items-center gap-2 rounded-lg border border-border px-3 text-sm text-muted-foreground transition-colors hover:bg-overlay/25 hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring md:min-h-9 print:hidden';

/** Controls whose own Enter and Space must win over the HUD's shortcuts. */
const INTERACTIVE =
  'button, a[href], select, summary, [role="button"], [role="link"], [role="radio"], [role="checkbox"]';

interface InterviewHUDProps {
  packet: InterviewPacket;
  stories: Story[];
  role: DecodedRole | undefined;
  onClose: () => void;
  /** Print this cheat sheet as a plain sheet. */
  onPrint?: () => void;
}

export default function InterviewHUD({
  packet,
  stories,
  role,
  onClose,
  onPrint,
}: InterviewHUDProps) {
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [selectedIndex, setSelectedIndex] = React.useState(0);
  const [expandedId, setExpandedId] = React.useState<string | null>(null);
  const [panicMode, setPanicMode] = React.useState(false);
  const storyIdPrefix = React.useId();

  const searchInputRef = React.useRef<HTMLInputElement>(null);
  const containerRef = React.useRef<HTMLDivElement>(null);
  const fallbackRef = React.useRef<HTMLDivElement>(null);

  const topStoryIdSet = React.useMemo(() => new Set(packet.topStoryIds), [packet.topStoryIds]);
  const packetStories = stories.filter((s) => topStoryIdSet.has(s.id));

  const searchIndex = React.useMemo(() => {
    return stories.map((s) => ({
      id: s.id,
      trigger: s.trigger.toLowerCase(),
      hook: s.hook.toLowerCase(),
      play: s.play.toLowerCase(),
      proof: s.proof.toLowerCase(),
      skill: getSkillName(s.primarySkillId).toLowerCase(),
      tags: s.tags.map((t) => t.toLowerCase()),
      questions: s.questionPrompts.map((q) => resolveQuestionText(q).toLowerCase()),
    }));
  }, [stories]);

  const displayStories = React.useMemo(() => {
    if (!searchQuery.trim()) return packetStories;

    const lower = searchQuery.toLowerCase();
    return packetStories.filter((s) => {
      const idx = searchIndex.find((i) => i.id === s.id);
      if (!idx) return false;
      return (
        idx.trigger.includes(lower) ||
        idx.hook.includes(lower) ||
        idx.play.includes(lower) ||
        idx.proof.includes(lower) ||
        idx.skill.includes(lower) ||
        idx.tags.some((t) => t.includes(lower)) ||
        idx.questions.some((q) => q.includes(lower))
      );
    });
  }, [packetStories, searchQuery, searchIndex]);

  React.useEffect(() => {
    if (searchOpen) {
      searchInputRef.current?.focus();
    }
  }, [searchOpen]);

  // It opens at the top of the stories, which may be scrolled out of sight.
  React.useEffect(() => {
    if (panicMode) fallbackRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [panicMode]);

  const closeSearch = () => {
    setSearchOpen(false);
    setSearchQuery('');
  };

  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore if typing in input
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      // A focused button, link, or toggle activates itself on Enter and
      // Space; the shortcuts only apply when focus is on the HUD itself.
      if (
        (e.key === ' ' || e.key === 'Enter') &&
        e.target instanceof Element &&
        e.target.closest(INTERACTIVE)
      ) {
        return;
      }
      switch (e.key) {
        case ' ':
          e.preventDefault();
          setSearchOpen(true);
          break;
        case 'ArrowUp':
          e.preventDefault();
          setSelectedIndex((i) => Math.max(0, i - 1));
          break;
        case 'ArrowDown':
          e.preventDefault();
          setSelectedIndex((i) => Math.min(displayStories.length - 1, i + 1));
          break;
        case 'Enter':
          e.preventDefault();
          if (displayStories[selectedIndex]) {
            setExpandedId(
              expandedId === displayStories[selectedIndex].id
                ? null
                : displayStories[selectedIndex].id
            );
          }
          break;
        case 'p':
        case 'P':
          // Ctrl+P and Cmd+P print; leave them to the browser.
          if (e.ctrlKey || e.metaKey) break;
          e.preventDefault();
          setPanicMode(!panicMode);
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [expandedId, displayStories, selectedIndex, panicMode]);

  React.useEffect(() => {
    if (selectedIndex >= displayStories.length) {
      setSelectedIndex(Math.max(0, displayStories.length - 1));
    }
  }, [displayStories.length, selectedIndex]);

  const keywords = packet.companyIntel?.keywords ?? [];
  const missing = missingFromCheatSheet(packet);

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent
        ref={containerRef}
        tabIndex={-1}
        showCloseButton={false}
        // Start on the sheet itself, so Space searches and Enter expands
        // instead of pressing the first button.
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          containerRef.current?.focus();
        }}
        // Escape unwinds search, then an expanded story, and only then lets
        // Radix close the HUD. Radix hears Escape before any window listener.
        onEscapeKeyDown={(event) => {
          if (searchOpen) {
            event.preventDefault();
            // Move focus before the search box unmounts, or it drops to body.
            containerRef.current?.focus();
            closeSearch();
          } else if (expandedId) {
            event.preventDefault();
            setExpandedId(null);
          }
        }}
        className="flex h-dvh max-h-dvh w-screen max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-none border-0 bg-background p-0 text-foreground shadow-none top-0 left-0 sm:max-w-none print:relative print:h-auto print:max-h-none print:overflow-visible print:bg-white print:text-black"
      >
        <DialogTitle className="sr-only">
          One-screen cheat sheet (HUD) for {roleHeading(role)}
        </DialogTitle>
        {/* Top Bar */}
        <header className="flex flex-wrap items-center gap-2 border-b border-border bg-card px-4 py-3 md:px-6 print:bg-gray-100 print:border-gray-300">
          <div className="mr-auto flex min-w-0 items-start gap-2">
            <button
              type="button"
              onClick={onClose}
              className="-ml-2 inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-overlay/25 hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring print:hidden"
              aria-label="Close HUD"
            >
              <svg
                aria-hidden="true"
                className="h-5 w-5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
            <div className="min-w-0 py-2">
              <h1 className="text-lg font-semibold leading-snug text-foreground print:text-black">
                {roleHeading(role)}
              </h1>
              <div className="mt-1 flex flex-wrap gap-1.5 empty:hidden">
                {keywords.map((kw, i) => (
                  <span
                    key={i}
                    className="wrap-anywhere rounded-full bg-love/15 px-2 py-0.5 text-xs font-medium text-foreground print:bg-gray-100 print:text-gray-800"
                  >
                    {kw}
                  </span>
                ))}
              </div>
            </div>
          </div>
          <a href="/interview-glow-up/rehearse/" className={HEADER_ACTION}>
            Rehearse these questions
          </a>
          <button
            type="button"
            aria-expanded={searchOpen}
            onClick={(event) => {
              if (searchOpen) {
                // Safari does not focus a clicked button. Hold focus here so
                // it does not drop to the top of the HUD when the box unmounts.
                event.currentTarget.focus();
                closeSearch();
              } else {
                setSearchOpen(true);
              }
            }}
            className={HEADER_ACTION}
          >
            Search these stories
          </button>
          {onPrint && (
            <button type="button" onClick={onPrint} className={HEADER_ACTION}>
              <PrinterIcon className="h-4 w-4" />
              Print the cheat sheet
            </button>
          )}
          <div className="hidden w-full flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground [&>kbd]:ml-2 [&>kbd]:rounded [&>kbd]:bg-overlay/40 [&>kbd]:px-1.5 [&>kbd]:py-0.5 [&>kbd:first-child]:ml-0 md:flex print:hidden">
            <kbd>Space</kbd> Search
            <kbd>↑↓</kbd> Navigate
            <kbd>Enter</kbd> Expand
            <kbd>P</kbd> Fallback story
            <kbd>Esc</kbd> Back
          </div>
        </header>

        {/* One scrolling column on a phone, two columns that scroll apart on a wide screen. */}
        <div
          data-testid="hud-body"
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain md:flex md:overflow-hidden print:overflow-visible"
        >
          <div className="p-4 md:flex-1 md:overflow-y-auto md:p-6">
            {searchOpen && (
              <div className="mb-4 print:hidden">
                <input
                  ref={searchInputRef}
                  type="text"
                  aria-label="Search these stories"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search stories by skill or keyword"
                  className="w-full rounded-lg border border-border bg-overlay/15 px-4 py-3 text-base text-foreground placeholder:text-muted-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>
            )}

            {missing.length > 0 && (
              <p
                className="mb-4 border-b border-border pb-3 text-sm text-muted-foreground print:hidden"
                data-testid="hud-missing"
              >
                Not on this cheat sheet yet: {listInWords(missing)}. Add{' '}
                {missing.length === 1 ? 'it' : 'them'} in Pack the proof.
              </p>
            )}

            {panicMode && packet.panicAnswer && (
              <div
                ref={fallbackRef}
                className="mb-6 rounded-xl border-2 border-love bg-love/10 p-4 md:p-6"
              >
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-foreground">Fallback story</span>
                  <button
                    type="button"
                    onClick={() => {
                      // Move focus before this panel unmounts, or it drops to body.
                      containerRef.current?.focus();
                      setPanicMode(false);
                    }}
                    className="ml-auto inline-flex min-h-11 shrink-0 items-center rounded-lg border border-border px-3 text-sm text-foreground transition-colors hover:bg-overlay/25 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring md:min-h-9 print:hidden"
                  >
                    Hide
                  </button>
                </div>
                <p className="font-display text-xl leading-relaxed text-foreground">
                  {packet.panicAnswer}
                </p>
              </div>
            )}

            <div className="space-y-3">
              {displayStories.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {searchQuery
                    ? `No story matches "${searchQuery.trim()}". Try a skill or one word.`
                    : 'No stories in the packet yet. Add one in Pack the proof.'}
                </p>
              ) : (
                displayStories.map((story, index) => {
                  const isSelected = index === selectedIndex;
                  const isExpanded = expandedId === story.id;
                  const storyContentId = `${storyIdPrefix}-story-details-${stories.indexOf(story)}`;

                  return (
                    <button
                      type="button"
                      key={story.id}
                      // A whole card shrinking under a finger reads as a jolt.
                      data-press="off"
                      aria-expanded={isExpanded}
                      aria-controls={storyContentId}
                      onClick={() => {
                        setSelectedIndex(index);
                        setExpandedId(isExpanded ? null : story.id);
                      }}
                      className={cn(
                        'w-full cursor-pointer rounded-xl border p-4 text-left transition-colors active:bg-overlay/40 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring',
                        isSelected
                          ? 'border-love bg-love/10'
                          : 'border-border bg-overlay/15 hover:bg-overlay/25'
                      )}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1 wrap-anywhere">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-full bg-love/15 px-2 py-0.5 text-xs font-semibold text-foreground">
                              {storySkillName(story.primarySkillId)}
                            </span>
                            <ReadinessPips story={story} />
                          </div>
                          <p className="mt-2 font-display text-xl font-semibold leading-snug text-foreground">
                            {story.trigger || 'Untitled'}
                          </p>
                          <p className="mt-1 font-display text-muted-foreground">{story.hook}</p>
                          {!isExpanded && firstSentence(story.play) && (
                            <p
                              className="mt-2 line-clamp-2 font-display text-foreground"
                              data-testid="hud-play"
                            >
                              <span className="font-sans text-xs text-muted-foreground">
                                What you did:{' '}
                              </span>
                              {firstSentence(story.play)}
                            </p>
                          )}
                          {!isExpanded && (story.proof || story.proofSnippet) && (
                            <p
                              className="mt-2 line-clamp-2 font-display text-foreground"
                              data-testid="hud-proof"
                            >
                              <ChartIcon className="inline h-4 w-4 text-love" />{' '}
                              {story.proof.trim() || story.proofSnippet}
                            </p>
                          )}
                        </div>
                        <div className="text-muted-foreground">
                          {isExpanded ? (
                            <svg
                              aria-hidden="true"
                              className="h-5 w-5"
                              fill="none"
                              viewBox="0 0 24 24"
                              stroke="currentColor"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M5 15l7-7 7 7"
                              />
                            </svg>
                          ) : (
                            <svg
                              aria-hidden="true"
                              className="h-5 w-5"
                              fill="none"
                              viewBox="0 0 24 24"
                              stroke="currentColor"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M19 9l-7 7-7-7"
                              />
                            </svg>
                          )}
                        </div>
                      </div>

                      <div
                        id={storyContentId}
                        hidden={!isExpanded}
                        className="mt-4 border-t border-border pt-4"
                      >
                        <div className="space-y-4">
                          <div>
                            <p className="text-xs text-muted-foreground">What you did</p>
                            <p className="mt-1 font-display text-lg leading-relaxed text-foreground">
                              {story.play}
                            </p>
                          </div>
                          <div>
                            <p className="text-xs text-muted-foreground">What happened</p>
                            <p className="mt-1 font-display text-lg leading-relaxed text-foreground">
                              {story.proof}
                            </p>
                          </div>
                          {story.questionPrompts.length > 0 && (
                            <div>
                              <p className="text-xs text-muted-foreground">
                                Questions this story answers
                              </p>
                              <ul className="mt-1 space-y-1">
                                {story.questionPrompts.map((q, i) => (
                                  <li key={i} className="text-sm text-muted-foreground">
                                    • {resolveQuestionText(q)}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          <div className="border-t border-border p-4 md:w-80 md:shrink-0 md:overflow-y-auto md:border-t-0 md:border-l md:p-6 print:bg-gray-50 print:border-gray-300">
            <h2 className="mb-3 font-display text-lg font-semibold text-foreground print:text-gray-600">
              Questions to ask them
            </h2>
            <ul className="space-y-3">
              {packet.customQuestions.filter(Boolean).map((q, i) => (
                <li key={i} className="flex items-start gap-3 text-foreground print:text-gray-800">
                  <span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-love" />
                  <span className="min-w-0 font-display leading-relaxed wrap-anywhere">{q}</span>
                </li>
              ))}
            </ul>

            {packet.customQuestions.filter(Boolean).length === 0 && (
              <p className="text-sm text-muted-foreground">
                None yet. Add two or three in Pack the proof.
              </p>
            )}

            {packet.notes && (
              <div className="mt-8">
                <h2 className="mb-3 font-display text-lg font-semibold text-foreground print:text-gray-600">
                  Notes
                </h2>
                <p className="whitespace-pre-line font-display leading-relaxed text-foreground print:text-gray-700">
                  {packet.notes}
                </p>
              </div>
            )}
          </div>
        </div>

        {!panicMode && packet.panicAnswer && (
          <footer className="border-t border-border bg-card px-4 py-2 md:px-6 print:hidden">
            <button
              type="button"
              onClick={() => setPanicMode(true)}
              className="flex min-h-11 items-center gap-2 text-sm text-foreground underline-offset-4 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring md:min-h-8"
            >
              {/* A phone has no P key to press. */}
              <span className="md:hidden">Show my fallback story</span>
              <span className="hidden md:inline">
                Press <kbd className="rounded bg-overlay/40 px-1.5 py-0.5 text-xs">P</kbd> for your
                fallback story
              </span>
            </button>
          </footer>
        )}
      </DialogContent>
    </Dialog>
  );
}
