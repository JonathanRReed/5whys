import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it } from 'vitest';
import CareerDashboard from '../src/components/CareerDashboard';
import { offerFigureRows } from '../src/components/pay/PayTool';
import { createEmptyDesk, type OfferWorksheet } from '../src/lib/application-desk';
import { readCareerDashboard } from '../src/lib/career-bridge';
import { createDefaultData, createRole } from '../src/lib/glowup-store';
import { buildDeepSignalReport, createBulletRecord, EMPTY_SESSION } from '../src/lib/resume-game';

beforeEach(() => localStorage.clear());
afterEach(cleanup);

it.each(['resume', 'reflection', 'networking', 'interview'])(
  'recognizes saved %s work before a full exercise is complete',
  (tool) => {
    if (tool === 'resume') {
      localStorage.setItem(
        'resume-game-session-v2',
        JSON.stringify({
          ...EMPTY_SESSION,
          resumeText: 'A resume draft awaiting review.',
          needsRescan: true,
        })
      );
    } else if (tool === 'reflection') {
      localStorage.setItem(
        'career-why-session-v2',
        JSON.stringify({
          track: 'interest',
          topic: 'Teaching',
          responses: ['I enjoy explaining ideas.', '', '', '', ''],
        })
      );
    } else if (tool === 'networking') {
      localStorage.setItem(
        'networking-practice-draft',
        JSON.stringify({ text: 'A practice introduction.' })
      );
    } else {
      localStorage.setItem(
        'interview-glow-up-data',
        JSON.stringify(
          createRole(createDefaultData(), {
            jobTitle: 'Community coordinator',
            company: '',
            rawJdText: 'Organize events.',
            bullets: [],
          })
        )
      );
    }
    expect(readCareerDashboard().hasData).toBe(true);
    render(<CareerDashboard />);
    expect(screen.queryByText('Nothing saved in this browser yet.')).not.toBeInTheDocument();
  }
);

it('prioritizes a rescan over advice based on older resume results', () => {
  localStorage.setItem(
    'resume-game-session-v2',
    JSON.stringify({
      ...EMPTY_SESSION,
      resumeText: 'A changed resume draft.',
      needsRescan: true,
      bullets: [createBulletRecord('Helped with tasks', 0)],
      lastAnalyzedAt: '2026-10-01T00:00:00Z',
      signalReport: { ...EMPTY_SESSION.signalReport, hardSkills: ['python'] },
    })
  );
  const dashboard = readCareerDashboard();
  expect(dashboard.recommendations[0].cta).toBe('Review changed resume');
  expect(dashboard.recommendations.some((item) => item.text.includes('lowest bullet scores'))).toBe(
    false
  );
  expect(dashboard.recommendations.some((item) => item.text.includes('Your resume shows'))).toBe(
    false
  );
});

it('shows a supported legacy resume draft without migrating or overwriting it', () => {
  localStorage.setItem('resume-game-text', 'Legacy resume draft');
  expect(readCareerDashboard().hasData).toBe(true);
  render(<CareerDashboard />);
  expect(screen.getByText('A resume draft, not reviewed yet.')).toBeVisible();
  expect(localStorage.getItem('resume-game-text')).toBe('Legacy resume draft');
  expect(localStorage.getItem('resume-game-session-v2')).toBeNull();
});

it('shows an intro draft alongside previous practice rounds', () => {
  localStorage.setItem(
    'networking-practice-draft',
    JSON.stringify({ text: 'A newer introduction.' })
  );
  localStorage.setItem(
    'networking-practice-sessions',
    JSON.stringify([
      {
        createdAt: '2026-09-01T00:00:00Z',
        ratings: { confidence: 3, clarity: 3, rapport: 3, authenticity: 3 },
      },
    ])
  );
  render(<CareerDashboard />);
  expect(screen.getByText('A newer introduction.')).toBeVisible();
  expect(screen.getByText('Your introduction draft.')).toBeVisible();
});

it('shows the latest story in the visitor’s words', () => {
  localStorage.setItem(
    'interview-glow-up-data',
    JSON.stringify({
      ...createRole(createDefaultData(), {
        jobTitle: 'Community coordinator',
        company: '',
        rawJdText: 'Organize events.',
        bullets: [],
      }),
      stories: [
        {
          id: 'existing-story',
          primarySkillId: 'python',
          otherSkillIds: [],
          trigger: 'Prior work',
          hook: 'Prior research work',
          proofSnippet: 'A reporting workflow',
          play: 'Built a workflow',
          proof: 'Used by the team',
          confidence: 60,
          questionPrompts: [],
          tags: [],
          createdAt: 1,
          updatedAt: 1,
        },
      ],
    })
  );
  render(<CareerDashboard />);
  expect(screen.getByText('Prior research work')).toBeVisible();
});

it('does not show an obsolete prominent resume score beside changed text', () => {
  localStorage.setItem(
    'resume-game-session-v2',
    JSON.stringify({
      ...EMPTY_SESSION,
      resumeText: 'Changed resume',
      needsRescan: true,
      bullets: [createBulletRecord('Helped with tasks', 0)],
      lastAnalyzedAt: '2026-09-01T00:00:00Z',
    })
  );
  render(<CareerDashboard />);
  expect(screen.getByText(/Saved resume results need a fresh analysis/)).toBeVisible();
  expect(screen.queryByText(/average bullet score across/)).toBeNull();
});

