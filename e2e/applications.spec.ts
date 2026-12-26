import { expect, test } from '@playwright/test';
import { blockWrite, injectWriteFailure, readStorage, waitForHydration } from './helpers';

// Local date math, matching how the store parses 'YYYY-MM-DD'.
const isoDaysFromNow = (days: number): string => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

test('a deadline on the empty dashboard starts the studio', async ({ page }) => {
  await page.goto('/dashboard/');
  await waitForHydration(page);

  await expect(page.getByRole('heading', { name: 'Nothing saved yet' })).toBeVisible();

  await page.getByLabel('Role').fill('Marketing Intern');
  await page.getByLabel('Company').fill('City Parks Department');
  await page.getByLabel('Deadline').fill(isoDaysFromNow(10));
  await page.getByRole('button', { name: 'Track this application' }).click();

  await expect(page.getByRole('heading', { name: 'One application in motion' })).toBeVisible();

  const row = page.locator('li[id^="app-row-"]').filter({ hasText: 'Marketing Intern' });
  await expect(row).toBeVisible();
  await expect(row.getByText('Due in 10 days')).toBeVisible();
  await expect(row.getByText('No decoded posting')).toBeVisible();
  // The posting is pasted on this application's own desk, not in whichever
  // interview role happens to be current.
  await expect(row.getByRole('link', { name: 'Paste the posting on the desk' })).toHaveAttribute(
    'href',
    /\/application\/\?id=.+&station=posting/
  );

  // The deadline-aware recommendation names the same application.
  await expect(
    page.getByText(/"Marketing Intern at City Parks Department" has no decoded posting/)
  ).toBeVisible();
});

test('a decoded role can be tracked from the Glow Up workspace', async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.setItem(
      'interview-glow-up-data',
      JSON.stringify({
        version: 1,
        roles: [
          {
            id: 'r1',
            jobTitle: 'Product Analyst',
            company: 'Acme',
            rawJdText: 'Analyst role',
            bullets: [
              {
                id: 'b1',
                text: 'Write SQL queries',
                status: 'active',
                primarySkillId: null,
                secondarySkillIds: [],
                suggestion: [],
              },
            ],
            createdAt: 1,
            updatedAt: 1,
          },
        ],
        stories: [],
        packets: [],
        currentRoleId: 'r1',
        currentPacketId: null,
      })
    );
  });

  await page.goto('/interview-glow-up/workspace/');
  await waitForHydration(page);
  await page.getByRole('button', { name: 'Track this application' }).click();

  const tracked = page.getByRole('link', { name: 'Tracked on your dashboard' });
  await expect(tracked).toBeVisible();
  await tracked.click();
  await waitForHydration(page);

  // The linked role's live title and decode state show through.
  const row = page.locator('li[id^="app-row-"]').filter({ hasText: 'Product Analyst' });
  await expect(row).toBeVisible();
  await expect(row.getByText('Posting decoded')).toBeVisible();
  await expect(row.getByText('No interview stories packed')).toBeVisible();
});

