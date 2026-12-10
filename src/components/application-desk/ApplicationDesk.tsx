import * as React from 'react';
import {
  type ApplicationDesk as Desk,
  type DeskStation,
  isDeskStation,
  setLastStation,
  stationsWithContent,
} from '../../lib/application-desk';
import {
  addApplication,
  daysUntilDeadline,
  deadlineLabel,
  markSent,
  setActiveApplication,
  shortDate,
  updateApplication,
} from '../../lib/applications';
import { withRole } from '../../lib/career-bridge';
import { fullLetter } from '../../lib/desk-checks';
import { keepDeskDraft } from '../../lib/desk-drafts';
import { replayEarlyInput } from '../../lib/early-input';
import { createRole, switchRole, updateRole } from '../../lib/glowup-store';
import { requirementsFromBullets } from '../../lib/posting';
import { POSTING_HANDOFF_KEY } from '../../lib/posting-handoff';
import { cn, focusWhenReady } from '../../lib/utils';
import NativeSelect from '../pay/NativeSelect';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../ui/tabs';
import BulletsStation from './BulletsStation';
import DeskPlaceholder from './DeskPlaceholder';
import { roleFromPosting } from './decode';
import { useDeskExamples } from './examples';
import LetterStation from './LetterStation';
import MarkSent from './MarkSent';
import PostingIntake, { type NewApplication } from './PostingIntake';
import PostingStation from './PostingStation';
import QualificationsStation from './QualificationsStation';
import ResumeStation from './ResumeStation';
import SendStation from './SendStation';
import { inSectionOrder } from './sections';
import { sendState } from './send-state';
import { STATION_STRIP, STATION_TAB, STATIONS } from './stations';
import { QUIET_DISABLED } from './styles';
import { type DeskLoss, useDesk } from './useDesk';

type Station = DeskStation;

const isStation = (value: string | null): value is Station => isDeskStation(value);

/** The label a field is shown with, for the copy of what was on screen. */
function fieldLabel(field: HTMLInputElement | HTMLTextAreaElement): string {
  return (
    field.getAttribute('aria-label') ??
    field.labels?.[0]?.querySelector('span')?.textContent?.trim() ??
    ''
  );
}

/**
 * Everything written for one application, as plain text: what is in the
 * fields on screen (saved or not), then the desk's saved work for it.
 */
function collectText(root: HTMLElement | null, desk: Desk | null): string {
  const parts: string[] = [];
  const add = (label: string, value: string) => {
    const text = value.trim();
    if (!text || parts.some((part) => part.includes(text))) return;
    parts.push(label ? `${label}\n${text}` : text);
  };
  for (const field of root?.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
    'textarea, input[type="text"], input:not([type])'
  ) ?? []) {
    add(fieldLabel(field), field.value);
  }
  if (desk) {
    add('Letter', fullLetter(desk.letter));
    add('Experience', desk.bullets.experience);
    add('Impact', desk.bullets.impact);
    for (const slot of desk.bullets.bullets) add('Bullet', slot.text);
    add('Reflection', desk.bullets.reflection);
    for (const row of desk.qualifications) add('Plan', row.plan);
    for (const step of desk.actionPlan)
      add('Step', step.due ? `${step.text} (${step.due})` : step.text);
    for (const message of Object.values(desk.letter.messages))
      if (message) add('Message', message.text);
    add('Offer notes', desk.offer.notes);
  }
  return parts.join('\n\n');
}

/** Says the open application is gone, and offers what was typed in it to copy. */
function LossNotice({ lost, onDismiss }: { lost: DeskLoss; onDismiss: () => void }) {
  const [copyState, setCopyState] = React.useState<'copied' | 'failed' | null>(null);
  const name = lost.title.trim() ? `"${lost.title.trim()}"` : 'The application you had open';
  return (
    <div role="alert" className="max-w-3xl space-y-3 rounded-lg bg-gold/12 px-4 py-3 text-sm">
      <p className="text-foreground">
        {lost.reason === 'cleared'
          ? 'Everything saved on this device was cleared in another tab, so this page was emptied too. Nothing from it will be saved again.'
          : `${name} was removed in another tab, so this page stopped saving it.`}
      </p>
      {lost.text && (
        <>
          <p className="text-muted-foreground">
            What you had written for it is below. It is not saved anywhere, so copy it now if you
            want to keep it.
          </p>
          <textarea
            readOnly
            value={lost.text}
            rows={6}
            aria-label="What you had written for the removed application"
            className="w-full rounded-md border border-border bg-transparent p-2 text-sm text-foreground"
          />
        </>
      )}
      <div className="flex flex-wrap gap-2">
        {lost.text && (
          <Button
            type="button"
            size="sm"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(lost.text);
                setCopyState('copied');
              } catch {
                setCopyState('failed');
              }
            }}
          >
            {copyState === 'copied' ? 'Copied' : 'Copy the text'}
          </Button>
        )}
        <Button type="button" size="sm" variant="outline" onClick={onDismiss}>
          {lost.text ? 'Discard it' : 'Dismiss'}
        </Button>
      </div>
      {copyState === 'failed' && (
        <p role="status">Could not copy. Select and copy your text above.</p>
      )}
    </div>
  );
}

