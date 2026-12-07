import { expect, type Page, test } from '@playwright/test';
import { rate, readStorage, useStudentProfile, waitForHydration } from './helpers';

// One recording at a time, with a fake microphone and no sound.
test.describe.configure({ mode: 'serial' });
test.use({
  permissions: ['microphone'],
  launchOptions: {
    args: ['--mute-audio', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  },
});

async function rateAll(page: Page, value: number) {
  for (const label of ['Confidence', 'Clarity', 'Rapport', 'Authenticity']) {
    await rate(page, label, value);
  }
}

test('a recorded rep runs the clock, saves its length, and leaves its fix for the next rep', async ({
  page,
}) => {
  // The preview server sends only the site-wide headers. In production the
  // microphone is allowed on this route, so give the page that header.
  await page.route('**/networking-practice/', async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      headers: {
        ...response.headers(),
        'permissions-policy': 'camera=(), microphone=(self), geolocation=(), payment=()',
      },
    });
  });
  await useStudentProfile(page);
  await page.goto('/networking-practice/');
  await waitForHydration(page);

  const flow = page.locator('[data-guide="rep-flow"]');
  await expect(flow.locator('[aria-current="step"]')).toContainText('Write it');
  await page
    .locator('#intro-draft')
    .fill('Hi, I am Jordan, a sophomore. What do interns own here?');
  await expect(flow.locator('[aria-current="step"]')).toContainText('Say it');

  await page.getByRole('button', { name: 'Record this rep' }).click();
  await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible();
  await page.waitForTimeout(2200);
  await page.getByRole('button', { name: 'Stop' }).click();
  await expect(page.locator('audio')).toBeVisible();
  await expect(page.locator('[data-guide="timer-elapsed"]')).toBeVisible();
  await expect(flow.locator('[aria-current="step"]')).toContainText('Rate it');

  await rateAll(page, 3);
  await page.locator('#reflection-nextFocus').fill('Slow down the opener');
  await page.locator('[data-guide="rep-save"]').click();
  await expect(page.locator('[data-guide="saved-rep"]')).toHaveCount(1);

  const sessions = JSON.parse((await readStorage(page, 'networking-practice-sessions')) ?? '[]');
  expect(sessions[0].attempts[0].durationSeconds).toBeGreaterThanOrEqual(1);

  // The ratings reset for the next rep, but the fix and next step stay in view.
  await expect(page.getByText('Not rated', { exact: true })).toHaveCount(4);
  const last = page.locator('[data-guide="last-rep"]');
  await expect(last).toContainText('Your fix: Slow down the opener');
  await expect(last).toContainText('Next step:');
  await expect(page.locator('[data-guide="saved-rep"]')).toContainText('Next step');
});
