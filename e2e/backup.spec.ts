import { expect, test } from '@playwright/test';
import { readStorage, waitForHydration, watchConsoleErrors } from './helpers';

for (const theme of ['night', 'dawn']) {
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
    await page.getByRole('button', { name: 'Replace everything here' }).click();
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
    await page.getByRole('button', { name: 'Replace everything here' }).click();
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

for (const theme of ['night', 'dawn']) {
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
    await expect(page.getByRole('button', { name: 'Replace everything here' })).toHaveCount(0);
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
  await page.getByRole('button', { name: 'Add to what is here' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Brought in 1 tracked application.' })
  ).toBeVisible();
});

test('a backup written in Chinese and larger than five MiB comes back on a new device', async ({
  page,
  browser,
}, testInfo) => {
  const text = '我在醫院做志工，幫病人找到診間。'.repeat(140_000);
  await page.goto('/dashboard/');
  await page.evaluate(
    (value) => localStorage.setItem('networking-practice-draft', JSON.stringify({ text: value })),
    text
  );
  await page.reload();
  await waitForHydration(page);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Export my work' }).click(),
  ]);
  const file = testInfo.outputPath('backup-cjk.json');
  await download.saveAs(file);
  const { stat } = await import('node:fs/promises');
  expect((await stat(file)).size).toBeGreaterThan(5 * 1024 * 1024);

  const other = await browser.newContext({ baseURL: testInfo.project.use.baseURL });
  const fresh = await other.newPage();
  await fresh.goto('/dashboard/');
  await waitForHydration(fresh);
  await fresh.getByLabel('Import a 5 Whys Career Studio export file').setInputFiles(file);
  await fresh.getByRole('button', { name: 'Add to what is here' }).click();
  await expect(fresh.getByRole('status').filter({ hasText: /^Brought in/ })).toBeVisible();
  const restored = await fresh.evaluate(
    () => JSON.parse(localStorage.getItem('networking-practice-draft') ?? '{}').text
  );
  expect(restored).toBe(text);
  await other.close();
});
