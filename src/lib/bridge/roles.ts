import { activeApplicationId, loadApplications, type TrackedApplication } from '../applications';
import { isRecord, readJson, records, textOr, timeOr } from './primitives';

const GLOWUP_KEY = 'interview-glow-up-data';

export interface GlowUpRaw {
  roles?: Array<{
    id: string;
    jobTitle?: string;
    company?: string;
    /** The posting as pasted. */
    rawJdText?: string;
    updatedAt?: number;
    bullets?: Array<{ status?: string }>;
  }>;
  /** `words` is the story as the visitor opens it: its hook, else what they did. */
  stories?: Array<{ id?: string; updatedAt?: number; words?: string }>;
  packets?: Array<{ roleId?: string; topStoryIds?: unknown[]; updatedAt?: number }>;
  /** Answers kept from the rehearsal room: written or spoken interview practice. */
  answers?: Array<{ roleId: string | null; updatedAt?: number }>;
  currentRoleId?: string | null;
}

export type RawRole = NonNullable<GlowUpRaw['roles']>[number];

/** The Glow Up store reduced to the fields read here, each in the shape expected. */
export function readGlowUpRaw(): GlowUpRaw | null {
  const data = readJson<unknown>(GLOWUP_KEY);
  if (!isRecord(data)) return null;
  return {
    roles: records(data.roles)
      .filter((role) => typeof role.id === 'string')
      .map((role) => ({
        id: role.id as string,
        jobTitle: textOr(role.jobTitle, undefined),
        company: textOr(role.company, undefined),
        rawJdText: textOr(role.rawJdText, undefined),
        updatedAt: timeOr(role.updatedAt, undefined),
        bullets: records(role.bullets).map((bullet) => ({
          status: textOr(bullet.status, undefined),
        })),
      })),
    stories: records(data.stories).map((story) => ({
      id: textOr(story.id, undefined),
      updatedAt: timeOr(story.updatedAt, undefined),
      words: [story.hook, story.play, story.trigger]
        .map((part) => textOr(part, '').trim())
        .find(Boolean),
    })),
    packets: records(data.packets).map((packet) => ({
      roleId: textOr(packet.roleId, undefined),
      topStoryIds: Array.isArray(packet.topStoryIds) ? packet.topStoryIds : [],
      updatedAt: timeOr(packet.updatedAt, undefined),
    })),
    answers: records(data.answers)
      .filter((answer) => typeof answer.id === 'string' && textOr(answer.text, '').trim())
      .map((answer) => ({
        roleId: textOr(answer.roleId, null),
        updatedAt: timeOr(answer.updatedAt, undefined),
      })),
    currentRoleId: textOr(data.currentRoleId, null),
  };
}

/** A title or company as compared: case, spacing and punctuation do not count. */
const sameName = (a: string | undefined, b: string | undefined): boolean => {
  const clean = (value: string | undefined) =>
    (value ?? '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  return clean(a) === clean(b);
};

/** The posting behind a role was actually parsed into requirements. */
export const isDecoded = (role: RawRole | undefined): boolean =>
  !!role?.bullets?.some((b) => b.status !== 'ignored');

/**
 * Every tracked application, for a tool that needs to find the one its own
 * work belongs to (the rehearsal room, a posting decoded again). Only reads.
 */
export function readTrackedApplications(): TrackedApplication[] {
  try {
    return loadApplications().applications;
  } catch {
    return [];
  }
}

/**
 * The application in focus on the dashboard, for a tool that offers its role
 * and company back to the visitor (networking prompts). Only reads.
 */
export function readFocusedApplication(): { title: string; company: string } | null {
  try {
    const data = loadApplications();
    const id = activeApplicationId(data);
    const app = data.applications.find((item) => item.id === id);
    return app ? { title: app.title, company: app.company } : null;
  } catch {
    return null;
  }
}

/**
 * The decoded role each application belongs to. A saved link wins. An
 * application with no link (one added in Pay, say) is matched to a decoded
 * role with the same title, and the same company when both name one, but
 * only when exactly one role fits and no other application already holds it.
 * Matching is read only: nothing is written.
 */
export function rolesForApplications(
  applications: TrackedApplication[],
  roles: RawRole[]
): Map<string, { roleId: string; matched: boolean }> {
  const out = new Map<string, { roleId: string; matched: boolean }>();
  const held = new Set<string>();
  for (const app of applications) {
    if (app.roleId && roles.some((r) => r.id === app.roleId)) {
      out.set(app.id, { roleId: app.roleId, matched: false });
      held.add(app.roleId);
    }
  }
  for (const app of applications) {
    if (out.has(app.id) || !app.title.trim()) continue;
    const fits = roles.filter(
      (role) =>
        !held.has(role.id) &&
        isDecoded(role) &&
        sameName(role.jobTitle, app.title) &&
        (!role.company?.trim() || !app.company.trim() || sameName(role.company, app.company))
    );
    if (fits.length === 1) {
      out.set(app.id, { roleId: fits[0].id, matched: true });
      held.add(fits[0].id);
    }
  }
  return out;
}

/**
 * The applications a decoded role's posting belongs to: a saved link, or the
 * same title match the desk and the dashboard use. Only reads.
 */
export function applicationIdsForRole(roleId: string, roles: RawRole[]): string[] {
  const applications = readTrackedApplications();
  const links = rolesForApplications(applications, roles);
  return applications.filter((app) => links.get(app.id)?.roleId === roleId).map((app) => app.id);
}

/**
 * The posting text for one application: from its linked role, or a decoded
 * role matched by title and company. Read only. Null when there is none.
 */
export function readPostingFor(
  applicationId: string
): { roleId: string; title: string; company: string; text: string } | null {
  try {
    const data = loadApplications();
    const roles = readGlowUpRaw()?.roles ?? [];
    const link = rolesForApplications(data.applications, roles).get(applicationId);
    const role = link ? roles.find((r) => r.id === link.roleId) : undefined;
    if (!role?.rawJdText?.trim()) return null;
    return {
      roleId: role.id,
      title: role.jobTitle ?? '',
      company: role.company ?? '',
      text: role.rawJdText,
    };
  } catch {
    return null;
  }
}

/**
 * A link into the interview tools that names the role it is about, so it
 * opens on that role even in a new tab: "/interview-glow-up/rehearse/?role=r1".
 */
export function withRole(href: string, roleId: string | null | undefined): string {
  if (!roleId) return href;
  const [path, hash] = href.split('#');
  const joiner = path.includes('?') ? '&' : '?';
  return `${path}${joiner}role=${encodeURIComponent(roleId)}${hash === undefined ? '' : `#${hash}`}`;
}
