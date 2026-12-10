import { expect, test } from '@playwright/test';
import { waitForHydration } from './helpers';

/**
 * A first-time visitor is told each rule before they trip over it, and
 * nothing they write is dropped without a word.
 */

test('Pay keeps hours and notes written before the rate is known', async ({ page }) => {
  await page.goto('/pay/');
  await waitForHydration(page);
  await page.getByLabel('Hours a week').fill('40');
  await page.getByLabel('Weeks a year').fill('52');
  await page.getByLabel('Notes').fill('Ask about Saturday shifts');
  await page.getByRole('button', { name: 'Name and save this offer' }).click();
  await page.getByLabel('Role', { exact: true }).fill('Front desk');
  await page.getByRole('button', { name: 'Save offer' }).click();
  await expect(page.getByLabel('Hours a week')).toHaveValue('40');
  await expect(page.getByLabel('Notes')).toHaveValue('Ask about Saturday shifts');
  // The hint names the one thing still missing.
  await page.getByLabel('Base pay').fill('25');
  await expect(page.getByTestId('pay-missing-hint')).toContainText('how often this is paid');
});

test('an empty story library leads to the first story', async ({ page }) => {
  await page.goto('/interview-glow-up/workspace/?tab=vault');
  await waitForHydration(page);
  await page.getByRole('tab', { name: /Library/ }).click();
  await page.getByRole('button', { name: 'Write your first story' }).click();
  await expect(page.locator('#story-play')).toBeVisible();
  await expect(page.getByText(/3 words or more counts as an answer/).first()).toBeVisible();
});

test('the career review starts a guided path that hands off from tool to tool', async ({
  page,
}) => {
  await page.goto('/start/');
  await waitForHydration(page);
  await page.getByRole('button', { name: 'Student', exact: true }).click();
  await expect(page.getByRole('heading', { name: /biggest challenge/ })).toBeVisible();
  // The review ignores a tap that lands right after the question changes.
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: 'I have an offer to answer' }).click();

  const card = page.getByTestId('path-card');
  await expect(card).toContainText('Answer an offer');
  await expect(card).toContainText('2 stops');
  await page.getByRole('link', { name: /Start now/ }).click();
  await expect(page).toHaveURL(/\/pay\/\?guide=1$/);
  await waitForHydration(page);
  await expect(page.locator('[data-guide-bar]')).toContainText('Stop 1 of 2 on your path.');

  const coach = page.locator('aside[aria-label="Guide"]');
  await page.getByLabel('Base pay').fill('18');
  await page.getByLabel('Paid').selectOption('hour');
  await page.getByLabel('Hours a week').fill('20');
  await page.getByLabel('Weeks a year').fill('10');
  await expect(coach).toContainText('Guide finished');
  // The closing task is offered, and the way onward is the next stop.
  await expect(coach.locator('[data-guide-challenge="open"]').first()).toContainText(
    'Add a second offer and compare them'
  );
  const next = coach.getByRole('link', { name: 'Next stop: Check it against what you want' });
  await expect(next.first()).toHaveAttribute('href', '/career/?guide=1');
  await next.first().click();
  await waitForHydration(page);
  await expect(page.locator('[data-guide-bar]')).toContainText('Stop 2 of 2 on your path.');
  await expect(coach).toContainText('Step 1 of 7');

  // The review remembers how far along the path is.
  await page.goto('/start/');
  await waitForHydration(page);
  await expect(page.getByTestId('path-card')).toContainText('1 of 2 stops done');
});

test('the workspace fields keep their geometry while the island is loading', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  let releaseWorkspace!: () => void;
  const held = new Promise<void>((resolve) => {
    releaseWorkspace = resolve;
  });
  await page.route('**/_astro/InterviewGlowUpWorkspace.*.js', async (route) => {
    await held;
    await route.continue();
  });
  const field = page.getByLabel('Paste the job posting');
  let before: Awaited<ReturnType<typeof field.boundingBox>>;
  try {
    await page.goto('/interview-glow-up/workspace/', { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => document.fonts.ready.then(() => {}));
    // The guide is a separate island, so let it settle before sampling the form.
    await page.waitForFunction(() =>
      [...document.querySelectorAll('astro-island[ssr]')].every((island) =>
        island.getAttribute('component-url')?.includes('/InterviewGlowUpWorkspace.')
      )
    );
    await expect(field).toBeVisible();
    await expect(field).toBeDisabled();
    before = await field.boundingBox();
  } finally {
    releaseWorkspace();
  }
  await expect(field).toBeEnabled();
  expect(await field.boundingBox()).toEqual(before);
});
