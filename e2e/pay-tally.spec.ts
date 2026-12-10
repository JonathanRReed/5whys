import { expect, type Page, test } from '@playwright/test';
import { useStudentProfile, waitForHydration } from './helpers';

async function openPay(page: Page, width: number, height: number) {
  await page.setViewportSize({ width, height });
  await page.goto('/pay/');
  await waitForHydration(page);
}

async function summerJob(page: Page) {
  await page.getByLabel('Base pay').fill('17');
  await page.getByLabel('Paid').selectOption('hour');
  await page.getByLabel('Hours a week').fill('25');
  await page.getByLabel('Weeks a year').fill('10');
}

test('on a phone the hourly and total ride the bottom edge until the total is on screen', async ({
  page,
}) => {
  await useStudentProfile(page);
  await openPay(page, 390, 700);
  const bar = page.getByTestId('pay-bar');

  // Half a worksheet has no total, so there is no bar to promise one.
  await page.getByLabel('Base pay').fill('17');
  await page.getByLabel('Paid').selectOption('hour');
  await page.getByLabel('Hours a week').fill('25');
  await expect(bar).toHaveCount(0);

  await page.getByLabel('Weeks a year').fill('10');
  await page.getByLabel('Base pay').focus();
  await page.getByLabel('Base pay').evaluate((field) => field.scrollIntoView({ block: 'center' }));
  await expect(bar).toContainText('$17.00 an hour');
  await expect(bar).toContainText('$4,250 over 10 weeks');
  await expect(page.getByTestId('pay-schedule')).toContainText('10 of 52 weeks, 25 hours a week.');

  // Tabbing down the form never leaves the focused field under the bar.
  await page.getByLabel('Base pay').focus();
  for (let step = 0; step < 8; step += 1) {
    await page.keyboard.press('Tab');
    await expect
      .poll(() =>
        page.evaluate(() => {
          const edge = document.querySelector('[data-testid="pay-bar"]');
          const field = document.activeElement;
          if (!edge?.checkVisibility() || !field || field === edge) return 0;
          return Math.max(
            0,
            Math.round(field.getBoundingClientRect().bottom - edge.getBoundingClientRect().top)
          );
        })
      )
      .toBe(0);
  }

  await page.getByLabel('Base pay').evaluate((field) => field.scrollIntoView({ block: 'center' }));
  await bar.click();
  await expect(page.locator('#pay-total')).toBeInViewport();
  await expect(bar).toBeHidden();
});

test('the guide keeps the bottom edge while it is open', async ({ page }) => {
  await useStudentProfile(page);
  await openPay(page, 390, 700);
  await summerJob(page);
  await page.getByLabel('Base pay').evaluate((field) => field.scrollIntoView({ block: 'center' }));
  await expect(page.getByTestId('pay-bar')).toBeVisible();
  // A radio today; a button once the guide becomes a margin note (look/shell).
  await page
    .getByRole('radio', { name: 'Guide me' })
    .or(page.getByRole('button', { name: 'Guide me' }))
    .click();
  await page.getByLabel('Base pay').evaluate((field) => field.scrollIntoView({ block: 'center' }));
  await expect(page.getByTestId('pay-bar')).toBeHidden();
});

test('on a wide screen the figures stay in view down the whole form', async ({ page }) => {
  await useStudentProfile(page);
  await openPay(page, 1280, 800);
  await summerJob(page);
  await page.getByLabel('Notes').evaluate((field) => field.scrollIntoView({ block: 'center' }));
  await expect(page.locator('#pay-total')).toBeInViewport();
  await expect(page.getByTestId('pay-bar')).toBeHidden();
});

test('the slip and the bar stay inside a narrow screen at large dyslexic text', async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem('career-tools-font', 'dyslexic'));
  await useStudentProfile(page);
  await openPay(page, 390, 844);
  await page.addStyleTag({ content: 'html{font-size:200% !important}' });
  await page.getByLabel('Base pay').fill('44000 to 48000');
  await page.getByLabel('Paid').selectOption('year');
  await page.getByLabel('Hours a week').fill('40');
  await page.getByLabel('Weeks a year').fill('52');
  await page.getByLabel('Base pay').evaluate((field) => field.scrollIntoView({ block: 'center' }));
  const outside = await page.evaluate(
    () =>
      [...document.querySelectorAll('#pay-figures *, [data-testid="pay-bar"]')].filter(
        (node) => node.getBoundingClientRect().right > document.documentElement.clientWidth + 1
      ).length
  );
  expect(outside).toBe(0);
});
