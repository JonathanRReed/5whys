/**
 * Launch QA regressions that need real storage or a second tab: two pages in
 * one browser context share localStorage and receive each other's storage
 * events, as two tabs do. Each test names its finding.
 */
import { readFile } from 'node:fs/promises';
import { type BrowserContext, expect, type Page, test } from '@playwright/test';
import JSZip from 'jszip';
import { readStorage, useStudentProfile, waitForHydration } from './helpers';

type SeedApp = { id: string; title: string; company?: string };

/** Write applications (and optionally other stores) on the site's origin. */
async function seed(page: Page, apps: SeedApp[], extra: Record<string, unknown> = {}) {
  await page.goto('/');
  await page.evaluate(
    ({ apps, extra }) => {
      window.localStorage.setItem(
        'career-applications',
        JSON.stringify({
          version: 1,
          activeId: apps[0]?.id ?? null,
          applications: apps.map((app) => ({
            id: app.id,
            title: app.title,
            company: app.company ?? '',
            deadline: null,
            roleId: null,
            createdAt: 1,
            updatedAt: 1,
          })),
        })
      );
      for (const [key, value] of Object.entries(extra)) {
        window.localStorage.setItem(key, JSON.stringify(value));
      }
    },
    { apps, extra }
  );
}

async function open(context: BrowserContext, path: string) {
  const page = await context.newPage();
  await page.goto(path);
  await waitForHydration(page);
  return page;
}

const resumeSession = (volunteers: number) => ({
  resumeText: [
    'Sam Lee',
    'sam@example.edu',
    '',
    'EXPERIENCE',
    'Volunteer Coordinator, Harbor Street Food Bank | Jan 2025 - Present',
    `- Built a spreadsheet tracking ${volunteers} volunteers.`,
    '- Ran the front desk on Saturday mornings for the pantry.',
    '- Wrote the weekly newsletter for 200 readers.',
  ].join('\n'),
  bullets: [],
  lastAnalyzedAt: null,
  needsRescan: true,
});

test('clearing everything in one tab also empties a tool open in another', async ({
  page,
  context,
}) => {
  await useStudentProfile(page);
  const career = await open(context, '/career/');
  await career.locator('#career-topic').fill('Something private about my family');
  await expect.poll(() => readStorage(career, 'career-why-session-v2')).toContain('private');

  const dashboard = await open(context, '/dashboard/');
  await dashboard.getByRole('button', { name: 'Clear everything on this device' }).click();
  await dashboard.getByRole('button', { name: 'Delete everything now' }).press('Enter');
  // The other tab loads again when it hears of the clear; a read that lands
  // in the middle of that is tried again.
  await expect
    .poll(() => readStorage(career, 'career-why-session-v2').catch(() => 'reloading'))
    .toBeNull();

  await career.bringToFront();
  await waitForHydration(career);
  await expect(career.locator('#career-topic')).toHaveValue('');
  // And nothing typed afterwards can bring the cleared words back.
  expect(await readStorage(career, 'career-why-session-v2')).toBeNull();
});

test('a cleared device is not written back by an interview workspace open in another tab', async ({
  page,
  context,
}) => {
  await useStudentProfile(page);
  const workspace = await open(context, '/interview-glow-up/workspace/');
  await workspace
    .getByLabel(/Job title/)
    .first()
    .fill('Private role title');
  await expect
    .poll(() => readStorage(workspace, 'interview-glow-up-data'))
    .toContain('Private role title');

  const dashboard = await open(context, '/dashboard/');
  await dashboard.getByRole('button', { name: 'Clear everything on this device' }).click();
  await dashboard.getByRole('button', { name: 'Delete everything now' }).press('Enter');
  // The dashboard goes home after a clear; a read during that is tried again.
  await expect
    .poll(() => readStorage(dashboard, 'interview-glow-up-data').catch(() => 'reloading'))
    .toBeNull();

  // The workspace tab reloads empty; leaving it must not save the old role back.
  await workspace.bringToFront();
  await expect
    .poll(() =>
      workspace
        .getByLabel(/Job title/)
        .first()
        .inputValue()
        .catch(() => 'reloading')
    )
    .toBe('');
  await workspace.goto('/about/');
  await expect
    .poll(() => readStorage(workspace, 'interview-glow-up-data').catch(() => 'reloading'))
    .toBeNull();
});