test('Dashboard keeps the application and the reason when writes fail', async ({ page }) => {
  await injectWriteFailure(page);
  await page.addInitScript(() => {
    localStorage.setItem(
      'career-applications',
      JSON.stringify({
        version: 1,
        activeId: 'first',
        applications: [
          { id: 'first', title: 'Library intern', updatedAt: 1, createdAt: 1 },
          { id: 'second', title: 'Lab assistant', updatedAt: 1, createdAt: 1 },
        ],
      })
    );
    localStorage.setItem(
      'career-application-desk',
      JSON.stringify({
        version: 1,
        desks: { second: { offer: { notes: 'Keep this offer note' } } },
      })
    );
  });
  await page.goto('/dashboard/');
  await waitForHydration(page);
  const row = page.locator('#app-row-second');
  const before = await readStorage(page, 'career-applications');
  const desks = await readStorage(page, 'career-application-desk');
  await blockWrite(page, 'career-applications');

  await row.getByRole('button', { name: 'Make active' }).click();
  await expect(row.getByRole('alert')).toHaveText(
    'Could not put this application in focus. Try again.'
  );
  await expect(row.getByText('In focus', { exact: true })).toHaveCount(0);

  await row.getByRole('button', { name: /^Mark as sent/ }).click();
  const markAnyway = row.getByRole('button', { name: /Mark as sent anyway/ });
  if (await markAnyway.isVisible()) await markAnyway.press('Enter');
  await expect(row.getByRole('alert')).toHaveText('Could not save the sent status.');
  await expect(row.getByText(/^Sent /)).toHaveCount(0);

  await row.getByRole('button', { name: /^Not applying/ }).click();
  const reason = row.getByLabel('Why not (optional)');
  await reason.fill('The schedule overlaps with a class.');
  await row.getByRole('button', { name: 'Set it aside' }).click();
  await expect(row.getByRole('alert')).toContainText('Could not set this application aside');
  await expect(reason).toHaveValue('The schedule overlaps with a class.');

  const remove = async () => {
    await row.getByRole('button', { name: 'Remove', exact: true }).click();
    await row.getByRole('button', { name: /^Remove it\?/ }).press('Enter');
  };
  await remove();
  await expect(row.getByRole('alert')).toHaveText('Could not remove this application. Try again.');
  expect(await readStorage(page, 'career-applications')).toBe(before);
  expect(await readStorage(page, 'career-application-desk')).toBe(desks);

  await blockWrite(page, 'career-application-desk');
  await remove();
  await expect(row.getByRole('alert')).toHaveText('Could not remove this application. Try again.');
  expect(
    JSON.parse((await readStorage(page, 'career-applications')) ?? '{}').applications
  ).toHaveLength(2);
  expect(await readStorage(page, 'career-application-desk')).toBe(desks);

  await blockWrite(page, null);
  await remove();
  await expect(row).toHaveCount(0);
  await expect(page.locator('#app-row-first')).toBeFocused();
});

test('a failed role rename keeps the form open for retry', async ({ page }) => {
  await injectWriteFailure(page);
  await page.addInitScript(() => {
    const timestamps = { createdAt: 1, updatedAt: 1 };
    localStorage.setItem(
      'career-applications',
      JSON.stringify({
        version: 1,
        activeId: 'first',
        applications: [{ id: 'first', title: 'Analyst', roleId: 'r1', ...timestamps }],
      })
    );
    localStorage.setItem(
      'interview-glow-up-data',
      JSON.stringify({
        version: 1,
        roles: [
          {
            id: 'r1',
            jobTitle: 'Analyst',
            company: 'Acme',
            rawJdText: 'Posting',
            bullets: [],
            ...timestamps,
          },
        ],
        stories: [],
        packets: [],
        currentRoleId: 'r1',
        currentPacketId: null,
      })
    );
  });
  await page.goto('/dashboard/');
  await waitForHydration(page);
  const row = page.locator('#app-row-first');
  await row.getByRole('button', { name: /^Edit\b/ }).click();
  const title = row.getByLabel('Role', { exact: true });
  await title.fill('Designer');
  const save = row.getByRole('button', { name: 'Save', exact: true });
  const role = async () =>
    JSON.parse((await readStorage(page, 'interview-glow-up-data')) ?? '{}').roles[0].jobTitle;
  await blockWrite(page, 'interview-glow-up-data');
  await save.click();
  await expect(row.getByRole('alert')).toBeVisible();
  await expect(title).toHaveValue('Designer');
  await expect(page.getByText('Saved Designer.', { exact: true })).toHaveCount(0);
  expect(await role()).toBe('Analyst');

  await blockWrite(page, null);
  await save.click();
  await expect(title).toHaveCount(0);
  expect(await role()).toBe('Designer');
});
