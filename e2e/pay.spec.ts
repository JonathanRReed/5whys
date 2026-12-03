import { expect, test } from '@playwright/test';
import { waitForHydration } from './helpers';

test('the offer worksheet puts an offer into plain terms and requests nothing it does not have', async ({
  page,
}) => {
  const requests: string[] = [];
  const failed: string[] = [];
  page.on('request', (request) => requests.push(request.url()));
  page.on('response', (response) => {
    if (response.status() >= 400) failed.push(response.url());
  });
  await page.goto('/pay/');
  await waitForHydration(page);

  // Without wage figures built in, no search promises pay and no wage file is asked for.
  await expect(page.getByText('What the job tends to pay')).toHaveCount(0);
  await expect(page.getByLabel('Job title')).toHaveCount(0);
  const origin = new URL(page.url()).origin;
  expect(requests.every((url) => new URL(url).origin === origin)).toBe(true);

  // Nothing is assumed: hours and weeks are needed before an hourly figure appears.
  await page.getByLabel('Base pay').fill('6000');
  await page.getByLabel('Paid').selectOption('month');
  const worksOutTo = page.locator('dl > div').filter({ hasText: 'An hour' });
  await expect(worksOutTo).toContainText('Needs more detail');
  await page.getByLabel('Hours a week').fill('40');
  await page.getByLabel('Weeks a year').fill('10');
  await expect(worksOutTo).toContainText('an hour');
  await expect(worksOutTo).not.toContainText('Needs more detail');

  // A bonus typed as a percentage follows the base pay when the base pay is corrected.
  await page.getByLabel('Paid').selectOption('year');
  await page.getByLabel('Weeks a year').fill('52');
  await page.getByLabel('Base pay').fill('62000');
  await page.getByLabel('Guaranteed bonus, a year').fill('5%');
  const withBonus = page.locator('dl > div').filter({ hasText: 'With the guaranteed bonus' });
  await expect(withBonus).toContainText('65,100');
  await page.getByLabel('Base pay').fill('100000');
  await expect(withBonus).toContainText('105,000');
  expect(requests.some((url) => /oews|wages/i.test(url))).toBe(false);
  expect(failed).toEqual([]);
});

test('each figure shows its working with the visitor’s own numbers', async ({ page }) => {
  await page.goto('/pay/');
  await waitForHydration(page);
  await page.getByLabel('Base pay').fill('800');
  await page.getByLabel('Paid').selectOption('week');
  await page.getByLabel('Hours a week').fill('40');
  await page.getByLabel('Weeks a year').fill('50');
  const results = page.locator('[data-guide="offer-results"]');
  const working = (term: string) =>
    results.locator('dt', { hasText: term }).locator('~ dd[data-testid="pay-working"]');
  const figure = (term: string) => results.locator('dt', { hasText: term }).locator('+ dd');
  await expect(figure('Total base pay')).toHaveText('$40,000 over 50 weeks');
  await expect(working('Total base pay')).toHaveText('Worked out as $800 × 50');
  await expect(figure('A month of work')).toHaveText('$3,467 a month');
  await expect(working('A month of work')).toHaveText('Worked out as $800 × 52 ÷ 12');
  await expect(working('An hour')).toHaveText('Worked out as $800 ÷ 40');
  await expect(results).toContainText('A month counts 52 weeks over 12 months.');

  await page.getByLabel('Base pay').fill('44k to 48k');
  await page.getByLabel('Paid').selectOption('year');
  await page.getByLabel('Weeks a year').fill('52');
  await expect(figure('An hour')).toHaveText('$21.15 to $23.08 an hour');
  await expect(working('An hour')).toHaveText('Worked out as $44,000 to $48,000, each ÷ 52 ÷ 40');

  await page.getByLabel('Weeks a year').fill('');
  await expect(figure('An hour')).toHaveText('Needs more detail');
  await expect(working('An hour')).toHaveText('needs weeks a year');
});