test('a cleared device empties a pay worksheet that was never saved', async ({ page, context }) => {
  await useStudentProfile(page);
  const pay = await open(context, '/pay/');
  await pay.getByLabel('Base pay').fill('87654');
  const dashboard = await open(context, '/dashboard/');
  await dashboard.getByRole('button', { name: 'Clear everything on this device' }).click();
  await dashboard.getByRole('button', { name: 'Delete everything now' }).press('Enter');
  await pay.bringToFront();
  await expect(pay.getByLabel('Base pay')).toHaveValue('');
});

test('finding 3: the tailored download uses the resume as saved now', async ({ page }) => {
  await useStudentProfile(page);
  await seed(page, [{ id: 'a', title: 'Program assistant' }], {
    'resume-game-session-v2': resumeSession(30),
  });
  await page.goto('/application/?id=a&station=resume');
  await waitForHydration(page);
  await expect(page.getByText('Built a spreadsheet tracking 30 volunteers.')).toBeVisible();

  // The resume is corrected without this page being told (as from a tab that
  // was asleep). The download notices and refuses to use the old copy.
  await page.evaluate(
    (session) => window.localStorage.setItem('resume-game-session-v2', JSON.stringify(session)),
    resumeSession(45)
  );
  await page.getByRole('button', { name: 'Download the resume for this role (.docx)' }).click();
  await expect(page.getByText(/Your resume changed in another tab/)).toBeVisible();
  await expect(page.getByText('Built a spreadsheet tracking 45 volunteers.')).toBeVisible();

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download the resume for this role (.docx)' }).click(),
  ]);
  const path = await download.path();
  const zip = await JSZip.loadAsync(await readFile(path));
  const xml = (await zip.file('word/document.xml')?.async('string')) ?? '';
  expect(xml).toContain('45 volunteers');
  expect(xml).not.toContain('30 volunteers');
});

test('finding 3: a correction saved in another tab shows on the open desk', async ({
  page,
  context,
}) => {
  await useStudentProfile(page);
  await seed(page, [{ id: 'a', title: 'Program assistant' }], {
    'resume-game-session-v2': resumeSession(30),
  });
  const desk = await open(context, '/application/?id=a&station=resume');
  await expect(desk.getByText('Built a spreadsheet tracking 30 volunteers.')).toBeVisible();
  const other = await context.newPage();
  await other.goto('/');
  await other.evaluate(
    (session) => window.localStorage.setItem('resume-game-session-v2', JSON.stringify(session)),
    resumeSession(45)
  );
  await expect(desk.getByText('Built a spreadsheet tracking 45 volunteers.')).toBeVisible();
});

