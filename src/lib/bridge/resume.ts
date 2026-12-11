import { bulletRewrites } from '../resume-doc/rewrites';
import { isRecord } from './primitives';

/** Read here; written only by the Resume Game. */
export const RESUME_SESSION_KEY = 'resume-game-session-v2';

/**
 * The master resume's text, for tools that compare it with a posting. Read
 * only: this never writes to the Resume Game's session.
 */
export function readResumeText(): string {
  if (typeof window === 'undefined') return '';
  try {
    const raw = window.localStorage.getItem(RESUME_SESSION_KEY);
    if (!raw) return '';
    const parsed = JSON.parse(raw) as { resumeText?: unknown };
    return typeof parsed.resumeText === 'string' ? parsed.resumeText : '';
  } catch {
    return '';
  }
}

/**
 * Resume lines the visitor rewrote in the Resume Game, as the original text,
 * its new wording, and which occurrence of that line it was (counted from 0
 * in resume order), so a line that appears twice is rewritten in the right
 * place. Counted the way the Resume Game's own export counts. Read only.
 */
export function readResumeRewrites(): { original: string; improved: string; occurrence: number }[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RESUME_SESSION_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as { bullets?: unknown };
    if (!Array.isArray(parsed.bullets)) return [];
    // Every line counts toward the occurrence, edited or not, so the count
    // matches the line's place on the resume.
    const bullets = parsed.bullets.map((bullet: unknown) => {
      const { original, improved, edited } = isRecord(bullet) ? bullet : {};
      return {
        original: typeof original === 'string' ? original : '',
        improved: typeof improved === 'string' ? improved : '',
        edited: edited === true,
      };
    });
    return bulletRewrites(bullets)
      .filter((rewrite) => rewrite.improved.trim() !== rewrite.original.trim())
      .map(({ original, improved, occurrence }) => ({
        original,
        improved,
        occurrence: occurrence ?? 0,
      }));
  } catch {
    return [];
  }
}
