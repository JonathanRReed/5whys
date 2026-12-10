import { expect, type Page, test } from '@playwright/test';
import { useStudentProfile, waitForHydration, watchConsoleErrors } from './helpers';

/** Hold every script back, as a slow phone does, until the test lets it go. */
async function holdScripts(page: Page) {
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/_astro/*.js', async (route) => {
    await gate;
    await route.continue();
  });
  return () => release();
}

test.use({ serviceWorkers: 'block' });

test('the desk is readable before its script, and keeps what was typed', async ({ page }) => {
  const errors = watchConsoleErrors(page);
  const release = await holdScripts(page);
  await page.goto('/application/', { waitUntil: 'commit' });

  await expect(page.getByRole('heading', { name: 'Paste the job posting' })).toBeVisible();
  await page.getByLabel('Job description').fill('Cashier\nRequirements\n- Count a drawer');
  release();
  await waitForHydration(page);

  await expect(page.getByLabel('Job description')).toHaveValue(/Count a drawer/);
  await expect(page.getByRole('button', { name: 'Decode the posting' })).toBeEnabled();
  expect(errors).toEqual([]);
});

test('a press on the sample before the desk is ready still decodes it', async ({ page }) => {
  const release = await holdScripts(page);
  await page.goto('/application/', { waitUntil: 'commit' });
  await page.getByRole('button', { name: 'Try it with this sample' }).click();
  release();

  await expect(page.getByRole('heading', { name: 'Check the name, then start' })).toBeVisible();
});

test('a returning visitor sees their application name before the desk loads', async ({ page }) => {
  const errors = watchConsoleErrors(page);
  await useStudentProfile(page);
  await page.addInitScript(() => {
    window.localStorage.setItem(
      'career-applications',
      JSON.stringify({
        version: 1,
        activeId: 'a',
        applications: [
          {
            id: 'a',
            title: 'Library "aide" \\ clerk',
            company: 'City Library',
            deadline: null,
            roleId: null,
            createdAt: 1,
            updatedAt: 1,
          },
        ],
      })
    );
  });
  const release = await holdScripts(page);
  await page.goto('/application/', { waitUntil: 'commit' });

  const placeholder = page.getByTestId('desk-placeholder');
  await expect(placeholder).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Paste the job posting' })).toBeHidden();
  // The name is drawn by CSS from what was read before paint, quotes and all.
  expect(
    await placeholder
      .locator('.desk-name-title')
      .evaluate((element) => getComputedStyle(element, '::before').content)
  ).toBe('"Library \\"aide\\" \\\\ clerk"');
  const strip = await placeholder.getByText('Before you send').boundingBox();

  release();
  await waitForHydration(page);
  await expect(placeholder).toHaveCount(0);
  await expect(page.getByText('Library "aide" \\ clerk').first()).toBeVisible();
  // The station strip lands where the outline held it.
  const tab = await page.getByRole('tab', { name: /Before you send/ }).boundingBox();
  expect(Math.abs((tab?.y ?? 0) - (strip?.y ?? 999))).toBeLessThan(24);
  expect(errors).toEqual([]);
});

test('the dashboard shows the right outline, and keeps what was typed', async ({ page }) => {
  const release = await holdScripts(page);
  await page.goto('/dashboard/', { waitUntil: 'commit' });
  await expect(page.getByRole('heading', { name: 'Nothing saved yet' })).toBeVisible();
  await page.getByLabel('Role').fill('Cashier');
  release();
  await waitForHydration(page);
  await expect(page.getByLabel('Role')).toHaveValue('Cashier');
  await expect(page.getByRole('button', { name: 'Track this application' })).toBeEnabled();

  // With work saved, the first-visit page is never drawn.
  await page.getByRole('button', { name: 'Track this application' }).click();
  await page.unroute('**/_astro/*.js');
  const again = await holdScripts(page);
  await page.reload({ waitUntil: 'commit' });
  await expect(page.getByText('Where things stand')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Nothing saved yet' })).toBeHidden();
  again();
});

test('pay keeps an amount typed before its script', async ({ page }) => {
  const release = await holdScripts(page);
  await page.goto('/pay/', { waitUntil: 'commit' });
  await page.getByLabel('Base pay').first().fill('18');
  release();
  await waitForHydration(page);

  await expect(page.getByLabel('Base pay').first()).toHaveValue('18');
  await expect(page.getByText('The lines fill in once you type the base pay.')).toHaveCount(0);
});
