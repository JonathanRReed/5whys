/**
 * The checks that stand between an application and sending it, shared by the
 * desk and the dashboard. They read the posting's wording, so the dashboard
 * loads this module only when there is something written to check.
 */
import type { LetterDraft, QualificationRow } from '../../lib/application-desk';
import {
  conditionWarnings,
  countWord,
  findPlaceholders,
  letterText,
  runSendChecks,
  type SendCheck,
} from '../../lib/desk-checks';
import { type PostingRequirement, splitConditions } from '../../lib/posting';

/**
 * What still stands between this application and sending it, as the words
 * "Mark as sent" arms with, or null when nothing does. Only checks that
 * failed count: a letter not written at all is the visitor's choice.
 */
export function sendBlocker(
  letter: LetterDraft,
  checks: readonly SendCheck[],
  warnings: readonly string[]
): string | null {
  const placeholders = findPlaceholders(
    [letter.recipient, letterText(letter), letter.sender].join('\n')
  );
  if (placeholders.length > 0) return `The letter still has ${placeholders[0]}.`;
  if (warnings.length > 0) return warnings[0];
  const failed = checks.filter((check) => check.passed === false);
  if (failed.length === 1) return `"${failed[0].label}" is not done yet.`;
  if (failed.length > 1) return `${countWord(failed.length)} checks are not done yet.`;
  return null;
}

/** The checks and condition warnings for one application, as Before you send shows them. */
export function sendState(
  letter: LetterDraft,
  title: string,
  company: string,
  requirements: PostingRequirement[],
  rows: readonly QualificationRow[]
) {
  const checks = runSendChecks({ letter, title, company, requirements });
  const { conditions } = splitConditions(requirements.filter((r) => r.status === 'confirmed'));
  const warnings = conditionWarnings(conditions, rows);
  return { checks, warnings, blocker: sendBlocker(letter, checks, warnings) };
}
