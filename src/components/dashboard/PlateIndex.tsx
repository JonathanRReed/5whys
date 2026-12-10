import type * as React from 'react';
import { shortDate } from '../../lib/applications';
import type { ApplicationSummary, CareerDashboardData } from '../../lib/career-bridge';
import { PLATES, type PlateAccent, type PlateId } from '../../lib/plates';
import { cn } from '../../lib/utils';

// Spelled out so Tailwind sees each class.
const ACCENT_TEXT: Record<PlateAccent, string> = {
  foam: 'text-foam',
  gold: 'text-gold',
  iris: 'text-iris',
  love: 'text-love',
  lichen: 'text-lichen',
  madder: 'text-madder',
};

const EMPTY_LINE: Record<PlateId, string> = {
  'five-whys': 'Dig past your first answer.',
  'resume-game': 'Score and rewrite bullets.',
  networking: 'Time and rate your intro.',
  interview: 'Write real interview stories.',
  application: 'Work one posting from start to send.',
  pay: 'Compare offers in plain numbers.',
};

/** Above the whole-entry link, so a second link inside an entry can be pressed. */
const inner = 'relative z-10 font-medium text-foreground underline underline-offset-4';

interface Specimen {
  /** What the visitor made, in their words. */
  words?: string | null;
  notes?: React.ReactNode[];
}

// Cut at a word, and drop its punctuation so a full stop never meets the ellipsis.
const clip = (text: string) =>
  text.length > 180 ? `${text.slice(0, 180).replace(/[\s.,;:]+\S*$/, '')}…` : text;

function reflection(data: CareerDashboardData): Specimen | null {
  const why = data.reflection;
  if (!why) return null;
  const notes: React.ReactNode[] = [];
  if (why.whyStatement && why.latestTopic) notes.push(why.latestTopic);
  if (why.whyStatement && why.rootReason) {
    notes.push(
      <>
        Root reason, in your words: <span className="italic text-foreground">{why.rootReason}</span>
      </>
    );
  }
  if (why.unsavedComplete) {
    notes.push(
      <>
        Current reflection on {why.draftTopic || 'career direction'} is complete but not yet saved
        as a snapshot.{' '}
        <a href="/career/" className={inner}>
          Save it
        </a>
      </>
    );
  } else if (why.hasDraft) {
    notes.push(`A reflection in progress on ${why.draftTopic || 'career direction'}.`);
  }
  return why.whyStatement || notes.length ? { words: why.whyStatement, notes } : null;
}

function resume(data: CareerDashboardData): Specimen | null {
  const saved = data.resume;
  if (!saved || !(saved.hasDraft || saved.bulletCount)) return null;
  const words = data.specimens.bullet;
  const notes: React.ReactNode[] = [];
  if (saved.needsRescan) {
    notes.push('Saved resume results need a fresh analysis before their scores can guide you.');
  } else if (words) {
    notes.push('Your highest-scoring line.');
  } else {
    notes.push('A resume draft, not reviewed yet.');
  }
  return { words, notes };
}

function networking(data: CareerDashboardData): Specimen | null {
  const practice = data.networking;
  if (!practice) return null;
  if (practice.intro) {
    return {
      words: clip(practice.intro.text),
      notes: [
        practice.intro.from === 'draft'
          ? 'Your introduction draft.'
          : 'What you said in your latest round.',
      ],
    };
  }
  if (practice.sessionCount) {
    return { words: practice.latestScenario, notes: ['Your latest practice round.'] };
  }
  return practice.versionCount ? { notes: ['Saved introduction notes.'] } : null;
}

function interview(data: CareerDashboardData): Specimen | null {
  const prep = data.glowup;
  if (!prep) return null;
  if (prep.storyCount) {
    return { words: data.specimens.story, notes: ['Your latest interview story.'] };
  }
  if (prep.answerCount) return { notes: ['An interview answer you kept.'] };
  return prep.roleCount
    ? { words: prep.currentRoleTitle, notes: ['Prep started for a posting.'] }
    : null;
}

const standing = (app: ApplicationSummary) =>
  app.setAside
    ? 'Set aside.'
    : app.sentOn
      ? `Sent ${shortDate(app.sentOn)}.`
      : app.deadline
        ? `Due ${shortDate(app.deadline)}.`
        : 'No deadline set.';

function desk(data: CareerDashboardData): Specimen | null {
  const app = data.applications.find((entry) => entry.isActive) ?? data.applications[0];
  if (!app) return null;
  return {
    words: app.company ? `${app.title} at ${app.company}` : app.title,
    notes: [standing(app)],
  };
}

function pay(data: CareerDashboardData): Specimen | null {
  const offer = data.specimens.offer;
  if (!offer) return null;
  const label = offer.includesGuaranteedBonus
    ? 'Pay with the guaranteed bonus, before taxes.'
    : 'Base pay before taxes.';
  return { words: offer.total, notes: [`${offer.name}. ${label}`] };
}

const SPECIMENS = [reflection, resume, networking, interview, desk, pay];

/**
 * The six plates as an index, like the front of a field notebook: each shows
 * something the visitor made there, or that nothing is saved yet. Reads only.
 */
export default function PlateIndex({ data }: { data: CareerDashboardData | null }) {
  return (
    <ul className="grid gap-x-12 lg:grid-cols-2" data-testid="plate-index">
      {PLATES.map((plate, index) => {
        const specimen = data ? SPECIMENS[index](data) : null;
        return (
          <li
            key={plate.href}
            className="relative flex min-w-0 flex-col gap-2 border-t border-border py-5 sm:flex-row sm:gap-4"
          >
            <span
              aria-hidden="true"
              className={cn(
                'font-display text-3xl font-light leading-none sm:w-12',
                ACCENT_TEXT[plate.accent]
              )}
            >
              {plate.numeral}
            </span>
            <div className="min-w-0 flex-1 space-y-1.5">
              <h3 className="font-sans text-sm font-medium text-muted-foreground">
                <a
                  href={plate.href}
                  className="underline-offset-4 after:absolute after:inset-0 hover:text-foreground hover:underline focus-visible:outline-hidden focus-visible:after:rounded-md focus-visible:after:ring-2 focus-visible:after:ring-ring"
                >
                  {plate.name}
                </a>
              </h3>
              {specimen ? (
                <>
                  {specimen.words && (
                    <p className="font-display text-xl leading-snug text-foreground wrap-anywhere">
                      {specimen.words}
                    </p>
                  )}
                  {specimen.notes?.map((note, at) => (
                    <p
                      // biome-ignore lint/suspicious/noArrayIndexKey: a short fixed list per plate
                      key={at}
                      className="text-xs leading-relaxed text-muted-foreground wrap-anywhere"
                    >
                      {note}
                    </p>
                  ))}
                </>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Nothing saved yet. {EMPTY_LINE[plate.id]}
                </p>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
