/**
 * Before you send asks one more question when the Five Whys has a saved
 * reason: does the letter say why, in the visitor's own words. It is a
 * manual check like the others, and the reason stays folded until asked for.
 */
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import ApplicationDesk from '../src/components/application-desk/ApplicationDesk';
import { SAYS_WHY } from '../src/components/application-desk/SendStation';
import { APPLICATION_DESK_KEY, loadApplicationDesks } from '../src/lib/application-desk';
import {
  APPLICATIONS_KEY,
  type ApplicationsData,
  loadApplications,
  localDate,
} from '../src/lib/applications';
import { letterText } from '../src/lib/desk-checks';
import { createDefaultData, createRole, STORAGE_KEY as GLOW_KEY } from '../src/lib/glowup-store';
import { closeLocalDb } from '../src/lib/local-db';
import { addRequirement, bulletsFromRequirements } from '../src/lib/posting';

const REASON = 'I like being the person who makes a busy counter calm.';
const TOPIC = 'Why I want to work in retail';

function seed(ids: string[]) {
  let glow = createDefaultData();
  const roleIds: Record<string, string> = {};
  for (const id of ids) {
    const requirements = addRequirement([], 'Customer service experience');
    glow = createRole(glow, {
      jobTitle: `Cashier ${id}`,
      company: 'FreshWay',
      rawJdText: 'Customer service experience',
      parsedJdText: 'Customer service experience',
      bullets: bulletsFromRequirements(requirements),
    });
    roleIds[id] = glow.currentRoleId as string;
  }
  const data: ApplicationsData = {
    version: 1,
    activeId: ids[0],
    applications: ids.map((id) => ({
      id,
      title: `Cashier ${id}`,
      company: 'FreshWay',
      deadline: null,
      roleId: roleIds[id],
      sentOn: null,
      createdAt: 1,
      updatedAt: 1,
    })),
  };
  localStorage.setItem(APPLICATIONS_KEY, JSON.stringify(data));
  localStorage.setItem(GLOW_KEY, JSON.stringify(glow));
}

function saveReason() {
  localStorage.setItem(
    'career-why-history',
    JSON.stringify([
      {
        id: 'saved',
        timestamp: '2026-09-01T00:00:00Z',
        updatedAt: '2026-09-01T00:00:00Z',
        version: 2,
        track: 'career',
        topic: TOPIC,
        responses: Array(5).fill('An answer.'),
        whyStatement: 'A statement.',
        rootReason: REASON,
        nextStep: 'A step.',
      },
    ])
  );
}

const openAt = (path: string) => window.history.replaceState(null, '', path);

const sendStation = async () =>
  (await screen.findByRole('heading', { name: 'Before you send' })).closest(
    'div.max-w-3xl'
  ) as HTMLElement;

beforeEach(() => {
  localStorage.clear();
  openAt('/');
});
afterEach(async () => {
  cleanup();
  localStorage.clear();
  await closeLocalDb();
});

describe('the saved reason in Before you send', () => {
  it('adds nothing when the Five Whys has no saved reason', async () => {
    seed(['a']);
    openAt('/application/?id=a&station=send');
    render(<ApplicationDesk />);
    const station = await sendStation();
    // No letter yet, so the only boxes are the questions the visitor answers.
    expect(within(station).getAllByRole('checkbox')).toHaveLength(2);
    expect(within(station).queryByLabelText(SAYS_WHY.label)).toBeNull();
    expect(within(station).queryByTestId('saved-reason')).toBeNull();
    expect(station).not.toHaveTextContent('Five Whys');
  });

  it('writes the thank-you note with a space before the company', async () => {
    seed(['a']);
    openAt('/application/?id=a&station=send');
    render(<ApplicationDesk />);
    await sendStation();
    expect(document.body.textContent).toMatch(/ role at \S/);
    expect(document.body.textContent).not.toMatch(/roleat /);
  });

  it('keeps each manual checkbox its own size when its label wraps', async () => {
    seed(['a']);
    saveReason();
    openAt('/application/?id=a&station=send');
    render(<ApplicationDesk />);
    const station = await sendStation();
    const boxes = within(station).getAllByRole('checkbox');
    expect(boxes.length).toBeGreaterThanOrEqual(3);
    for (const box of boxes) expect(box).toHaveClass('shrink-0');
  });

  it('asks the question, and shows the reason only when asked', async () => {
    seed(['a']);
    saveReason();
    openAt('/application/?id=a&station=send');
    render(<ApplicationDesk />);
    const station = await sendStation();
    const check = await within(station).findByLabelText(SAYS_WHY.label);
    expect(check).not.toBeChecked();
    expect(within(station).getAllByRole('checkbox')).toHaveLength(3);

    const fold = within(station).getByTestId('saved-reason') as HTMLDetailsElement;
    expect(fold.open).toBe(false);
    expect(within(fold).getByText(REASON)).not.toBeVisible();
    expect(within(fold).getByText('Show my saved reason')).toBeInTheDocument();

    fireEvent.click(within(fold).getByText('Show my saved reason'));
    fold.open = true;
    fireEvent(fold, new Event('toggle'));
    await waitFor(() => expect(within(fold).getByText(REASON)).toBeVisible());
    expect(within(fold).getByText(`From your Five Whys on "${TOPIC}":`)).toBeVisible();
    expect(within(fold).getByText('Hide my saved reason')).toBeInTheDocument();
  });

  it('keeps the tick to one application, and never puts the reason in the letter', async () => {
    seed(['a', 'b']);
    saveReason();
    openAt('/application/?id=a&station=send');
    render(<ApplicationDesk />);
    const station = await sendStation();
    fireEvent.click(await within(station).findByLabelText(SAYS_WHY.label));
    const desks = loadApplicationDesks().desks;
    expect(desks.a.checklist[SAYS_WHY.id]).toBe(true);
    expect(desks.b?.checklist[SAYS_WHY.id]).toBeUndefined();
    expect(letterText(desks.a.letter)).not.toContain(REASON);
    expect(localStorage.getItem(APPLICATION_DESK_KEY)).not.toContain(REASON);

    cleanup();
    openAt('/application/?id=b&station=send');
    render(<ApplicationDesk />);
    const other = await sendStation();
    expect(await within(other).findByLabelText(SAYS_WHY.label)).not.toBeChecked();
  });

  it('leaves "Mark as sent" as it was: the question never blocks it', async () => {
    seed(['a']);
    saveReason();
    openAt('/application/?id=a&station=send');
    render(<ApplicationDesk />);
    const station = await sendStation();
    expect(await within(station).findByLabelText(SAYS_WHY.label)).not.toBeChecked();
    const sent = screen.getByRole('region', { name: 'Sent it?' });
    const button = within(sent).getByRole('button', { name: /Mark as sent/ });
    // The letter is empty, so the computed checks have nothing to fail on;
    // the unticked question adds no blocker.
    expect(button).not.toHaveTextContent('anyway');
    fireEvent.click(button);
    expect(loadApplications().applications[0].sentOn).toBe(localDate());
  });
});
