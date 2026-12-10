import { CheckIcon } from 'lucide-react';
import * as React from 'react';
import { remapLinkedDesks } from '../../lib/application-desk';
import { updateApplication } from '../../lib/applications';
import { keepDeskDraft, readDeskDraft } from '../../lib/desk-drafts';
import { createRole, POSTING_ENGINE_VERSION, updateRole } from '../../lib/glowup-store';
import {
  addRequirement,
  bulletsFromRequirements,
  confirmAllSuggested,
  confirmRequirement,
  confirmsByDefault,
  dismissRequirement,
  findVaguePhrases,
  hiringCondition,
  type ParsedPosting,
  type PostingRequirement,
  type PostingSection,
  redecodeRequirements,
  requirementsFromBullets,
  restoreRequirement,
  SAMPLE_POSTING,
  type SetAsideReason,
  setRequirementSection,
} from '../../lib/posting';
import { POSTING_HANDOFF_KEY } from '../../lib/posting-handoff';
import { cn } from '../../lib/utils';
import NativeSelect from '../pay/NativeSelect';
import Announcer, { useAnnouncer } from '../shared/Announcer';
import WordHelp from '../shared/WordHelp';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Textarea } from '../ui/textarea';
import { readPosting, roleFromPosting, withSkills } from './decode';
import { liftIntoList, scrollBehavior } from './lift';
import PostingSpecimen from './PostingSpecimen';
import { inSectionOrder, SECTION_DOT, SECTION_LABEL, SECTION_ORDER } from './sections';
import { QUIET_DISABLED } from './styles';
import type { DeskState } from './useDesk';

/** A requirement, cut short enough to sit inside a button's name. */
function shortText(text: string): string {
  return text.length > 60 ? `${text.slice(0, 57).trimEnd()}...` : text;
}

/**
 * Says so when a line is about who may be hired rather than what they can do,
 * and that it is not a skill to confirm.
 */
function ConditionNote({ text }: { text: string }) {
  const condition = hiringCondition(text);
  if (!condition) return null;
  return (
    <p className="text-xs leading-relaxed text-muted-foreground">
      <span className="font-medium text-foreground">
        {condition.label}, a condition of the job.{' '}
      </span>
      {condition.note}
    </p>
  );
}

/** Why the sorter left a line out, in a few plain words. */
const SET_ASIDE_LABEL: Record<Exclude<SetAsideReason, 'heading'>, string> = {
  'too-short': 'Too short to be a requirement',
  boilerplate: 'Legal or benefits text',
  'header-line': 'Title or location',
  'job-details': 'A detail of the job',
  'outside-requirements': 'Under a heading that is not about requirements',
  'group-lead': 'Introduces the lines under it',
  'over-limit': 'Past the limit for one posting',
  'application-logistics': 'How or when to apply',
  'company-description': 'About the employer',
  'role-summary': 'A summary of the role',
  pitch: 'Selling the job',
  description: 'Reads as description',
};

