import { expect, test } from '@playwright/test';
import { readStorage, waitForHydration, watchConsoleErrors } from './helpers';

for (const theme of ['night']) {
  test(`a failed replacement preserves saved work and can be retried (${theme})`, async ({
    page,
  }, testInfo) => {
    const errors = watchConsoleErrors(page);
    await page.addInitScript((selectedTheme) => {
      localStorage.setItem('career-tools-theme', selectedTheme);
      const now = new Date().toISOString();
      localStorage.setItem(
        'career-tools-profile',
        JSON.stringify({ stage: 'student', focus: 'direction', updatedAt: now })
      );
      localStorage.setItem(
        'career-why-history',
        JSON.stringify([
          {
            id: 'saved-reflection',
            timestamp: now,
            rootReason: 'Original reflection',
            whyStatement: 'Original reflection',
            nextStep: 'Keep the saved work',
            track: 'interest',
            topic: 'biology',
            responses: ['a', 'b', 'c', 'd', 'e'],
            updatedAt: now,
            version: 3,
          },
        ])
      );
      localStorage.setItem('resume-game-session-v2', JSON.stringify({ bullets: [] }));
      localStorage.setItem('unrelated', 'keep');
      const setItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (
          key === 'career-why-history' &&
          value.includes('imported-reflection') &&
          sessionStorage.getItem('allow-backup-import') !== 'yes'
        ) {
          throw new DOMException('Storage is full', 'QuotaExceededError');
        }
        setItem.call(this, key, value);
      };
    }, theme);
    await page.goto('/dashboard/');
    await waitForHydration(page);
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    const original = await page.evaluate(() =>
      Object.fromEntries(
        [
          'career-tools-profile',
          'career-why-history',
          'resume-game-session-v2',
          'unrelated',
          'career-tools-theme',
        ].map((key) => [key, localStorage.getItem(key)])
      )
    );
    const now = new Date().toISOString();
    await page.getByLabel('Import a 5 Whys Career Studio export file').setInputFiles({
      name: 'backup.json',
      mimeType: 'application/json',
      buffer: Buffer.from(
        JSON.stringify({
          format: '5whys-career-studio',
          version: 1,
          exportedAt: now,
          stores: {
            'career-tools-profile': { stage: 'early', focus: 'interview', updatedAt: now },
            'career-why-history': [
              {
                id: 'imported-reflection',
                timestamp: now,
                rootReason: 'Imported reflection',
                whyStatement: 'Imported reflection',
                nextStep: 'Read the imported work',
                track: 'interest',
                topic: 'biology',
                responses: ['a', 'b', 'c', 'd', 'e'],
                updatedAt: now,
                version: 3,
              },
            ],
          },
        })
      ),
    });
    await page.getByRole('button', { name: 'Replace all work covered by backups' }).click();
    await page.getByRole('button', { name: 'Replace all work covered by backups?' }).press('Enter');
    await expect(page.getByRole('alert')).toContainText('Your previous saved work was restored.');
    await expect(page.getByRole('status').filter({ hasText: 'Brought in' })).toHaveCount(0);
    for (const [key, value] of Object.entries(original)) {
      expect(await readStorage(page, key)).toBe(value);
    }
    await page.getByRole('alert').scrollIntoViewIfNeeded();
    const controls = page.getByRole('alert').locator('..').locator('..');
    expect(await controls.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(
      true
    );
    await controls.screenshot({ path: testInfo.outputPath('backup-failure.png') });

    await page.evaluate(() => sessionStorage.setItem('allow-backup-import', 'yes'));
    await page.getByRole('button', { name: 'Replace all work covered by backups' }).click();
    await page.getByRole('button', { name: 'Replace all work covered by backups?' }).press('Enter');
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(page.getByRole('status').filter({ hasText: 'Brought in' })).toContainText(
      'Brought in 1 reflection, your career profile.'
    );
    expect(await readStorage(page, 'career-why-history')).toContain('imported-reflection');
    expect(await readStorage(page, 'career-tools-profile')).toContain('interview');
    expect(await readStorage(page, 'resume-game-session-v2')).toBeNull();
    expect(await readStorage(page, 'unrelated')).toBe('keep');
    expect(await readStorage(page, 'career-tools-theme')).toBe(theme);
    expect(errors).toEqual([]);
  });
}

