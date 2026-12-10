import { getSkillName } from '../../lib/glowup-banks';
import { READINESS, readinessLabel, readinessOf, type Story } from '../../lib/glowup-store';
import { isRealAnswer } from '../../lib/non-answer';
import { cn } from '../../lib/utils';
import SkillSelect from './SkillSelect';

/** A story can be saved before its skill is chosen. */
export const storySkillName = (skillId: string) => getSkillName(skillId) || 'No skill yet';

/**
 * Readiness as three pips: one for rough, two for solid, three for rehearsed,
 * none until something real is written. The word beside them says the same.
 */
export function ReadinessPips({ story }: { story: Story }) {
  const written = isRealAnswer(story.play);
  const filled = written ? READINESS.findIndex((r) => r.id === readinessOf(story)) + 1 : 0;
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
      <span aria-hidden="true" className="inline-flex gap-1" data-pips={filled}>
        {READINESS.map((step, index) => (
          <span
            key={step.id}
            className={cn('size-2 rounded-full border border-love', index < filled && 'bg-love')}
          />
        ))}
      </span>
      {written ? readinessLabel(story) : 'Not written yet'}
    </span>
  );
}

/**
 * "Add to packet" for a story with no skill yet: the packet lines stories up
 * by skill, so picking one is what adds it.
 */
export function PickSkillForPacket({
  story,
  first,
  onPick,
}: {
  story: Story;
  /** Skills the current posting tests, listed first. */
  first?: readonly string[];
  onPick: (skillId: string) => void;
}) {
  return (
    <SkillSelect
      value={null}
      onChange={(skillId) => skillId && onPick(skillId)}
      placeholder="Pick a skill to add"
      aria-label={`Add to packet: pick the skill ${story.trigger || 'Untitled'} proves`}
      className="text-xs"
      resetAfterSelect
      first={first}
    />
  );
}
