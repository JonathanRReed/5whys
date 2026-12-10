import { getSkillName } from '../../lib/glowup-banks';
import type { Story } from '../../lib/glowup-store';
import SkillSelect from './SkillSelect';

export { ReadinessPips } from './ReadinessPips';

/** A story can be saved before its skill is chosen. */
export const storySkillName = (skillId: string) => getSkillName(skillId) || 'No skill yet';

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
