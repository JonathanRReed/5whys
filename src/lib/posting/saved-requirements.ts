import type { DecodedBullet } from '../glowup-store';
import {
  isPostingSection,
  isSourceSpan,
  type PostingRequirement,
  type RequirementStatus,
} from './types';

function statusOf(bullet: DecodedBullet): RequirementStatus {
  if (bullet.status === 'ignored') return 'dismissed';
  return bullet.confirmed ? 'confirmed' : 'suggested';
}

/** Reads a saved Glow Up bullet as a requirement. Old bullets come back `unclassified` with no span. */
export function bulletToRequirement(bullet: DecodedBullet): PostingRequirement {
  return {
    id: bullet.id,
    text: bullet.text,
    section: isPostingSection(bullet.section) ? bullet.section : 'unclassified',
    status: statusOf(bullet),
    origin: bullet.origin === 'student' ? 'student' : 'parsed',
    span: isSourceSpan(bullet.sourceSpan) ? bullet.sourceSpan : null,
  };
}

export function requirementsFromBullets(bullets: DecodedBullet[]): PostingRequirement[] {
  return bullets.map(bulletToRequirement);
}
