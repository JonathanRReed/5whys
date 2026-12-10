import * as React from 'react';
import {
  type Audience,
  getSkillName,
  packetCoverage,
  questionsToAsk,
  resolveQuestionText,
  usesStudentExamples,
} from '../../lib/glowup-banks';
import {
  type DecodedRole,
  ensurePacketForRole,
  type GlowUpData,
  type InterviewPacket,
  packStoryWithSkill,
  READINESS,
  type Story,
  toggleStoryInPacket,
  updatePacket,
} from '../../lib/glowup-store';
import { cn } from '../../lib/utils';
import WordHelp from '../shared/WordHelp';
import { Button } from '../ui/button';
import AiQuestions from './AiQuestions';
import { FIELD, SMALL_ACTION } from './classes';
import { listInWords, missingFromCheatSheet } from './InterviewHUD';
import { PrinterIcon, TargetIcon } from './icons';
import { PickSkillForPacket, ReadinessPips, storySkillName } from './StoryMarks';

type Props = {
  data: GlowUpData;
  setData: React.Dispatch<React.SetStateAction<GlowUpData>>;
  currentRole: DecodedRole | undefined;
  currentPacket: InterviewPacket | undefined;
  onLaunchHUD: () => void;
  /** Print the packet as a plain review sheet. */
  onPrint?: () => void;
  onGoToStories: () => void;
  onGoToDecode: () => void;
  audience?: Audience;
};