test('findings 12 and 17: decimal commas and huge numbers on the pay page', async ({ page }) => {
  await useStudentProfile(page);
  await page.goto('/pay/');
  await waitForHydration(page);
  await page.getByLabel('Base pay').fill('26,50');
  await page.getByLabel('Paid').selectOption('hour');
  await page.getByLabel('Hours a week').fill('40');
  await page.getByLabel('Weeks a year').fill('52');
  const worksOut = page.locator('dt', { hasText: 'An hour' }).locator('+ dd');
  await expect(worksOut).toHaveText('$26.50 an hour');

  await page.getByLabel('Base pay').fill('26,5000');
  await expect(page.getByLabel('Base pay')).toHaveAttribute('aria-invalid', 'true');

  await page.getByLabel('Base pay').fill('9'.repeat(308));
  await expect(page.getByLabel('Base pay')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByText('∞')).toHaveCount(0);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test('finding 18: the storage panel measures again after an import', async ({ page }) => {
  await useStudentProfile(page);
  await seed(page, [{ id: 'a', title: 'Program assistant' }], {
    'career-application-desk': {
      version: 1,
      desks: { a: { letter: { hook: 'x'.repeat(30000) } } },
    },
  });
  await page.goto('/dashboard/');
  await waitForHydration(page);
  await page.getByRole('button', { name: 'Measure it' }).click();
  const total = page.getByTestId('storage-total');
  await expect(total).toBeVisible();
  const before = await total.textContent();
  await page.getByLabel('Import a 5 Whys Career Studio export file').setInputFiles({
    name: 'small.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        format: '5whys-career-studio',
        version: 2,
        exportedAt: '',
        stores: {
          'career-applications': {
            version: 1,
            activeId: null,
            applications: [
              {
                id: 's',
                title: 'Small',
                company: '',
                deadline: null,
                roleId: null,
                createdAt: 1,
                updatedAt: 1,
              },
            ],
          },
        },
      })
    ),
  });
  await page.getByRole('button', { name: 'Replace all work covered by backups' }).click();
  await page.getByRole('button', { name: 'Replace all work covered by backups?' }).press('Enter');
  await expect(total).not.toHaveText(before ?? '');
});

test.describe('finding 20: the career review at phone width', () => {
  test.use({ viewport: { width: 320, height: 720 } });

  test('the question gets the full width in OpenDyslexic', async ({ page }) => {
    await page.addInitScript(() => window.localStorage.setItem('career-tools-font', 'dyslexic'));
    await page.goto('/start/');
    await waitForHydration(page);
    const heading = page.getByRole('heading', { name: 'Where are you in your career?' });
    const box = await heading.boundingBox();
    expect(box?.width ?? 0).toBeGreaterThan(250);
  });
});

test('clearing the career review forgets the saved answers too', async ({ page }) => {
  await useStudentProfile(page);
  await page.goto('/start/');
  await waitForHydration(page);
  await expect(page.getByText(/Welcome back/)).toBeVisible();
  await page.getByRole('button', { name: 'Start over' }).click();
  await page.getByRole('button', { name: 'Clear both answers' }).press('Enter');
  // The saved answers are gone, not only this screen. (The test's own
  // profile helper writes it again on every load, so a reload proves nothing.)
  expect(await readStorage(page, 'career-tools-profile')).toBeNull();
  await expect(page.getByText(/Welcome back/)).toHaveCount(0);
});

test('the dashboard follows an application added in another tab', async ({ page, context }) => {
  await useStudentProfile(page);
  await seed(page, [{ id: 'a', title: 'Library assistant' }]);
  const dashboard = await open(context, '/dashboard/');
  await expect(dashboard.getByText('Library assistant').first()).toBeVisible();
  const other = await open(context, '/dashboard/');
  await other.evaluate(() => {
    const data = JSON.parse(localStorage.getItem('career-applications') ?? '{}');
    data.applications[0].title = 'Research assistant';
    localStorage.setItem('career-applications', JSON.stringify(data));
  });
  await dashboard.bringToFront();
  await expect(dashboard.getByText('Research assistant').first()).toBeVisible();
  await expect(dashboard.getByText('Library assistant')).toHaveCount(0);
});

test('an unfinished step stays with its application across a switch', async ({ page }) => {
  await useStudentProfile(page);
  await seed(page, [
    { id: 'a', title: 'Library assistant' },
    { id: 'b', title: 'Research assistant' },
  ]);
  await page.goto('/application/?id=a&station=posting');
  await waitForHydration(page);
  await page.getByLabel('Job description').fill('A posting half typed for the library role');
  await page.getByLabel('Switch').selectOption('b');
  await expect(page.getByLabel('Job description')).toHaveValue('');
  await page.getByLabel('Switch').selectOption('a');
  await expect(page.getByLabel('Job description')).toHaveValue(
    'A posting half typed for the library role'
  );
});