for (const theme of ['night']) {
  test(`malformed application data leaves all saved work intact (${theme}, phone typeface)`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript((theme) => {
      localStorage.setItem('career-tools-theme', theme);
      localStorage.setItem('career-tools-font', 'dyslexic');
      localStorage.setItem(
        'career-tools-profile',
        JSON.stringify({ stage: 'student', focus: 'resume' })
      );
      localStorage.setItem(
        'career-applications',
        JSON.stringify({
          version: 1,
          applications: [
            {
              id: 'saved',
              title: 'Lab assistant',
              company: 'Water lab',
              createdAt: 1,
              updatedAt: 1,
            },
          ],
          activeId: 'saved',
        })
      );
      localStorage.setItem(
        'career-why-history',
        JSON.stringify([{ id: 'saved-reflection', topic: 'Biology' }])
      );
    }, theme);
    await page.goto('/dashboard/');
    await waitForHydration(page);
    const before = await page.evaluate(() => ({ ...localStorage }));
    await page.getByLabel('Import a 5 Whys Career Studio export file').setInputFiles({
      name: 'malformed.json',
      mimeType: 'application/json',
      buffer: Buffer.from(
        JSON.stringify({
          format: '5whys-career-studio',
          version: 1,
          stores: {
            'career-tools-profile': { stage: 'early', focus: 'interview' },
            'career-applications': 'x',
          },
        })
      ),
    });
    await expect(page.getByRole('alert')).toHaveText(
      'That file contains invalid data for "career-applications". Your saved work was not changed.'
    );
    await expect(
      page.getByRole('button', { name: 'Replace all work covered by backups' })
    ).toHaveCount(0);
    expect(await page.evaluate(() => ({ ...localStorage }))).toEqual(before);
    await page.getByRole('alert').scrollIntoViewIfNeeded();
    await page.screenshot({ path: testInfo.outputPath(`malformed-backup-${theme}.png`) });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true
    );
  });
}

test('restoring the first saved work keeps the import confirmation visible', async ({ page }) => {
  await page.goto('/dashboard/');
  await waitForHydration(page);
  await page.getByLabel('Import a 5 Whys Career Studio export file').setInputFiles({
    name: 'backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        format: '5whys-career-studio',
        version: 1,
        stores: { 'career-applications': { applications: [{ title: 'First application' }] } },
      })
    ),
  });
  await page.getByRole('button', { name: 'Overwrite work included in this file' }).click();
  await page
    .getByRole('button', { name: 'Overwrite saved work included in this file?' })
    .press('Enter');
  await expect(
    page.getByRole('status').filter({ hasText: 'Brought in 1 tracked application.' })
  ).toBeVisible();
});

test('a rejected second file clears the previous restore choice', async ({ page }) => {
  await page.goto('/dashboard/');
  await waitForHydration(page);
  await expect(page.getByRole('button', { name: /Import a file.*20 MB/ })).toBeVisible();

  const input = page.getByLabel('Import a 5 Whys Career Studio export file');
  await input.setInputFiles({
    name: 'first-backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        format: '5whys-career-studio',
        version: 1,
        stores: { 'career-applications': { applications: [{ title: 'Lab assistant' }] } },
      })
    ),
  });
  await expect(page.getByText('first-backup.json', { exact: true })).toBeVisible();
  await expect(page.getByText(/Work in this file comes from Tracked applications/)).toBeVisible();

  const replace = page.getByRole('button', {
    name: 'Replace all work covered by backups',
    exact: true,
  });
  await replace.dblclick();
  await expect(
    page.getByRole('button', { name: 'Replace all work covered by backups?' })
  ).toBeVisible();
  expect(await readStorage(page, 'career-applications')).toBeNull();

  await input.setInputFiles({
    name: 'corrupt-backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{invalid'),
  });
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByText('first-backup.json', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Replace all work covered/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Overwrite work included/ })).toHaveCount(0);
  expect(await readStorage(page, 'career-applications')).toBeNull();
});
