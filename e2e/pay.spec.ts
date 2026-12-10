import { expect, test } from '@playwright/test';
import { blockWrite, injectWriteFailure, readStorage, waitForHydration } from './helpers';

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
  expect(
    requests.filter((url) => /\/(glowup-banks|posting|parse|export)\.[^/]+\.js$/.test(url))
  ).toEqual([]);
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

test('a failed offer worksheet write keeps scratch and retries the same offer', async ({
  page,
}) => {
  await injectWriteFailure(page);
  await page.goto('/pay/');
  await waitForHydration(page);

  const base = page.getByLabel('Base pay');
  const paid = page.getByLabel('Paid');
  await base.fill('62k a year');
  await expect(base).toHaveValue('62k');
  await expect(paid).toHaveValue('year');
  await base.fill('$20/hour to $30/year');
  await expect(base).toHaveAttribute('aria-invalid', 'true');
  await expect(paid).toHaveValue('year');

  await base.fill('$20/hour');
  await expect(base).toHaveValue('$20');
  await expect(paid).toHaveValue('hour');
  await page.getByLabel('Hours a week').fill('40');
  await page.getByLabel('Weeks a year').fill('10');
  await expect(page.locator('dl > div').filter({ hasText: 'Total base pay' })).toContainText(
    '$8,000'
  );

  await page.getByRole('button', { name: 'Name and save this offer' }).click();
  await page.getByLabel('Role', { exact: true }).fill('Science camp assistant');
  const save = page.getByRole('button', { name: 'Save offer', exact: true });

  await blockWrite(page, 'career-applications');
  await save.click();
  await expect(page.getByRole('alert')).toContainText('Could not save the offer name');
  await expect(base).toHaveValue('$20');
  expect(await readStorage(page, 'career-applications')).toBeNull();

  await blockWrite(page, 'career-application-desk');
  await save.click();
  await expect(page.getByRole('alert')).toContainText('Your worksheet is still on this page');
  await expect(page).toHaveURL(/\/pay\/$/);
  expect(await readStorage(page, 'career-application-desk')).toBeNull();
  const appData = JSON.parse((await readStorage(page, 'career-applications')) ?? '{}');
  expect(appData.applications).toHaveLength(1);
  await page.getByLabel('Weeks a year').fill('12');

  const retry = page.getByRole('button', { name: 'Retry saving worksheet' });
  await retry.click();
  await expect(page.getByRole('alert')).toContainText('Your worksheet is still on this page');
  expect(await readStorage(page, 'career-applications')).toBe(JSON.stringify(appData));

  await blockWrite(page, null);
  await retry.click();
  await expect(page).toHaveURL(/\/pay\/\?id=/);
  await page.reload();
  await waitForHydration(page);
  await expect(base).toHaveValue('20');
  await expect(paid).toHaveValue('hour');
  await expect(page.getByLabel('Weeks a year')).toHaveValue('12');
  expect(await readStorage(page, 'career-applications')).toBe(JSON.stringify(appData));
});

test('Pay announces an invalid field and the corrected calculation while focus stays put', async ({
  page,
}) => {
  await page.goto('/pay/');
  await waitForHydration(page);
  await page.getByLabel('Base pay').fill('20');
  await page.getByLabel('Paid').selectOption('hour');
  await page.getByLabel('Weeks a year').fill('52');
  const hours = page.getByLabel('Hours a week');
  await hours.fill('101');
  await expect(hours).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByRole('status').filter({ hasText: /hours.*100/i })).toHaveCount(1, {
    timeout: 5000,
  });
  await expect(hours).toBeFocused();
  await hours.fill('25');
  await expect(hours).not.toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByRole('status').filter({ hasText: '$26,000 a year' })).toHaveCount(1, {
    timeout: 5000,
  });
  await expect(page.getByRole('status').filter({ hasText: /hours.*100/i })).toHaveCount(0);
  await expect(hours).toBeFocused();
});
