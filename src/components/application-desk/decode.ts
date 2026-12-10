import { abortable } from '../../lib/abortable';
import { detectSkillsFromText } from '../../lib/glowup-banks';
import {
  type DecodedBullet,
  type DecodedRole,
  POSTING_ENGINE_VERSION,
} from '../../lib/glowup-store';
import { bulletsFromRequirements, type ParsedPosting } from '../../lib/posting';

/** Glow Up expects skill suggestions on each requirement; add them where missing. */
export function withSkills(bullets: DecodedBullet[]): DecodedBullet[] {
  return bullets.map((bullet) => {
    if (bullet.suggestion?.length || bullet.primarySkillId) return bullet;
    const suggestions = detectSkillsFromText(bullet.text);
    return {
      ...bullet,
      primarySkillId: suggestions[0]?.skillId ?? null,
      secondarySkillIds: suggestions.slice(1).map((s) => s.skillId),
      suggestion: suggestions,
    };
  });
}

/**
 * Read a pasted posting. The parser loads when first asked for, and the wait
 * ends: after ten seconds, or when `cancel` fires, this rejects.
 */
export async function readPosting(text: string, cancel: AbortSignal): Promise<ParsedPosting> {
  const signal = AbortSignal.any([cancel, AbortSignal.timeout(10_000)]);
  const { parsePosting } = await abortable(import('../../lib/posting/parse'), signal);
  signal.throwIfAborted();
  return parsePosting(text);
}

/** The saved role for a posting decoded for the first time. */
export function roleFromPosting(
  names: { title: string; company: string },
  raw: string,
  parsed: ParsedPosting
): Omit<DecodedRole, 'id' | 'createdAt' | 'updatedAt'> {
  return {
    jobTitle: names.title.trim(),
    company: names.company.trim(),
    rawJdText: raw,
    parsedJdText: parsed.text,
    postingEngineVersion: POSTING_ENGINE_VERSION,
    bullets: withSkills(bulletsFromRequirements(parsed.requirements, [])),
  };
}
