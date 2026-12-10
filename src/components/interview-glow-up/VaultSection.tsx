import * as React from 'react';
import {
  deleteStory,
  type GlowUpData,
  type InterviewPacket,
  packStoryWithSkill,
  toggleStoryInPacket,
  updatePacket,
} from '../../lib/glowup-store';
import { QUIET_DELETE } from '../../lib/quiet-delete';
import { cn } from '../../lib/utils';
import ConfirmButton from '../shared/ConfirmButton';
import { Button } from '../ui/button';
import { CARD_BUTTON } from './classes';
import { CheckIcon } from './icons';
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
          className="min-h-11 min-w-[200px] flex-1 rounded-lg border border-border bg-overlay/30 px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring sm:min-h-9"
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
              'min-h-11 rounded-lg border px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring sm:min-h-9',
              showUnused
                ? 'border-love bg-love/10 text-foreground'
                : 'border-border bg-overlay/30 text-muted-foreground hover:text-foreground'
            )}
          >
            Unused only
          </button>
        )}
      </div>

      {selectedIds.size > 0 && currentPacket && (
        <div className="flex flex-wrap items-center gap-3 border-y border-border py-3">
          <span className="text-sm tabular-nums text-foreground">{selectedIds.size} selected</span>
          <Button type="button" className="min-h-11 sm:min-h-9" onClick={handleBatchAddToPacket}>
            Add selected to packet
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="min-h-11 sm:min-h-9"
            onClick={() => setSelectedIds(new Set())}
          >
            Clear
          </Button>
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
                'flex min-w-0 flex-col gap-3 rounded-xl border bg-card/40 p-4 wrap-anywhere transition-colors',
                inPacket ? 'border-love' : 'border-border'
              )}
            >
              <div className="flex flex-1 items-start gap-1">
                {/* The label gives the small box a target a finger can hit. */}
                <label className="-m-3 mr-0 flex size-11 shrink-0 cursor-pointer items-center justify-center">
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
                    className="h-4 w-4 rounded accent-love"
                  />
                </label>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="text-xs font-medium text-muted-foreground">
                      {storySkillName(story.primarySkillId)}
                    </span>
                    <ReadinessPips story={story} />
                    {inPacket && (
                      <span className="flex items-center gap-1 text-xs text-foreground">
                        <CheckIcon className="h-3 w-3 text-love" />
                        In packet
                      </span>
                    )}
                  </div>
                  <p className="mt-2 font-display text-lg font-semibold leading-snug text-foreground">
                    {story.trigger || 'Untitled'}
                  </p>
                  <p className="mt-1 line-clamp-2 font-display text-base leading-snug text-muted-foreground">
                    {story.hook || story.play}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                {currentPacket &&
                  (inPacket || story.primarySkillId ? (
                    <button
                      type="button"
                      onClick={() => setData(toggleStoryInPacket(data, currentPacket.id, story.id))}
                      className={CARD_BUTTON}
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
                  className={cn('ml-auto min-h-11 px-3 py-1 text-sm sm:min-h-8', QUIET_DELETE)}
                >
                  Delete
                </ConfirmButton>
              </div>
            </div>
          );
        })}
      </div>

      {stories.length === 0 && (
        <div className="space-y-3 border-t border-border py-8">
          {data.stories.length === 0 ? (
            <>
              <h2 className="text-lg font-semibold text-foreground">Your library is empty</h2>
              <p className="max-w-prose text-sm text-muted-foreground">
                Every story you write lands here, ready to search and add to a packet.
              </p>
              {onGoToStories && (
                <Button type="button" className="min-h-11" onClick={onGoToStories}>
                  Write your first story
                </Button>
              )}
            </>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">No stories match your filters.</p>
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                onClick={() => {
                  setFilter('');
                  setSkillFilter('');
                  setShowUnused(false);
                }}
              >
                Clear filters
              </Button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
