/**
 * Batch I, integration: flows that cross tools. Each test names its item.
 */
import { expect, type Page, test } from '@playwright/test';
import { createDefaultData, createRole } from '../src/lib/glowup-store';
import {
  nameTheJob,
  readStorage,
  useStudentProfile,
  waitForHydration,
  watchConsoleErrors,
} from './helpers';

const POSTING = `Operations Intern (Summer 2027)
Coastline Supply Co. | Ontario, CA

Required qualifications
- Working knowledge of Microsoft Excel, including sorting, filters, and basic formulas
- Clear written communication with vendors and drivers

Preferred qualifications
- Experience in retail, food service, or a warehouse`;

const desks = async (page: Page) =>
  JSON.parse((await readStorage(page, 'career-application-desk')) ?? 'null');

async function startApplication(page: Page) {
  await page.goto('/application/');
  await waitForHydration(page);
  await nameTheJob(page);
  await page.getByLabel('Role', { exact: true }).fill('Operations Intern (Summer 2027)');
  await page.getByLabel('Company or organization (optional)').fill('Coastline Supply Co.');
  await page.getByRole('button', { name: 'Start this application' }).click();
  await page.getByLabel('Job description').fill(POSTING);
  await page.getByRole('button', { name: 'Decode the posting' }).click();
  await page.getByRole('button', { name: /^Confirm the required and preferred ones/ }).click();
}

for (const link of ['a saved link', 'a title match only'] as const) {
  test(`item 4: "Parse again" keeps what was decided on the desk (${link})`, async ({ page }) => {
    const errors = watchConsoleErrors(page);
    await useStudentProfile(page);
    await startApplication(page);

    await page.getByRole('tab', { name: /Qualifications/ }).click();
    const row = (text: string) => page.locator('li', { hasText: text }).last();
    await row('Working knowledge of Microsoft Excel')
      .getByRole('radio', { name: 'Have it' })
      .check();
    await row('Working knowledge of Microsoft Excel')
      .getByRole('textbox')
      .fill('I keep the club budget in Excel');
    await row('Experience in retail').getByRole('radio', { name: 'Not yet' }).check();
    await expect
      .poll(async () => {
        const saved = await desks(page);
        const appId = Object.keys(saved?.desks ?? {})[0];
        return (saved?.desks?.[appId]?.qualifications ?? []).filter(
          (q: { status: string }) => q.status !== 'unset'
        ).length;
      })
      .toBe(2);
    const appId = new URL(page.url()).searchParams.get('id') as string;
    const glow = JSON.parse((await readStorage(page, 'interview-glow-up-data')) ?? '{}');
    const roleId = glow.currentRoleId as string;
    if (link === 'a title match only') {
      // An application added in Pay has no saved link: the desk and the
      // dashboard find its posting by title, and so must the remapping.
      await page.evaluate((id) => {
        const data = JSON.parse(localStorage.getItem('career-applications') ?? '{}');
        for (const app of data.applications ?? []) if (app.id === id) app.roleId = null;
        localStorage.setItem('career-applications', JSON.stringify(data));
      }, appId);
    }

    // The posting gains a line at the top, so every line moves, then is parsed again.
    await page.goto(`/interview-glow-up/workspace/?tab=decode&role=${roleId}`);
    await waitForHydration(page);
    await page.locator('#jd-text').fill(`Hiring now for summer.\n${POSTING}`);
    await page.getByRole('button', { name: 'Parse again' }).click();
    await expect
      .poll(async () => {
        const saved = JSON.parse((await readStorage(page, 'interview-glow-up-data')) ?? '{}');
        return saved.roles?.find((r: { id: string }) => r.id === roleId)?.parsedJdText ?? '';
      })
      .toContain('Hiring now for summer.');

    await page.goto(`/application/?id=${appId}&station=qualifications`);
    await waitForHydration(page);
    await page.reload();
    await waitForHydration(page);
    await expect(
      row('Working knowledge of Microsoft Excel').getByRole('radio', { name: 'Have it' })
    ).toBeChecked();
    await expect(row('Working knowledge of Microsoft Excel').getByRole('textbox')).toHaveValue(
      'I keep the club budget in Excel'
    );
    await expect(row('Experience in retail').getByRole('radio', { name: 'Not yet' })).toBeChecked();
    expect(errors).toEqual([]);
  });
}