export default function PacketSection({
  data,
  setData,
  currentRole,
  currentPacket,
  onLaunchHUD,
  onPrint,
  onGoToStories,
  onGoToDecode,
  audience = 'student',
}: Props) {
  const student = usesStudentExamples(audience);
  const suggestedToAsk = questionsToAsk(audience);
  const [mode, setMode] = React.useState<'prep' | 'review'>('prep');

  // The packet is created with the role; this only runs for data saved before that.
  React.useEffect(() => {
    if (currentRole && !currentPacket) setData(ensurePacketForRole(data, currentRole.id));
  }, [currentRole, currentPacket, data, setData]);

  if (!currentRole || !currentPacket) {
    return (
      <div className="space-y-3 border-t border-border py-8">
        <h2 className="text-lg font-semibold text-foreground">No job decoded yet</h2>
        <p className="max-w-prose text-sm text-muted-foreground">
          The packet belongs to a job posting. Decode one first and it appears here.
        </p>
        <Button type="button" className="min-h-11" onClick={onGoToDecode}>
          Decode a job
        </Button>
      </div>
    );
  }

  const missing = missingFromCheatSheet(currentPacket);
  const coverage = packetCoverage(currentRole.bullets, data.stories, currentPacket, audience);
  const readinessName = (id: string) => READINESS.find((r) => r.id === id)?.label ?? id;
  const topStoryIdsSet = new Set(currentPacket.topStoryIds);
  const packetStories: Story[] = [];
  const otherStories: Story[] = [];
  for (const story of data.stories) {
    if (topStoryIdsSet.has(story.id)) {
      packetStories.push(story);
    } else {
      otherStories.push(story);
    }
  }

  const storiesBySkill: [string, Story[]][] = [];
  for (const story of packetStories) {
    const existing = storiesBySkill.find(([skillId]) => skillId === story.primarySkillId);
    if (existing) {
      existing[1].push(story);
    } else {
      storiesBySkill.push([story.primarySkillId, [story]]);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h2 className="text-2xl font-semibold text-foreground wrap-anywhere">
            {[currentRole.jobTitle || 'Untitled role', currentRole.company]
              .filter(Boolean)
              .join(' at ')}
          </h2>
          <p className="max-w-prose text-sm text-muted-foreground">
            {packetStories.length === 1 ? '1 story' : `${packetStories.length} stories`} in what you
            bring to the interview (the packet). Five is plenty for one interview.
          </p>
          <p className="max-w-prose text-sm text-muted-foreground">
            The one-screen cheat sheet (the HUD) shows your stories, three keywords, and a fallback
            story for the call. Open it from the bottom of this page.
          </p>
        </div>
        <div className="flex max-w-full min-w-0 flex-wrap gap-1 rounded-lg border border-border p-1">
          {(['prep', 'review'] as const).map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setMode(value)}
              aria-pressed={mode === value}
              className={cn(
                'min-h-11 rounded-md px-4 text-sm font-medium transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring sm:min-h-8',
                mode === value
                  ? 'bg-love/15 text-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {value === 'prep' ? 'Prep' : 'Review'}
            </button>
          ))}
        </div>
      </div>

      {mode === 'prep' && (
        <div className="space-y-8">
          <WordHelp words={['story', 'packet', 'hud']} />
          <div className="space-y-3">
            <h3 className="text-lg font-semibold text-foreground">Stories in this packet</h3>
            {packetStories.length === 0 ? (
              <p className="border-y border-border py-4 text-sm text-muted-foreground">
                Nothing packed yet.{' '}
                {data.stories.length > 0 ? (
                  'Add stories below, or from any story card.'
                ) : (
                  <button
                    type="button"
                    onClick={onGoToStories}
                    className="min-h-6 font-medium text-foam underline-offset-2 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    Write your first story
                  </button>
                )}
              </p>
            ) : (
              <ul className="grid gap-2 sm:grid-cols-2 print:grid-cols-1">
                {packetStories.map((story) => (
                  <li
                    key={story.id}
                    className="flex min-w-0 flex-wrap items-start justify-between gap-2 rounded-xl border border-border bg-card/40 p-3 wrap-anywhere"
                  >
                    <div className="min-w-0">
                      <span className="text-xs font-medium text-muted-foreground">
                        {storySkillName(story.primarySkillId)}
                      </span>
                      <p className="font-display text-lg leading-snug text-foreground">
                        {story.trigger || 'Untitled'}
                      </p>
                      <ReadinessPips story={story} />
                    </div>
                    <button
                      type="button"
                      onClick={() => setData(toggleStoryInPacket(data, currentPacket.id, story.id))}
                      className={SMALL_ACTION}
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {otherStories.length > 0 && (
              <details>
                <summary className="min-h-11 cursor-pointer content-center text-sm text-foreground sm:min-h-8">
                  Add from your other {otherStories.length === 1 ? 'story' : 'stories'} (
                  {otherStories.length})
                </summary>
                <ul className="mt-2 grid gap-x-6 sm:grid-cols-2">
                  {otherStories.map((story) => (
                    <li
                      key={story.id}
                      className="flex min-w-0 flex-wrap items-start justify-between gap-2 border-t border-border py-3 wrap-anywhere"
                    >
                      <div className="min-w-0">
                        <span className="text-xs text-muted-foreground">
                          {storySkillName(story.primarySkillId)}
                        </span>
                        <p className="mt-1 font-display text-foreground">
                          {story.trigger || 'Untitled'}
                        </p>
                      </div>
                      {story.primarySkillId ? (
                        <button
                          type="button"
                          onClick={() =>
                            setData(toggleStoryInPacket(data, currentPacket.id, story.id))
                          }
                          className={cn(SMALL_ACTION, 'border border-border px-4 text-foreground')}
                        >
                          Add
                        </button>
                      ) : (
                        <PickSkillForPacket
                          story={story}
                          onPick={(skillId) =>
                            setData(packStoryWithSkill(data, currentPacket.id, story.id, skillId))
                          }
                        />
                      )}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </div>

          {coverage.rows.length > 0 && (
            <section
              aria-labelledby="competency-title"
              className="space-y-3 border-t border-border pt-6"
              data-testid="competency-view"
            >
              <h3 id="competency-title" className="text-lg font-semibold text-foreground">
                What each requirement asks of you
              </h3>
              <p className="text-sm text-foreground" data-testid="packet-coverage">
                {coverage.total === 0
                  ? 'No requirement line has a skill picked yet, so no story can be matched to one.'
                  : `Stories in this packet answer ${coverage.covered} of ${coverage.total} ${coverage.total === 1 ? 'requirement' : 'requirements'}${
                      coverage.covered > 0
                        ? `: ${READINESS.map((r) => `${coverage.byReadiness[r.id]} ${r.label.toLowerCase()}`).join(', ')}.`
                        : '.'
                    }`}
              </p>
              <p className="max-w-prose text-xs leading-relaxed text-muted-foreground">
                Only stories packed for this job count here.
                {coverage.untagged > 0
                  ? ` ${coverage.untagged} ${coverage.untagged === 1 ? 'line has' : 'lines have'} no skill picked; pick one on Decode the job to match a story.`
                  : ''}{' '}
                "Skills with no story yet" on Decode the job counts every story in your library.
              </p>
              <ul className="divide-y divide-border border-y border-border">
                {coverage.rows.map((row) => (
                  <li key={row.bulletId}>
                    <details className="py-3">
                      <summary className="cursor-pointer">
                        <span className="text-sm text-foreground">{row.requirement}</span>
                        <span className="mt-1 block text-xs text-muted-foreground">
                          {row.skillId ? getSkillName(row.skillId) : 'No skill picked'}
                        </span>
                        <span
                          className={cn(
                            'block text-xs',
                            row.story ? 'text-foreground' : 'text-muted-foreground'
                          )}
                        >
                          {row.story
                            ? `Your story: ${row.story.trigger || 'Untitled'} (${readinessName(row.readiness ?? 'solid')})`
                            : 'No packed story answers this yet'}
                        </span>
                      </summary>
                      {row.question ? (
                        <dl className="mt-3 max-w-prose space-y-2 text-sm leading-relaxed">
                          <div>
                            <dt className="text-xs text-muted-foreground">
                              A question they could ask
                            </dt>
                            <dd className="text-foreground">{row.question.text}</dd>
                          </div>
                          <div>
                            <dt className="text-xs text-muted-foreground">A strong answer shows</dt>
                            <dd className="text-foreground">{row.question.strongAnswer}</dd>
                          </div>
                          <div>
                            <dt className="text-xs text-muted-foreground">A common mistake</dt>
                            <dd className="text-foreground">{row.question.commonMistake}</dd>
                          </div>
                        </dl>
                      ) : (
                        <p className="mt-3 text-xs text-muted-foreground">
                          {row.skillId
                            ? 'No question in the bank fits this skill yet.'
                            : 'Pick a skill for this line on Decode the job to see a question for it.'}
                        </p>
                      )}
                    </details>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <div className="space-y-3 border-t border-border pt-6">
            <h3 className="text-lg font-semibold text-foreground">About the employer</h3>
            <div>
              <label
                htmlFor="packet-keywords"
                className="mb-1 block text-sm font-medium text-foreground"
              >
                Three keywords for the top of the HUD
              </label>
              <p className="mb-1 text-xs text-muted-foreground">
                Words you want to remember to bring up. Separate them with commas.
              </p>
              <input
                id="packet-keywords"
                type="text"
                value={currentPacket.companyIntel?.keywords.join(', ') ?? ''}
                onChange={(e) => {
                  const keywords = e.target.value
                    .split(',')
                    .map((k) => k.trim())
                    .filter(Boolean)
                    .slice(0, 3);
                  setData(
                    updatePacket(data, currentPacket.id, {
                      companyIntel: {
                        ...(currentPacket.companyIntel ?? { keywords: [], notes: '', links: [] }),
                        keywords,
                      },
                    })
                  );
                }}
                placeholder={
                  student
                    ? 'For example: community, reliable, organized'
                    : 'For example: on-time, accuracy, client service'
                }
                className={FIELD}
              />
            </div>
            <div>
              <label
                htmlFor="packet-notes"
                className="mb-1 block text-sm font-medium text-foreground"
              >
                Notes: why this employer, why you
              </label>
              <p className="mb-1 text-xs text-muted-foreground">
                What draws you to this place and this team, and why you fit.
              </p>
              <textarea
                id="packet-notes"
                value={currentPacket.notes}
                onChange={(e) =>
                  setData(updatePacket(data, currentPacket.id, { notes: e.target.value }))
                }
                placeholder="What draws you to this role? What makes you a good fit?"
                rows={3}
                className={FIELD}
              />
            </div>
          </div>

          <div className="border-t border-border pt-6">
            <label
              htmlFor="packet-panic"
              className="mb-1 block font-display text-lg font-semibold text-foreground"
            >
              If you blank: a fallback story
            </label>
            <p className="mb-1 text-xs text-muted-foreground">
              One story you know well enough to tell if your mind goes blank.
            </p>
            <textarea
              id="packet-panic"
              value={currentPacket.panicAnswer ?? ''}
              onChange={(e) =>
                setData(updatePacket(data, currentPacket.id, { panicAnswer: e.target.value }))
              }
              placeholder={
                student
                  ? 'The story you could tell in your sleep: a project, a shift, a club event...'
                  : 'The story you could tell in your sleep: a hard shift, a fix, a customer...'
              }
              rows={2}
              className={FIELD}
            />
          </div>

          <div className="space-y-3 border-t border-border pt-6">
            <h3 className="text-lg font-semibold text-foreground">Questions to ask them</h3>
            <p className="text-xs text-muted-foreground">
              Good questions show interest and help you decide whether you want the job.
            </p>
            <div className="space-y-2">
              {(currentPacket.customQuestions.length > 0
                ? currentPacket.customQuestions
                : ['']
              ).map((q, i) => (
                <div key={i} className="flex gap-2">
                  <input
                    type="text"
                    value={q}
                    onChange={(e) => {
                      const updated = [...currentPacket.customQuestions];
                      updated[i] = e.target.value;
                      setData(updatePacket(data, currentPacket.id, { customQuestions: updated }));
                    }}
                    placeholder="Your question..."
                    aria-label={`Question to ask ${i + 1}`}
                    className={cn(FIELD, 'min-w-0 flex-1')}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const updated = currentPacket.customQuestions.filter((_, j) => j !== i);
                      setData(updatePacket(data, currentPacket.id, { customQuestions: updated }));
                    }}
                    aria-label={`Remove question ${i + 1}`}
                    className={cn(SMALL_ACTION, 'min-w-11 shrink-0 text-lg sm:min-w-8')}
                  >
                    &times;
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={() => {
                  setData(
                    updatePacket(data, currentPacket.id, {
                      customQuestions: [...currentPacket.customQuestions, ''],
                    })
                  );
                }}
                className={cn(SMALL_ACTION, '-ml-2 text-foam hover:text-foam')}
              >
                + Add question
              </button>
            </div>
            {suggestedToAsk.some((q) => !currentPacket.customQuestions.includes(q)) && (
              <div className="space-y-1">
                <span className="text-xs text-muted-foreground">Suggestions (press to add):</span>
                <div className="-ml-2 flex flex-col items-start">
                  {suggestedToAsk
                    .filter((q) => !currentPacket.customQuestions.includes(q))
                    .map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => {
                          setData(
                            updatePacket(data, currentPacket.id, {
                              customQuestions: [...currentPacket.customQuestions, q],
                            })
                          );
                        }}
                        className={cn(SMALL_ACTION, 'justify-start py-1 text-left')}
                      >
                        + {q}
                      </button>
                    ))}
                </div>
              </div>
            )}
          </div>

          <AiQuestions setData={setData} role={currentRole} packet={currentPacket} />

          <div className="flex flex-col items-start gap-3 border-t border-border pt-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <h3 className="text-lg font-semibold text-foreground">Ready for the interview?</h3>
              <p className="max-w-prose text-sm text-muted-foreground">
                Give the cheat sheet a last look before the call, or keep it open during it.
              </p>
              {missing.length > 0 && (
                <p className="mt-1 text-sm text-foreground" data-testid="packet-hud-missing">
                  Not on your cheat sheet yet: {listInWords(missing)}.
                </p>
              )}
            </div>
            <Button
              type="button"
              className="min-h-11 shrink-0"
              onClick={onLaunchHUD}
              data-guide="packet-hud"
            >
              <TargetIcon className="h-4 w-4" />
              Open the cheat sheet (HUD)
            </Button>
          </div>
        </div>
      )}

      {mode === 'review' && (
        <div className="space-y-6">
          {packetStories.length === 0 ? (
            <div className="space-y-1 border-y border-border py-6">
              <h3 className="text-lg font-semibold text-foreground">
                No stories in the packet yet
              </h3>
              <p className="text-sm text-muted-foreground">
                Switch to Prep to add stories, or write one in Build stories.
              </p>
            </div>
          ) : (
            <>
              <p className="max-w-prose text-sm text-muted-foreground">
                To practice: read the question, answer out loud from the story's Trigger (its short
                name), then check what you said against the Play and Proof.
              </p>
              {storiesBySkill.map(([skillId, skillStories]) => (
                <div key={skillId} className="space-y-4 border-t border-border pt-6">
                  <h3 className="text-lg font-semibold text-foreground">
                    {storySkillName(skillId)}
                  </h3>
                  {skillStories.map((story) => (
                    <div key={story.id} className="max-w-prose space-y-2 wrap-anywhere">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <p className="font-display text-xl font-semibold text-foreground">
                          {story.trigger || 'Untitled'}
                        </p>
                        <ReadinessPips story={story} />
                      </div>
                      {story.questionPrompts.length > 0 && (
                        <ul className="space-y-1">
                          {story.questionPrompts.map((q, i) => (
                            <li key={i} className="text-sm font-medium text-foreground">
                              Q: {resolveQuestionText(q)}
                            </li>
                          ))}
                        </ul>
                      )}
                      <p className="font-display text-muted-foreground">{story.hook}</p>
                      {story.play && (
                        <p className="font-display text-lg leading-relaxed text-foreground">
                          <span className="font-sans text-xs text-muted-foreground">Play:</span>{' '}
                          {story.play}
                        </p>
                      )}
                      {(story.proof.trim() || story.proofSnippet.trim()) && (
                        <p className="font-display text-lg leading-relaxed text-foreground">
                          <span className="font-sans text-xs text-muted-foreground">Proof:</span>{' '}
                          {story.proof.trim() || story.proofSnippet}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              ))}
              {currentPacket.customQuestions.filter(Boolean).length > 0 && (
                <div className="space-y-2 border-t border-border pt-6">
                  <h3 className="text-lg font-semibold text-foreground">Questions to ask them</h3>
                  <ul className="space-y-1">
                    {currentPacket.customQuestions.filter(Boolean).map((q, i) => (
                      <li key={i} className="flex items-start gap-3 font-display text-foreground">
                        <span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-love" />
                        <span className="min-w-0 wrap-anywhere">{q}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {currentPacket.panicAnswer && (
                <div className="max-w-prose space-y-2 border-t border-border pt-6">
                  <h3 className="text-lg font-semibold text-foreground">Fallback story</h3>
                  <p className="font-display text-lg leading-relaxed text-foreground">
                    {currentPacket.panicAnswer}
                  </p>
                </div>
              )}
            </>
          )}
        </div>
      )}

      <div className="flex flex-col items-start gap-2 border-t border-border pt-6">
        <Button
          type="button"
          variant="outline"
          className="min-h-11 sm:min-h-9"
          onClick={() => (onPrint ? onPrint() : window.print())}
          aria-describedby="packet-print-note"
        >
          <PrinterIcon className="h-4 w-4" />
          Print or save as PDF
        </Button>
        <p id="packet-print-note" className="text-xs text-muted-foreground">
          Prints the role, each story in full, your keywords, and your questions to ask.
        </p>
      </div>
    </div>
  );
}