/**
 * The application desk: one posting, pasted once, worked through stations.
 * Stations are not a forced sequence. Each keeps its own state under the
 * application and can be opened in any order.
 */
export default function ApplicationDesk() {
  const rootRef = React.useRef<HTMLDivElement>(null);
  const deskRef = React.useRef<Desk | null>(null);
  const snapshot = React.useCallback(() => collectText(rootRef.current, deskRef.current), []);
  const desk = useDesk({ snapshot });
  deskRef.current = desk.application ? desk.desk : null;
  const {
    ready,
    applications,
    application,
    role,
    select,
    changeApplications,
    changeGlow,
    changeDesks,
  } = desk;
  // The interview tools open on whichever role is current. Make it this
  // application's before leaving, so they show this posting and not the last
  // one worked on. Saved before the page changes; nothing is written when the
  // role is already current.
  const openOnThisRole = () => {
    if (!role) return;
    changeGlow((data) => (data.currentRoleId === role.id ? data : switchRole(data, role.id)));
  };
  /**
   * Open another application and make it the one in focus everywhere: the
   * dashboard's "In focus", Pay's default, and the role the interview tools
   * open on all follow it. Written only because the visitor chose it.
   */
  const focusOn = (id: string) => {
    select(id);
    changeApplications((data) => setActiveApplication(data, id));
    const roleId = applications.applications.find((a) => a.id === id)?.roleId;
    if (roleId) {
      changeGlow((data) =>
        data.currentRoleId === roleId || !data.roles.some((r) => r.id === roleId)
          ? data
          : switchRole(data, roleId)
      );
    }
  };
  const examples = useDeskExamples();
  React.useEffect(() => replayEarlyInput(), []);
  const [station, setStation] = React.useState<Station>('posting');
  // 'blank' is the New application button; 'waiting' starts from the posting
  // carried over from the homepage.
  const [adding, setAdding] = React.useState<false | 'blank' | 'waiting'>(false);
  const [editing, setEditing] = React.useState(false);
  const [editTitle, setEditTitle] = React.useState('');
  const [editCompany, setEditCompany] = React.useState('');

  // The forms belong to the application on screen; another one starts them over.
  const shownId = application?.id ?? null;
  // A posting brought from the homepage waits in this tab. An application
  // with no posting takes it on its Posting station; one that already has a
  // posting never does, so the desk says it is waiting and asks.
  const hasPosting = Boolean(role?.rawJdText?.trim());
  const [waiting, setWaiting] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (!shownId || !hasPosting) {
      setWaiting(null);
      return;
    }
    try {
      const text = window.sessionStorage.getItem(POSTING_HANDOFF_KEY);
      setWaiting(text?.trim() ? text : null);
    } catch {
      setWaiting(null);
    }
  }, [shownId, hasPosting]);
  // With no application open, a posting carried over from the homepage opens
  // the start form already decoded. It stays in the tab until one is started.
  const [carried, setCarried] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (!ready || shownId) return;
    try {
      const text = window.sessionStorage.getItem(POSTING_HANDOFF_KEY);
      setCarried(text?.trim() ? text : null);
    } catch {
      setCarried(null);
    }
  }, [ready, shownId]);
  const dropWaiting = () => {
    try {
      window.sessionStorage.removeItem(POSTING_HANDOFF_KEY);
    } catch {
      // Storage is blocked; the posting goes when the tab closes.
    }
    setWaiting(null);
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: resets when the application changes
  React.useEffect(() => {
    setEditing(false);
    setAdding(false);
  }, [shownId]);

  // The stamp lands only when this page saw the application go out.
  const sentOn = application?.sentOn ?? null;
  const [landed, setLanded] = React.useState<string | null>(null);
  const lastSent = React.useRef<{ id: string | null; sentOn: string | null }>({
    id: null,
    sentOn: null,
  });
  React.useLayoutEffect(() => {
    const last = lastSent.current;
    if (last.id === shownId && !last.sentOn && sentOn) setLanded(shownId);
    else if (last.id !== shownId || !sentOn) setLanded(null);
    lastSent.current = { id: shownId, sentOn };
  }, [shownId, sentOn]);

  const openStation = (next: string) => {
    if (!isStation(next)) return;
    setStation(next);
    const url = new URL(window.location.href);
    url.searchParams.set('station', next);
    window.history.replaceState(null, '', url);
  };

  // The station to open on: the one the address names, else the one the
  // visitor last opened for this application. Opening one writes nothing;
  // only choosing a station is remembered.
  const remembered = desk.desk.lastStation;
  const firstOpen = React.useRef(true);
  // biome-ignore lint/correctness/useExhaustiveDependencies: decided once per application shown
  React.useEffect(() => {
    if (!ready || !shownId) return;
    if (firstOpen.current) {
      firstOpen.current = false;
      const wanted = new URLSearchParams(window.location.search).get('station');
      if (isStation(wanted)) {
        setStation(wanted);
        return;
      }
    }
    if (remembered) openStation(remembered);
  }, [ready, shownId]);

  /** A station the visitor chose: opened, and remembered for this application. */
  const chooseStation = (next: string) => {
    openStation(next);
    const appId = application?.id;
    if (appId && isStation(next)) changeDesks((data) => setLastStation(data, appId, next));
  };

  const create = (next: NewApplication) => {
    let createdId = '';
    changeApplications((data) => {
      const added = addApplication(data, {
        title: next.title,
        company: next.company,
        deadline: next.deadline,
      });
      createdId = added.application.id;
      return setActiveApplication(added.data, createdId);
    });
    if (!createdId) return;
    select(createdId);
    let first: string | null = null;
    if (next.posting) {
      const { raw, parsed } = next.posting;
      const data = changeGlow((current) => createRole(current, roleFromPosting(next, raw, parsed)));
      const roleId = data.currentRoleId;
      if (roleId) changeApplications((apps) => updateApplication(apps, createdId, { roleId }));
      first = inSectionOrder(parsed.requirements)[0]?.id ?? null;
    } else if (next.pasted?.trim()) {
      keepDeskDraft(createdId, 'posting', next.pasted);
    }
    // The posting is on the application now, so nothing is left waiting.
    if (next.posting || next.pasted?.trim()) dropWaiting();
    setCarried(null);
    setAdding(false);
    openStation('posting');
    // The form is gone: the first requirement takes focus, or the paste box's
    // heading when there is no posting yet.
    focusWhenReady(
      first ? `confirm-${first}` : next.posting ? 'desk-posting-heading' : 'desk-paste-heading'
    );
  };

  const startEditing = () => {
    if (!application) return;
    setEditTitle(application.title);
    setEditCompany(application.company);
    setEditing(true);
    setAdding(false);
    focusWhenReady('desk-edit-title');
  };

  const saveDetails = (event: React.FormEvent) => {
    event.preventDefault();
    if (!application || !editTitle.trim()) return;
    const title = editTitle.trim();
    const company = editCompany.trim();
    changeApplications((data) => updateApplication(data, application.id, { title, company }));
    // The decoded role carries the same names to the interview tools and the
    // dashboard. Its posting and requirements are untouched.
    if (role && (role.jobTitle !== title || role.company !== company)) {
      changeGlow((data) => updateRole(data, role.id, { jobTitle: title, company }));
    }
    setEditing(false);
    focusWhenReady('desk-edit-open');
  };

  const lostNotice = desk.lost && <LossNotice lost={desk.lost} onDismiss={desk.dismissLost} />;

  // Before storage is read, this is also what the server sends: the first
  // visit's page, ready to read at first paint. A returning visitor sees the
  // outline of their desk in its place (chosen before paint, in CSS).
  if (!application) {
    return (
      <div ref={rootRef} className="space-y-5">
        {!ready && <DeskPlaceholder />}
        {lostNotice}
        {applications.applications.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <label htmlFor="desk-open">Open one you are working on</label>
            <NativeSelect
              id="desk-open"
              value=""
              onChange={(event) => event.target.value && focusOn(event.target.value)}
              wrapperClassName="w-56"
            >
              <option value="">Choose</option>
              {applications.applications.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title}
                  {item.company ? `, ${item.company}` : ''}
                </option>
              ))}
            </NativeSelect>
          </div>
        )}
        <div className={ready ? undefined : 'desk-first'}>
          <PostingIntake waiting={carried} examples={examples} onStart={create} />
        </div>
      </div>
    );
  }

  const days = daysUntilDeadline(application.deadline);
  const send = sendState(
    desk.desk.letter,
    application.title,
    application.company,
    requirementsFromBullets(role?.bullets ?? []),
    desk.desk.qualifications
  );
  const filled = stationsWithContent(desk.desk);
  const hasContent: Record<Station, boolean> = {
    posting: Boolean(role?.bullets.length),
    qualifications: filled.qualifications,
    bullets: filled.bullets,
    resume: filled.resume,
    letter: filled.letter,
    send: filled['before-you-send'],
  };

  return (
    <div ref={rootRef} className="space-y-8">
      {lostNotice}
      {desk.unsaved && (
        <p role="alert" className="rounded-lg bg-gold/12 px-3 py-2 text-sm text-foreground">
          This browser would not save your last change. It is still on this page, but it will be
          gone when the page closes. Free some space in the storage panel on the dashboard, or copy
          your work out first.
        </p>
      )}
      <div className="space-y-4 border-b border-border pb-5">
        <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-3">
          <div className="min-w-0 space-y-1" data-guide="desk-current">
            <p className="text-sm text-muted-foreground">Working on</p>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
              <p
                className="min-w-0 max-w-full font-display text-2xl font-semibold wrap-anywhere text-foreground sm:text-3xl"
                style={{ viewTransitionName: 'desk-application' }}
              >
                {application.title}
                {application.company && (
                  <span className="text-muted-foreground"> at {application.company}</span>
                )}
              </p>
              {application.sentOn && (
                <span
                  className="desk-stamp"
                  data-landing={landed === application.id || undefined}
                  data-testid="sent-on"
                >
                  Sent, {shortDate(application.sentOn)}
                </span>
              )}
            </div>
            {!application.sentOn && days !== null && (
              <p className="text-sm text-muted-foreground">
                {days < 0 ? 'The deadline has passed' : deadlineLabel(days)}
              </p>
            )}
          </div>
          {applications.applications.length > 1 && (
            <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <label htmlFor="desk-switch">Switch</label>
              <NativeSelect
                id="desk-switch"
                value={application.id}
                onChange={(event) => focusOn(event.target.value)}
                wrapperClassName="w-full sm:w-72"
              >
                {applications.applications.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.title}
                    {item.company ? `, ${item.company}` : ''}
                  </option>
                ))}
              </NativeSelect>
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {/* Nothing to send before there is a posting; once sent, the date stays. */}
          {!adding && (hasPosting || application.sentOn) && (
            <MarkSent
              sentOn={application.sentOn}
              title={application.title}
              blocker={send.blocker}
              showDate={false}
              onChange={(sentOn) =>
                changeApplications((data) => markSent(data, application.id, sentOn))
              }
            />
          )}
          {!adding && (
            <Button
              id="desk-edit-open"
              type="button"
              variant="outline"
              className="h-auto min-h-10 whitespace-normal"
              aria-expanded={editing}
              onClick={() => (editing ? setEditing(false) : startEditing())}
            >
              {editing ? 'Cancel editing' : 'Edit role and company'}
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            className="h-auto min-h-10 whitespace-normal"
            onClick={() => {
              setAdding((v) => (v ? false : 'blank'));
              setEditing(false);
            }}
          >
            {adding ? 'Cancel' : 'New application'}
          </Button>
        </div>
      </div>

      {editing && (
        <form
          onSubmit={saveDetails}
          aria-label="Role and company for this application"
          className="grid max-w-3xl gap-3 sm:grid-cols-[2fr_2fr_auto] sm:items-end"
        >
          <label className="space-y-1">
            <span className="block text-sm text-muted-foreground">Role</span>
            <Input
              id="desk-edit-title"
              value={editTitle}
              onChange={(event) => setEditTitle(event.target.value)}
              className="text-base"
              required
            />
          </label>
          <label className="space-y-1">
            <span className="block text-sm text-muted-foreground">
              Company or organization (optional)
            </span>
            <Input
              value={editCompany}
              onChange={(event) => setEditCompany(event.target.value)}
              placeholder={examples.company}
              className="text-base"
            />
          </label>
          <Button type="submit" disabled={!editTitle.trim()} className={QUIET_DISABLED}>
            Save
          </Button>
          <p className="text-xs text-muted-foreground sm:col-span-3">
            The posting and everything on this desk stay as they are.
          </p>
        </form>
      )}

      {waiting && !adding && (
        <div
          role="status"
          className="max-w-3xl space-y-3 rounded-lg bg-gold/12 px-4 py-3 text-sm"
          data-testid="posting-waiting"
        >
          <p className="text-foreground">
            The posting you brought from the homepage is waiting. It starts: "
            {waiting.trim().split('\n')[0].slice(0, 90)}". It was not put on {application.title},
            which already has a posting.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-auto min-h-9 whitespace-normal"
              onClick={() => {
                setEditing(false);
                setAdding('waiting');
                focusWhenReady('desk-new-title');
              }}
            >
              Start a new application with it
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={dropWaiting}>
              Leave it
            </Button>
          </div>
        </div>
      )}

      {adding && (
        <PostingIntake
          waiting={adding === 'waiting' ? waiting : null}
          examples={examples}
          onStart={create}
        />
      )}

      {/* While a new application is being started, the open one steps aside. */}
      <Tabs value={station} onValueChange={chooseStation} className={adding ? 'hidden' : undefined}>
        <TabsList
          className={cn(
            STATION_STRIP,
            'bg-transparent p-0 group-data-[orientation=horizontal]/tabs:h-auto'
          )}
        >
          {STATIONS.map((item, index) => (
            <TabsTrigger
              key={item.id}
              value={item.id}
              data-guide={`station-${item.id}`}
              className={cn(
                STATION_TAB,
                'data-[state=active]:border-lichen/60 data-[state=active]:bg-lichen/12 data-[state=active]:text-foreground'
              )}
            >
              <span className="num-index mr-1.5 text-xs text-muted-foreground">{index + 1}</span>
              {item.label}
              {hasContent[item.id] && (
                <span
                  className="forced-fill absolute top-1.5 right-1 h-1.5 w-1.5 rounded-full bg-lichen"
                  aria-hidden="true"
                />
              )}
              {hasContent[item.id] && <span className="sr-only"> (started)</span>}
            </TabsTrigger>
          ))}
        </TabsList>
        <div className="pt-8">
          <TabsContent value="posting">
            <PostingStation key={application.id} desk={desk} />
          </TabsContent>
          <TabsContent value="qualifications">
            <QualificationsStation key={application.id} desk={desk} />
          </TabsContent>
          <TabsContent value="bullets">
            <BulletsStation key={application.id} desk={desk} />
          </TabsContent>
          <TabsContent value="resume">
            <ResumeStation key={application.id} desk={desk} />
          </TabsContent>
          <TabsContent value="letter">
            <LetterStation key={application.id} desk={desk} />
          </TabsContent>
          <TabsContent value="send">
            <SendStation
              key={application.id}
              desk={desk}
              onWriteLetter={() => {
                chooseStation('letter');
                focusWhenReady('desk-letter-hook');
              }}
            />
          </TabsContent>
        </div>
      </Tabs>

      <nav
        aria-label="Other tools for this application"
        className={cn(
          'flex flex-wrap gap-x-6 gap-y-2 border-t border-border pt-5 text-sm',
          adding && 'hidden'
        )}
      >
        <span className="text-muted-foreground">Also for this role:</span>
        <a
          className="underline underline-offset-4 hover:text-foam"
          href={`/resume-game/?application=${encodeURIComponent(application.id)}`}
        >
          Check your resume
        </a>
        {role ? (
          <>
            <a
              className="underline underline-offset-4 hover:text-foam"
              href={withRole('/interview-glow-up/workspace/?tab=stories', role.id)}
              onClick={openOnThisRole}
            >
              Build interview stories
            </a>
            <a
              className="underline underline-offset-4 hover:text-foam"
              href={withRole('/interview-glow-up/rehearse/', role.id)}
              onClick={openOnThisRole}
            >
              Rehearse the interview
            </a>
          </>
        ) : (
          // The interview tools open on a decoded posting. Without one they
          // would show whichever role was worked on last.
          <span className="text-muted-foreground" data-testid="desk-interview-needs-posting">
            Interview stories and rehearsal work from this role's posting.{' '}
            <button
              type="button"
              className="text-foreground underline underline-offset-4 hover:text-foam"
              onClick={() => {
                openStation('posting');
                focusWhenReady('desk-paste-heading');
              }}
            >
              Paste and decode it first
            </button>
          </span>
        )}
        <a
          className="underline underline-offset-4 hover:text-foam"
          href={`/pay/?id=${encodeURIComponent(application.id)}`}
        >
          Weigh the pay
        </a>
      </nav>
    </div>
  );
}
