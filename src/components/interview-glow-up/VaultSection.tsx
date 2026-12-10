import * as React from 'react';
import {
  deleteStory,
  type GlowUpData,
  type InterviewPacket,
  packStoryWithSkill,
  toggleStoryInPacket,
  updatePacket,
} from '../../lib/glowup-store';
import { cn } from '../../lib/utils';
import ConfirmButton from '../shared/ConfirmButton';
import { ArchiveIcon, CheckIcon } from './icons';
import SkillSelect from './SkillSelect';
import { PickSkillForPacket, ReadinessPips, storySkillName } from './StoryMarks';

type Props = {
  data: GlowUpData;
  setData: React.Dispatch<React.SetStateAction<GlowUpData>>;
  currentPacket: InterviewPacket | undefined;
  /** Opens Build stories, where the first story is written. */
  onGoToStories?: () => void;
};

export default function VaultSection({ data, setData, currentPacket, onGoToStories }: Props) {
  const [filter, setFilter] = React.useState('');
  const [skillFilter, setSkillFilter] = React.useState('');
  const [showUnused, setShowUnused] = React.useState(false);
  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(new Set());

  let stories = [...data.stories].sort((a, b) => (b.lastUsedAt ?? 0) - (a.lastUsedAt ?? 0));

  if (skillFilter) {
    stories = stories.filter(
      (s) => s.primarySkillId === skillFilter || s.otherSkillIds.includes(skillFilter)
    );
  }
  if (filter) {
    const lower = filter.toLowerCase();
    stories = stories.filter(
      (s) =>
        s.play.toLowerCase().includes(lower) ||
        s.proof.toLowerCase().includes(lower) ||
        s.hook.toLowerCase().includes(lower) ||
        s.trigger.toLowerCase().includes(lower)
    );
  }
  if (showUnused && currentPacket) {
    const usedIds = new Set(currentPacket.topStoryIds);
    stories = stories.filter((s) => !usedIds.has(s.id));
  }

  // The packet lines stories up by skill, so these wait for one.
  const unskilled = data.stories.filter((s) => selectedIds.has(s.id) && !s.primarySkillId);

  const handleBatchAddToPacket = () => {
    if (!currentPacket || selectedIds.size === 0) return;

    const topStoryIdsSet = new Set(currentPacket.topStoryIds);
    const newIds = Array.from(selectedIds).filter(
      (id) => !topStoryIdsSet.has(id) && !unskilled.some((story) => story.id === id)
    );
    const newIdsSet = new Set(newIds);
    const updatedData = updatePacket(data, currentPacket.id, {
      topStoryIds: [...currentPacket.topStoryIds, ...newIds],
    });
    const finalData = {
      ...updatedData,
      stories: updatedData.stories.map((s) =>
        newIdsSet.has(s.id) ? { ...s, lastUsedAt: Date.now() } : s
      ),
    };
    setData(finalData);
    setSelectedIds(new Set());
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3">
        <input
          type="text"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Search stories..."
          aria-label="Search stories"
          className="flex-1 min-w-[200px] rounded-lg border border-border/50 bg-overlay/30 px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-hidden focus-visible:ring-2 focus-visible:ring-foam focus-visible:ring-offset-2"
        />
        <SkillSelect
          value={skillFilter || null}
          onChange={(skillId) => setSkillFilter(skillId ?? '')}
          placeholder="All skills"
          aria-label="Filter stories by skill"
        />
        {currentPacket && (
          <button
            type="button"
            onClick={() => setShowUnused(!showUnused)}
            aria-pressed={showUnused}
            className={cn(
              'rounded-lg border px-3 py-2 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-foam focus-visible:ring-offset-2',
              showUnused
                ? 'border-foam/50 bg-foam/15 text-foam'
                : 'border-border/50 bg-overlay/30 text-muted-foreground hover:text-foreground'
            )}
          >
            Unused only
          </button>
        )}
      </div>

      {selectedIds.size > 0 && currentPacket && (
        <div className="flex flex-wrap items-center gap-3 border-y border-border/40 py-3">
          <span className="text-sm text-foreground">{selectedIds.size} selected</span>
          <button
            type="button"
            onClick={handleBatchAddToPacket}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-foam focus-visible:ring-offset-2"
          >
            Add to Packet
          </button>
          <button
            type="button"
            onClick={() => setSelectedIds(new Set())}
            className="rounded-lg border border-border/50 bg-overlay/30 px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-overlay/50 focus-visible:ring-2 focus-visible:ring-foam focus-visible:ring-offset-2"
          >
            Clear
          </button>
          {unskilled.length > 0 && (
            <p className="w-full text-xs text-muted-foreground">
              {unskilled.length === 1
                ? '1 selected story has no skill yet and stays out.'
                : `${unskilled.length} selected stories have no skill yet and stay out.`}{' '}
              Pick the skill on its card to add it.
            </p>
          )}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {stories.map((story) => {
          const inPacket = currentPacket?.topStoryIds.includes(story.id);
          return (
            <div
              key={story.id}
              className={cn(
                'min-w-0 rounded-xl border bg-card/40 p-4 wrap-anywhere transition-colors',
                inPacket ? 'border-love/60' : 'border-border/60'
              )}
            >
              <div className="flex items-start gap-2">
                <input
                  type="checkbox"
                  aria-label={`Select story: ${story.trigger || 'Untitled'}`}
                  checked={selectedIds.has(story.id)}
                  onChange={(e) => {
                    const newSet = new Set(selectedIds);
                    if (e.target.checked) newSet.add(story.id);
                    else newSet.delete(story.id);
                    setSelectedIds(newSet);
                  }}
                  className="mt-1 h-4 w-4 shrink-0 rounded accent-foam"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="text-xs font-medium text-muted-foreground">
                      {storySkillName(story.primarySkillId)}
                    </span>
                    {inPacket && (
                      <span className="flex items-center gap-1 text-xs text-foreground">
                        <CheckIcon className="h-3 w-3" />
                        in packet
                      </span>
                    )}
                  </div>
                  <p className="mt-2 text-sm font-medium text-foreground">
                    {story.trigger || 'Untitled'}
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground line-clamp-2">
                    {story.hook || story.play}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <ReadinessPips story={story} />
                    {currentPacket &&
                      (inPacket || story.primarySkillId ? (
                        <button
                          type="button"
                          onClick={() =>
                            setData(toggleStoryInPacket(data, currentPacket.id, story.id))
                          }
                          className={cn(
                            'rounded-lg border px-3 py-1 text-xs text-foreground transition-colors hover:bg-overlay/50 focus-visible:ring-2 focus-visible:ring-foam focus-visible:ring-offset-2',
                            inPacket ? 'border-love/60' : 'border-border/60'
                          )}
                        >
                          {inPacket ? 'Remove from packet' : 'Add to packet'}
                        </button>
                      ) : (
                        <PickSkillForPacket
                          story={story}
                          onPick={(skillId) =>
                            setData(packStoryWithSkill(data, currentPacket.id, story.id, skillId))
                          }
                        />
                      ))}
                    <ConfirmButton
                      confirmLabel="Delete for good?"
                      onConfirm={() => setData(deleteStory(data, story.id))}
                      aria-label={`Delete story: ${story.trigger || 'Untitled'}`}
                      className="px-3 py-1 text-xs"
                    >
                      Delete
                    </ConfirmButton>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {stories.length === 0 && (
        <div className="rounded-xl border border-dashed border-border/40 p-8 text-center">
          {data.stories.length === 0 ? (
            <>
              <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-foam/10">
                <ArchiveIcon className="h-6 w-6 text-foam" />
              </div>
              <p className="text-sm font-medium text-foreground">Your library is empty</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Every story you write lands here, ready to search and add to a packet.
              </p>
              {onGoToStories && (
                <button
                  type="button"
                  onClick={onGoToStories}
                  className="mt-4 inline-flex min-h-11 items-center rounded-lg bg-foam px-4 py-2 text-sm font-semibold text-background transition-colors hover:bg-foam/90 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-foam focus-visible:ring-offset-2"
                >
                  Write your first story
                </button>
              )}
            </>
          ) : (
            <div className="space-y-3">
              <p className="text-muted-foreground">No stories match your filters.</p>
              <button
                type="button"
                onClick={() => {
                  setFilter('');
                  setSkillFilter('');
                  setShowUnused(false);
                }}
                className="inline-flex min-h-11 items-center rounded-lg border border-border/60 px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-overlay/40 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-foam"
              >
                Clear filters
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