export default function PostingStation({ desk }: { desk: DeskState }) {
  const { application, role, changeGlow, changeApplications, changeDesks } = desk;
  const [draft, setDraft] = React.useState('');
  const [editing, setEditing] = React.useState(false);
  const [decoding, setDecoding] = React.useState(false);
  const [decodeError, setDecodeError] = React.useState(false);
  const decodeRun = React.useRef<AbortController | null>(null);
  const [parsedSource, setParsedSource] = React.useState<{
    source: string;
    result: ParsedPosting;
  } | null>(null);
  React.useEffect(() => () => decodeRun.current?.abort(), []);
  const [activeId, setActiveId] = React.useState<string | null>(null);
  const [own, setOwn] = React.useState('');
  const [announcement, announce] = useAnnouncer();
  // After an action replaces the control that had focus, the id of the
  // element that takes it. Applied once that element is on the page.
  const pendingFocus = React.useRef<string | null>(null);
  // Set by a decode the visitor pressed, so the new rows travel in once.
  const liftNext = React.useRef(false);
  const result = React.useRef<HTMLDivElement>(null);
  React.useLayoutEffect(() => {
    if (!liftNext.current || !result.current) return;
    liftNext.current = false;
    liftIntoList(result.current);
  });
  React.useEffect(() => {
    if (!pendingFocus.current) return;
    const target = document.getElementById(pendingFocus.current);
    if (!target) return;
    pendingFocus.current = null;
    target.focus();
  });

  const sourceText = role?.parsedJdText ?? role?.rawJdText ?? '';
  const requirements = React.useMemo(
    () => requirementsFromBullets(role?.bullets ?? []),
    [role?.bullets]
  );
  const vague = React.useMemo(() => findVaguePhrases(sourceText), [sourceText]);
  React.useEffect(() => {
    if (!sourceText.trim() || parsedSource?.source === sourceText) return undefined;
    let active = true;
    void import('../../lib/posting/parse')
      .then(({ parsePosting }) => {
        if (active) setParsedSource({ source: sourceText, result: parsePosting(sourceText) });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [sourceText, parsedSource?.source]);
  // Lines the sorter left out, minus headings and lines the visitor already added.
  const setAside = React.useMemo(() => {
    if (parsedSource?.source !== sourceText) return [];
    const kept = new Set(requirements.map((r) => r.text.trim()));
    return parsedSource.result.setAside.filter(
      (line) => line.reason !== 'heading' && line.text.trim() && !kept.has(line.text.trim())
    );
  }, [sourceText, requirements, parsedSource]);

  // An edit not yet decoded stays with its application when the visitor
  // switches to another and comes back; otherwise the box shows the posting.
  const draftFor = application?.id ?? '';
  React.useEffect(() => {
    setDraft(readDeskDraft(draftFor, 'posting') ?? role?.rawJdText ?? '');
  }, [role?.rawJdText, draftFor]);
  React.useEffect(() => {
    if (!draftFor) return;
    keepDeskDraft(draftFor, 'posting', draft !== (role?.rawJdText ?? '') ? draft : null);
  }, [draft, draftFor, role?.rawJdText]);

  // A posting pasted into the homepage demo is waiting in this tab: use it for
  // an application that has no posting yet, once.
  const hasPosting = Boolean(role?.rawJdText?.trim());
  React.useEffect(() => {
    if (!application || hasPosting) return;
    try {
      const waiting = window.sessionStorage.getItem(POSTING_HANDOFF_KEY);
      if (!waiting?.trim()) return;
      window.sessionStorage.removeItem(POSTING_HANDOFF_KEY);
      setDraft(waiting);
    } catch {
      // Storage is blocked: the visitor pastes the posting here instead.
    }
  }, [application, hasPosting]);

  if (!application) return null;
  const showEditor = editing || !role || !sourceText.trim();

  /** The count line under "What it asks for", for the status message. */
  const countLine = (list: PostingRequirement[]) => {
    const kept = list.filter((r) => r.status !== 'dismissed');
    const done = kept.filter((r) => r.status === 'confirmed').length;
    const left = kept.filter((r) => r.status === 'suggested').length;
    return `${done} confirmed, ${left} to review.`;
  };

  /**
   * Apply one change to the requirements as they are saved now, not as this
   * page last drew them, so a confirmation made in another tab is kept. Each
   * change names its requirement by id. Then say what changed, and put focus
   * on `focusId` if given.
   */
  const act = (
    change: (list: PostingRequirement[]) => PostingRequirement[],
    said: string,
    focusId?: string
  ) => {
    if (!role) return;
    if (focusId) pendingFocus.current = focusId;
    const result: { after?: PostingRequirement[] } = {};
    changeGlow((data) => {
      const fresh = data.roles.find((r) => r.id === role.id);
      if (!fresh) return data;
      const current = requirementsFromBullets(fresh.bullets);
      const next = change(current);
      result.after = next;
      if (next === current) return data;
      return updateRole(data, role.id, {
        bullets: withSkills(bulletsFromRequirements(next, fresh.bullets)),
      });
    });
    if (said && result.after) announce(`${said} ${countLine(result.after)}`);
  };

  const decode = async () => {
    const text = draft.trim();
    if (!text || decodeRun.current) return;
    const controller = new AbortController();
    decodeRun.current = controller;
    setDecoding(true);
    setDecodeError(false);
    try {
      const parsed = await readPosting(text, controller.signal);
      liftNext.current = true;
      setParsedSource({ source: parsed.text, result: parsed });
      pendingFocus.current = 'desk-posting-heading';
      const fields = {
        rawJdText: text,
        parsedJdText: parsed.text,
        postingEngineVersion: POSTING_ENGINE_VERSION,
      };
      if (role) {
        // Decisions carry over from the requirements as saved now.
        const result: {
          next?: PostingRequirement[];
          moved?: ReadonlyMap<string, string>;
          parsedIds?: ReadonlySet<string>;
        } = {};
        changeGlow((data) => {
          const fresh = data.roles.find((r) => r.id === role.id);
          if (!fresh) return data;
          const current = requirementsFromBullets(fresh.bullets);
          const source = fresh.parsedJdText ?? fresh.rawJdText ?? '';
          // Where you stand on each requirement follows the requirement, not
          // its place in the text.
          const redecoded = redecodeRequirements(current, source, parsed.requirements, parsed.text);
          result.next = redecoded.requirements;
          result.moved = redecoded.moved;
          result.parsedIds = redecoded.parsedIds;
          return updateRole(data, role.id, {
            ...fields,
            bullets: withSkills(bulletsFromRequirements(result.next, fresh.bullets)),
          });
        });
        const { moved, parsedIds } = result;
        // Every application on this posting keeps its marks, not only this one.
        const linked = desk.applications.applications
          .filter((a) => a.roleId === role.id || a.id === application.id)
          .map((a) => a.id);
        if (moved && parsedIds) {
          changeDesks((data) => {
            const next = remapLinkedDesks(data, linked, moved, parsedIds);
            return next.desks === data.desks ? data : next;
          });
        }
        if (result.next) announce(`Posting decoded. ${countLine(result.next)}`);
      } else {
        const data = changeGlow((current) =>
          createRole(current, roleFromPosting(application, text, parsed))
        );
        const roleId = data.currentRoleId;
        if (roleId) {
          changeApplications((apps) => updateApplication(apps, application.id, { roleId }));
        }
        announce(`Posting decoded. ${countLine(parsed.requirements)}`);
      }
      setEditing(false);
    } catch {
      if (!controller.signal.aborted) setDecodeError(true);
    } finally {
      if (decodeRun.current === controller) {
        decodeRun.current = null;
        setDecoding(false);
      }
    }
  };

  if (showEditor) {
    return (
      <div className="max-w-3xl space-y-4" data-guide="posting-editor">
        <div className="space-y-2">
          <h2
            id="desk-paste-heading"
            tabIndex={-1}
            className="text-2xl font-semibold focus-visible:outline-hidden"
          >
            Paste the posting
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Paste the whole job description once. Every other station on this desk works from it,
            and it stays on this device.
          </p>
          <WordHelp words={['posting', 'decode', 'requirement']} />
        </div>
        <label className="block space-y-2">
          <span className="text-sm text-muted-foreground">Job description</span>
          <Textarea
            id="desk-posting-text"
            value={draft}
            onChange={(event) => {
              decodeRun.current?.abort();
              setDraft(event.target.value);
            }}
            rows={14}
            placeholder="Paste the full posting here, headings and all."
            className="max-h-[60svh] min-h-64 text-base"
          />
        </label>
        <div className="flex flex-wrap gap-2">
          <Button
            id="desk-decode"
            type="button"
            onClick={() => void decode()}
            disabled={decoding || !draft.trim()}
            aria-describedby={draft.trim() ? undefined : 'desk-decode-needs'}
            className={QUIET_DISABLED}
          >
            {decoding ? 'Decoding posting' : 'Decode the posting'}
          </Button>
          {decodeError && (
            <p role="status" className="text-sm text-muted-foreground">
              Could not decode the posting. Try again.
            </p>
          )}
          {!draft.trim() && (
            <Button
              type="button"
              variant="outline"
              data-guide="posting-sample"
              onClick={() => {
                // This button goes away once there is text; Decode is next.
                pendingFocus.current = 'desk-decode';
                setDraft(SAMPLE_POSTING);
              }}
            >
              Use a sample posting
            </Button>
          )}
          {role && sourceText.trim() && (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                decodeRun.current?.abort();
                pendingFocus.current = 'desk-posting-heading';
                setEditing(false);
              }}
            >
              Keep the current one
            </Button>
          )}
        </div>
        {!draft.trim() && (
          <p id="desk-decode-needs" className="text-xs text-muted-foreground">
            Paste a posting, or use the sample, to decode it.
          </p>
        )}
        <Announcer message={announcement} />
      </div>
    );
  }

  const live = requirements.filter((r) => r.status !== 'dismissed');
  // The terms behind condition notes, shown once however many lines use them.
  const glossary = [
    ...new Set(live.map((r) => hiringCondition(r.text)?.about).filter(Boolean)),
  ] as string[];
  const dismissed = requirements.filter((r) => r.status === 'dismissed');
  const suggested = live.filter((r) => r.status === 'suggested').length;
  // The button confirms only these; duties and unsorted lines wait for the student.
  const confirmable = live.filter((r) => r.status === 'suggested' && confirmsByDefault(r)).length;
  const confirmed = live.filter((r) => r.status === 'confirmed').length;
  // In the order the list shows them, so a dismissed line hands focus to the
  // one below it, or the heading when it was the last.
  const shown = inSectionOrder(live);
  const nextFocusAfter = (id: string) => {
    const index = shown.findIndex((r) => r.id === id);
    const next = shown[index + 1] ?? shown[index - 1];
    return next ? `confirm-${next.id}` : 'desk-asks-heading';
  };

  /** A mark was pressed: bring its row to the middle of the screen. */
  const showRow = (id: string) => {
    const row = document.getElementById(`req-${id}`);
    if (!row) return;
    setActiveId(id);
    document.getElementById(`confirm-${id}`)?.focus({ preventScroll: true });
    row.scrollIntoView?.({ block: 'center', behavior: scrollBehavior() });
  };

  return (
    <div ref={result} className="grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
      <div className="min-w-0">
        <div className="space-y-3 lg:sticky lg:top-24">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2
              id="desk-posting-heading"
              tabIndex={-1}
              className="text-2xl font-semibold focus-visible:outline-hidden"
            >
              The posting
            </h2>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                pendingFocus.current = 'desk-posting-text';
                setEditing(true);
              }}
            >
              Edit the text
            </Button>
          </div>
          <PostingSpecimen
            text={sourceText}
            requirements={requirements}
            activeId={activeId}
            onActive={setActiveId}
            onPick={showRow}
          />
        </div>
      </div>

      <div className="min-w-0 space-y-6" data-guide="posting-requirements">
        <Announcer message={announcement} />
        <div className="space-y-2">
          <h3
            id="desk-asks-heading"
            tabIndex={-1}
            className="text-lg font-semibold focus-visible:outline-hidden"
          >
            What it asks for
          </h3>
          <p className="text-sm leading-relaxed text-muted-foreground" data-testid="posting-count">
            {confirmed} confirmed, {suggested} to review. Confirm the ones that matter, dismiss what
            is not a real requirement, and sort any we could not place.
          </p>
          {confirmable > 0 && (
            <Button
              type="button"
              className="h-auto min-h-10 whitespace-normal"
              onClick={() => act(confirmAllSuggested, 'Confirmed.', 'desk-asks-heading')}
            >
              Confirm the required and preferred ones ({confirmable})
            </Button>
          )}
        </div>

        {SECTION_ORDER.map((section) => {
          const items = live.filter((r) => r.section === section);
          if (!items.length) return null;
          return (
            <section key={section} className="space-y-2">
              <h4 className="flex items-center gap-2 font-sans text-sm font-medium text-muted-foreground">
                <span
                  className={cn('forced-fill h-2 w-2 rounded-full', SECTION_DOT[section])}
                  aria-hidden="true"
                />
                {SECTION_LABEL[section]}
              </h4>
              <ul className="divide-y divide-border border-y border-border">
                {items.map((requirement) => (
                  <li
                    key={requirement.id}
                    id={`req-${requirement.id}`}
                    data-lift={requirement.id}
                    // A moving pointer, not mouseenter: a page that scrolls
                    // under a resting pointer must not steal the keyboard's row.
                    onMouseMove={() => setActiveId(requirement.id)}
                    // Leaving a row clears only that row's highlight, and not
                    // while the keyboard is still on it.
                    onMouseLeave={(event) => {
                      if (event.currentTarget.contains(document.activeElement)) return;
                      setActiveId((current) => (current === requirement.id ? null : current));
                    }}
                    onFocus={() => setActiveId(requirement.id)}
                    onBlur={(event) => {
                      if (!event.currentTarget.contains(event.relatedTarget)) setActiveId(null);
                    }}
                    className={cn(
                      'scroll-mt-28 space-y-2 py-3 transition-colors',
                      activeId === requirement.id && 'bg-gold/10'
                    )}
                  >
                    <p className="text-sm leading-relaxed text-foreground">{requirement.text}</p>
                    <ConditionNote text={requirement.text} />
                    <div className="flex flex-wrap items-center gap-2">
                      {/* A toggle, so focus stays here and a second press undoes it. */}
                      <Button
                        id={`confirm-${requirement.id}`}
                        type="button"
                        size="sm"
                        variant="outline"
                        aria-pressed={requirement.status === 'confirmed'}
                        className={cn(
                          'max-sm:min-h-11',
                          requirement.status === 'confirmed' && 'border-foam bg-foam/12'
                        )}
                        onClick={() =>
                          requirement.status === 'confirmed'
                            ? act(
                                (list) => restoreRequirement(list, requirement.id),
                                'Back to review.'
                              )
                            : act((list) => confirmRequirement(list, requirement.id), 'Confirmed.')
                        }
                      >
                        <span
                          aria-hidden="true"
                          className="grid size-3.5 place-items-center rounded-[3px] border border-current"
                        >
                          {requirement.status === 'confirmed' && <CheckIcon className="size-3" />}
                        </span>
                        {requirement.status === 'confirmed' ? 'Confirmed' : 'Confirm'}
                        <span className="sr-only">: {shortText(requirement.text)}</span>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="text-muted-foreground max-sm:min-h-11"
                        onClick={() =>
                          act(
                            (list) => dismissRequirement(list, requirement.id),
                            'Dismissed.',
                            nextFocusAfter(requirement.id)
                          )
                        }
                      >
                        Dismiss<span className="sr-only">: {shortText(requirement.text)}</span>
                      </Button>
                      <NativeSelect
                        aria-label={`Section for: ${requirement.text}`}
                        value={requirement.section}
                        onChange={(event) => {
                          const section = event.target.value as PostingSection;
                          act((list) => setRequirementSection(list, requirement.id, section), '');
                        }}
                        wrapperClassName="ml-auto min-w-40"
                        className="min-h-8 text-xs"
                      >
                        {SECTION_ORDER.map((option) => (
                          <option key={option} value={option}>
                            {SECTION_LABEL[option]}
                          </option>
                        ))}
                      </NativeSelect>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}

        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            const text = own;
            act((list) => addRequirement(list, text, { section: 'required' }), 'Added.');
            setOwn('');
          }}
        >
          <label className="min-w-0 flex-1">
            <span className="sr-only">Add a requirement the posting implies</span>
            <Input
              value={own}
              onChange={(event) => setOwn(event.target.value)}
              placeholder="Add one we missed"
              className="text-base"
            />
          </label>
          <Button type="submit" variant="outline" disabled={!own.trim()}>
            Add
          </Button>
        </form>

        {dismissed.length > 0 && (
          <details className="text-sm">
            <summary className="cursor-pointer text-muted-foreground">
              {dismissed.length} dismissed
            </summary>
            <ul className="mt-2 space-y-1">
              {dismissed.map((requirement) => (
                <li key={requirement.id} className="flex items-start justify-between gap-3">
                  <span className="text-muted-foreground">{requirement.text}</span>
                  <Button
                    type="button"
                    size="xs"
                    variant="ghost"
                    onClick={() =>
                      act(
                        (list) => restoreRequirement(list, requirement.id),
                        'Restored.',
                        `confirm-${requirement.id}`
                      )
                    }
                  >
                    Restore<span className="sr-only">: {shortText(requirement.text)}</span>
                  </Button>
                </li>
              ))}
            </ul>
          </details>
        )}

        {setAside.length > 0 && (
          <details className="text-sm" data-testid="set-aside">
            <summary className="cursor-pointer text-muted-foreground">
              {setAside.length} {setAside.length === 1 ? 'line' : 'lines'} set aside as not a
              requirement
            </summary>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              If one of these is something the job asks of you, add it and it joins the list above.
            </p>
            <ul className="mt-2 space-y-2">
              {setAside.map((line) => (
                <li key={line.start} className="flex items-start justify-between gap-3">
                  <span className="min-w-0">
                    <span className="text-muted-foreground">{line.text.trim()}</span>
                    <span className="block text-xs text-muted-foreground">
                      {SET_ASIDE_LABEL[line.reason as Exclude<SetAsideReason, 'heading'>]}
                    </span>
                  </span>
                  <Button
                    type="button"
                    size="xs"
                    variant="ghost"
                    onClick={() =>
                      act(
                        (list) =>
                          addRequirement(list, line.text, {
                            section: 'unclassified',
                            status: 'suggested',
                          }),
                        'Added to the list.',
                        'desk-asks-heading'
                      )
                    }
                  >
                    Add<span className="sr-only">: {shortText(line.text.trim())}</span>
                  </Button>
                </li>
              ))}
            </ul>
          </details>
        )}

        {glossary.length > 0 && (
          <details className="text-sm" data-testid="condition-terms">
            <summary className="cursor-pointer text-muted-foreground">
              What these terms mean
            </summary>
            {glossary.map((about) => (
              <p key={about} className="mt-2 text-xs leading-relaxed text-muted-foreground">
                {about}
              </p>
            ))}
          </details>
        )}

        {vague.length > 0 && (
          <section className="space-y-2 border-t border-border pt-5">
            <h3 className="text-lg font-semibold">Worth asking about</h3>
            <p className="text-sm leading-relaxed text-muted-foreground">
              These phrases can mean different things at different employers. A posting cannot tell
              you which, so here are questions you could ask.
            </p>
            <ul className="space-y-3">
              {[...new Map(vague.map((hit) => [hit.id, hit])).values()].map((hit) => (
                <li key={hit.id} className="text-sm">
                  <p className="font-medium text-foreground">"{hit.text}"</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-5 text-muted-foreground">
                    {hit.phrase.questions.map((question) => (
                      <li key={question}>{question}</li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
