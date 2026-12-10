import { expect, type Page, test } from '@playwright/test';
import {
  blockWrite,
  injectWriteFailure,
  rate,
  readStorage,
  useStudentProfile,
  waitForHydration,
} from './helpers';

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

test('a blocked rep save keeps the review available for retry', async ({ page }) => {
  await injectWriteFailure(page);
  await page.goto('/networking-practice/');
  await waitForHydration(page);
  const draft = 'Hi, I am Jordan. What projects do library interns help with?';
  const fix = 'Ask one specific question.';
  await page.locator('#intro-draft').fill(draft);
  await rateAll(page, 3);
  const note = page.locator('#reflection-nextFocus');
  await note.fill(fix);
  await blockWrite(page, 'networking-practice-sessions');

  await page.getByRole('button', { name: 'Save this rep' }).click();
  await expect(page.getByRole('alert')).toContainText('Could not save this rep');
  await expect(page.getByText('You have saved 60 sessions', { exact: false })).toHaveCount(0);
  await expect(note).toHaveValue(fix);
  await expect(page.locator('#intro-draft')).toHaveValue(draft);
  expect(await readStorage(page, 'networking-practice-sessions')).toBeNull();

  await blockWrite(page, null);
  await page.getByRole('button', { name: 'Retry saving rep' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Could not save this rep' })).toHaveCount(
    0
  );
  await expect(page.locator('[data-guide="last-rep"]')).toContainText(fix);
  expect(
    JSON.parse((await readStorage(page, 'networking-practice-sessions')) ?? '[]')
  ).toHaveLength(1);
});
