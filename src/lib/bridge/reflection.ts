import {
  computeSynthesis,
  ensureResponsesLength,
  lensOf,
  normalizeSnapshot,
  readOutcome,
  type Track,
  validRootIndex,
  HISTORY_KEY as WHY_HISTORY_KEY,
  SESSION_KEY as WHY_SESSION_KEY,
  type WhyOutcome,
  type WhySnapshot,
} from '../../components/career-5whys/shared';
import { isRecord, readJson } from './primitives';

export interface WhySession extends WhyOutcome {
  track: Track;
  topic: string;
  responses: string[];
  rootIndex?: number;
  /** Set when the chain started from an experience rather than a role or interest. */
  start?: 'experience';
}

export function readCareer5Whys(): { session: WhySession | null; snapshots: WhySnapshot[] } {
  const sessionRaw = readJson<Partial<WhySession>>(WHY_SESSION_KEY);
  const historyRaw = readJson<unknown[]>(WHY_HISTORY_KEY);
  const session: WhySession | null =
    sessionRaw && isRecord(sessionRaw)
      ? {
          track: sessionRaw.track === 'interest' ? 'interest' : 'career',
          topic: typeof sessionRaw.topic === 'string' ? sessionRaw.topic : '',
          responses: ensureResponsesLength(sessionRaw.responses),
          // Which answer the visitor chose as the real reason, when they chose one.
          rootIndex: validRootIndex((sessionRaw as { rootIndex?: unknown }).rootIndex),
          ...((sessionRaw as { start?: unknown }).start === 'experience'
            ? { start: 'experience' as const }
            : {}),
          ...readOutcome(sessionRaw as Record<string, unknown>),
        }
      : null;
  const snapshots = Array.isArray(historyRaw)
    ? (historyRaw.map((entry) => normalizeSnapshot(entry)).filter(Boolean) as WhySnapshot[])
    : [];
  return { session, snapshots };
}

/**
 * The synthesis of the session as the Five Whys shows it: a chain started
 * from an experience is read with the experience questions and next steps,
 * not the interest ones it is stored under.
 */
export function sessionSynthesisOf(session: WhySession) {
  return computeSynthesis(session.responses, session.topic, lensOf(session), session.rootIndex);
}

/** A finished reflection another tool can offer back to the visitor. */
export type ReflectionForReuse = {
  topic: string;
  /** The visitor's own statement, or their root reason when they wrote none. */
  statement: string;
  mustOffer: string;
  fromExperience: boolean;
};

function reuseOf(entry: WhySession): ReflectionForReuse | null {
  const synthesis = computeSynthesis(entry.responses, entry.topic, lensOf(entry), entry.rootIndex);
  if (!synthesis.isComplete) return null;
  const statement = entry.statement?.trim() || synthesis.root;
  if (!statement) return null;
  return {
    topic: entry.topic.trim(),
    statement,
    mustOffer: entry.mustOffer?.trim() ?? '',
    fromExperience: entry.start === 'experience',
  };
}

/**
 * The finished reflection to offer in another tool: the session on screen in
 * the Five Whys when it is complete, otherwise the newest saved snapshot that
 * is. Null when there is none. Read only.
 */
export function readReflectionForReuse(): ReflectionForReuse | null {
  try {
    const why = readCareer5Whys();
    for (const entry of [...(why.session ? [why.session] : []), ...why.snapshots]) {
      const found = reuseOf(entry);
      if (found) return found;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * The reason the visitor reached in the Five Whys, in their words, with the
 * topic it was about: from the latest saved snapshot, or a finished session.
 * Null when there is none. Read only.
 */
export function readReflectionReason(): { reason: string; topic: string } | null {
  try {
    const why = readCareer5Whys();
    const latest = why.snapshots[0];
    if (latest?.rootReason?.trim()) {
      return { reason: latest.rootReason.trim(), topic: latest.topic.trim() };
    }
    if (!why.session) return null;
    const synthesis = sessionSynthesisOf(why.session);
    return synthesis.isComplete && synthesis.root.trim()
      ? { reason: synthesis.root.trim(), topic: why.session.topic.trim() }
      : null;
  } catch {
    return null;
  }
}