it('suppresses stale skills even when the old analysis found no achievement bullets', () => {
  const report = buildDeepSignalReport([], 'Skills: Python');
  expect(report.hardSkills).toContain('python');
  localStorage.setItem(
    'resume-game-session-v2',
    JSON.stringify({
      ...EMPTY_SESSION,
      resumeText: 'A new community-focused resume.',
      needsRescan: true,
      lastAnalyzedAt: '2026-09-01T00:00:00Z',
      signalReport: report,
      bullets: [],
    })
  );
  const dashboard = readCareerDashboard();
  expect(dashboard.resume?.needsRescan).toBe(true);
  expect(dashboard.resume?.hardSkills).toEqual([]);
  expect(dashboard.recommendations.filter((item) => item.tool === 'The Resume Game')).toHaveLength(
    1
  );
  expect(dashboard.recommendations[0].cta).toBe('Review changed resume');
  expect(dashboard.recommendations.some((item) => item.text.includes('Your resume shows'))).toBe(
    false
  );
});

it('distinguishes a saved reflection from a newer complete unsaved one', () => {
  localStorage.setItem(
    'career-why-history',
    JSON.stringify([
      {
        id: 'saved',
        timestamp: '2026-09-01T00:00:00Z',
        updatedAt: '2026-09-01T00:00:00Z',
        version: 2,
        track: 'interest',
        topic: 'Research',
        responses: Array(5).fill('Saved research answer.'),
        whyStatement: 'Saved research statement.',
        rootReason: 'Saved reason.',
        nextStep: 'Test research.',
      },
    ])
  );
  localStorage.setItem(
    'career-why-session-v2',
    JSON.stringify({
      track: 'interest',
      topic: 'Teaching',
      responses: Array(5).fill('I want to help people learn.'),
    })
  );
  render(<CareerDashboard />);
  expect(screen.getByText('Saved research statement.')).toBeVisible();
  expect(
    screen.getByText(/Current reflection on Teaching is complete but not yet saved/)
  ).toBeVisible();
});

it('shows the highest-scoring line and the offer total, and writes nothing', () => {
  const strong = 'Trained 6 new volunteers, cutting weekend sign-up errors from 9 to 2';
  localStorage.setItem(
    'resume-game-session-v2',
    JSON.stringify({
      ...EMPTY_SESSION,
      needsRescan: false,
      bullets: [createBulletRecord('Helped with tasks', 0), createBulletRecord(strong, 1)],
      lastAnalyzedAt: '2026-09-01T00:00:00Z',
    })
  );
  localStorage.setItem(
    'career-applications',
    JSON.stringify({
      version: 1,
      activeId: 'camp',
      applications: [
        { id: 'camp', title: 'Camp counselor', company: 'Lakeside', createdAt: 1, updatedAt: 1 },
      ],
    })
  );
  localStorage.setItem(
    'career-application-desk',
    JSON.stringify({
      version: 1,
      desks: {
        camp: {
          offer: { basePay: 17, payPeriod: 'hour', hoursPerWeek: 25, weeksPerYear: 10 },
        },
      },
    })
  );
  const before = JSON.stringify({ ...localStorage });
  render(<CareerDashboard />);
  const index = within(screen.getByTestId('plate-index'));
  expect(index.getByText(strong)).toBeVisible();
  expect(index.queryByText('Helped with tasks')).toBeNull();
  expect(index.getByText('$4,250 over 10 weeks')).toBeVisible();
  expect(index.getByText('Camp counselor at Lakeside. Base pay before taxes.')).toBeVisible();
  // Plates with no work say so.
  expect(index.getAllByText(/^Nothing saved yet\./)).toHaveLength(3);
  expect(JSON.stringify({ ...localStorage })).toBe(before);
});

it.each([
  {
    changes: { basePay: 20, basePayTo: 25, payPeriod: 'hour' },
    row: 'An hour',
    label: 'Base pay before taxes.',
  },
  {
    changes: { basePay: 60_000, payPeriod: 'year', guaranteedBonus: 5_000, variablePay: 2_000 },
    row: 'With the guaranteed bonus',
    label: 'Pay with the guaranteed bonus, before taxes.',
  },
  {
    changes: {
      basePay: 60_000,
      basePayTo: 70_000,
      payPeriod: 'year',
      percentOfBase: { guaranteedBonus: 5 },
    },
    row: 'With the guaranteed bonus',
    label: 'Pay with the guaranteed bonus, before taxes.',
  },
] satisfies { changes: Partial<OfferWorksheet>; row: string; label: string }[])(
  'shows the same offer figure as the worksheet row "$row"',
  ({ changes, row, label }) => {
    const offer = { ...createEmptyDesk().offer, ...changes };
    localStorage.setItem(
      'career-applications',
      JSON.stringify({
        version: 1,
        activeId: 'library',
        applications: [{ id: 'library', title: 'Library assistant', createdAt: 1, updatedAt: 1 }],
      })
    );
    localStorage.setItem(
      'career-application-desk',
      JSON.stringify({ version: 1, desks: { library: { offer } } })
    );
    const figure = offerFigureRows(offer).find((figure) => figure.term === row);
    if (!figure) throw new Error(`Missing worksheet row: ${row}`);
    render(<CareerDashboard />);
    const index = within(screen.getByTestId('plate-index'));
    expect(index.getByText(figure.value)).toBeVisible();
    expect(index.getByText(`Library assistant. ${label}`)).toBeVisible();
  }
);

it('lists all six plates in order, each empty, before anything is saved', () => {
  render(<CareerDashboard />);
  const index = within(screen.getByTestId('plate-index'));
  expect(index.getAllByRole('link').map((link) => link.textContent)).toEqual([
    'The Five Whys',
    'The Resume Game',
    'Networking Practice',
    'Interview Glow Up',
    'The Application Desk',
    'Pay',
  ]);
  expect(index.getAllByText(/^Nothing saved yet\./)).toHaveLength(6);
});