/** One application on a decoded posting, with nothing yet on its desk. */
async function seedOne(page: Page, extra: Record<string, string> = {}) {
  const glow = createRole(createDefaultData(), {
    jobTitle: 'Library aide',
    company: 'City Library',
    rawJdText: 'Library aide\nShelve returned books',
    bullets: [],
  });
  await page.goto('/');
  await page.evaluate(
    ({ glow, extra }) => {
      localStorage.setItem(
        'career-tools-profile',
        JSON.stringify({ stage: 'student', focus: 'applying', updatedAt: '2026-11-13T00:00:00Z' })
      );
      localStorage.setItem('interview-glow-up-data', JSON.stringify(glow));
      localStorage.setItem(
        'career-applications',
        JSON.stringify({
          version: 1,
          activeId: 'a',
          applications: [
            {
              id: 'a',
              title: 'Library aide',
              company: 'City Library',
              deadline: null,
              roleId: glow.currentRoleId,
              createdAt: 1,
              updatedAt: 1,
            },
          ],
        })
      );
      for (const [key, value] of Object.entries(extra)) localStorage.setItem(key, value);
    },
    { glow, extra }
  );
  return glow.currentRoleId as string;
}

test('item 2: a bullet draft survives a reload, and opening the station writes nothing', async ({
  page,
}) => {
  await seedOne(page);
  await page.goto('/application/?id=a&station=bullets');
  await waitForHydration(page);
  expect(await desks(page)).toBeNull();

  await page
    .getByRole('textbox', { name: 'Pick one experience' })
    .fill('I shelve returned books every Saturday morning.');
  await page.getByRole('button', { name: 'Draft a bullet from what I wrote' }).click();
  await page.getByRole('textbox', { name: 'Verb', exact: true }).fill('Shelved');
  await page
    .getByRole('textbox', { name: 'What happened', exact: true })
    .fill('so the returns cart was empty by noon');
  const drafted = await page.getByTestId('bullet-draft').textContent();

  await page.reload();
  await waitForHydration(page);
  await expect(page.getByRole('textbox', { name: 'Verb', exact: true })).toHaveValue('Shelved');
  await expect(page.getByRole('textbox', { name: 'What happened', exact: true })).toHaveValue(
    'so the returns cart was empty by noon'
  );
  await expect(page.getByTestId('bullet-draft')).toHaveText(drafted ?? '');
});

test('item 10: a link that names a role opens on it, and an unknown one changes nothing', async ({
  page,
}) => {
  let glow = createRole(createDefaultData(), {
    jobTitle: 'Library aide',
    company: 'City Library',
    rawJdText: 'Library aide',
    bullets: [],
  });
  const first = glow.currentRoleId as string;
  glow = createRole(glow, {
    jobTitle: 'Bike shop helper',
    company: 'Spokes',
    rawJdText: 'Bike shop helper',
    bullets: [],
  });
  await page.goto('/');
  await page.evaluate((data) => {
    localStorage.setItem('interview-glow-up-data', JSON.stringify(data));
  }, glow);
  const before = await readStorage(page, 'interview-glow-up-data');

  // An unknown role: the page opens on the current one and writes nothing.
  await page.goto('/interview-glow-up/workspace/?role=nope');
  await waitForHydration(page);
  await expect(page.getByText('Prepping for')).toBeVisible();
  await expect(page.getByText('Bike shop helper at Spokes').first()).toBeVisible();
  await page.waitForTimeout(600);
  expect(await readStorage(page, 'interview-glow-up-data')).toBe(before);

  // A known role, as a dashboard link opened in a new tab carries it.
  await page.goto(`/interview-glow-up/workspace/?role=${first}`);
  await waitForHydration(page);
  await expect(page.getByText('Library aide at City Library').first()).toBeVisible();
  await expect
    .poll(
      async () =>
        JSON.parse((await readStorage(page, 'interview-glow-up-data')) ?? '{}').currentRoleId
    )
    .toBe(first);
  await expect(page.getByRole('link', { name: 'Rehearse out loud' })).toHaveAttribute(
    'href',
    `/interview-glow-up/rehearse/?role=${first}`
  );
});
