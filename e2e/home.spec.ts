import { expect, test } from '@playwright/test';
import { blockWrite, injectWriteFailure } from './helpers';

test('the homepage decodes a sample posting on the device with one press', async ({ page }) => {
  await page.goto('/');
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));
  const specimen = page.getByTestId('home-specimen');
  await specimen.scrollIntoViewIfNeeded();
  await expect(specimen.locator('mark')).toHaveCount(0);
  // The demo hydrates when it scrolls into view, so a press can land a moment
  // before it is live. Press until it takes, as a visitor would.
  await expect(async () => {
    // Once a press has taken, the button is renamed; do not press again.
    if ((await specimen.locator('mark').count()) === 0) {
      await page.getByRole('button', { name: 'Decode this posting' }).click({ timeout: 1000 });
    }
    await expect(specimen.locator('mark').first()).toBeVisible({ timeout: 2000 });
  }).toPass();
  // It also names what the posting leaves unsaid, with a question to ask.
  await expect(page.getByTestId('home-asks').getByRole('listitem')).not.toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Do this with a real posting' })).toHaveAttribute(
    'href',
    '/application/'
  );
  await page.getByRole('button', { name: 'Put it back' }).click();
  await expect(specimen.locator('mark')).toHaveCount(0);
  const origin = new URL(page.url()).origin;
  expect(requests.every((url) => new URL(url).origin === origin)).toBe(true);
});

test('a visitor picks their situation and lands in the tool with the guide on', async ({
  page,
}) => {
  await page.goto('/');
  const way = page.getByRole('region', { name: /What brought you here/ });
  await expect(way.getByRole('listitem')).toHaveCount(7);
  await way.getByRole('link', { name: /I found a job I want to apply for/ }).click();
  await expect(page).toHaveURL(/\/application\/\?guide=1&path=applying$/);
  await expect(page.getByRole('complementary', { name: 'Guide' })).toBeVisible();
});

test('a posting pasted into the demo is sorted and carried to the desk', async ({ page }) => {
  await page.goto('/');
  const posting =
    'Front Desk Assistant\n\nRequirements\n• Experience answering phones and greeting visitors\n• Comfortable with spreadsheets\n\nNice to have\n• Spanish language skills';
  await page.getByTestId('home-specimen').scrollIntoViewIfNeeded();
  await expect(async () => {
    if ((await page.getByTestId('home-own-posting').count()) === 0) {
      await page.getByRole('button', { name: 'Try your own posting' }).click({ timeout: 1000 });
    }
    await expect(page.getByTestId('home-own-posting')).toBeVisible({ timeout: 2000 });
  }).toPass();
  await page.getByTestId('home-own-posting').fill(posting);
  await page.getByRole('button', { name: 'Decode this posting' }).click();
  await expect(page.getByTestId('home-specimen').locator('mark')).toHaveCount(3);
  await page.getByRole('link', { name: 'Take this posting to the desk' }).click();
  await expect(page).toHaveURL(/\/application\/$/);
  await page.getByLabel(/^Role/).fill('Front Desk Assistant');
  await page.getByRole('button', { name: 'Start this application' }).click();
  await expect(page.getByLabel('Job description')).toHaveValue(posting);
  // Used once: it does not follow the visitor to the next application.
  expect(await page.evaluate(() => sessionStorage.getItem('desk-posting-handoff'))).toBeNull();
});

test('the sample posting box can be scrolled from the keyboard', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  const specimen = page.getByTestId('home-specimen');
  await specimen.focus();
  await expect(specimen).toBeFocused();
  const top = await specimen.evaluate((el) => el.scrollTop);
  await page.keyboard.press('PageDown');
  await expect.poll(() => specimen.evaluate((el) => el.scrollTop)).toBeGreaterThan(top);
});

test('a clipped paste is visible and a failed handoff keeps the posting on Home', async ({
  page,
}) => {
  await injectWriteFailure(page);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async (text: string) => sessionStorage.setItem('copied-posting', text) },
    });
  });
  await page.goto('/');
  await page.getByTestId('home-specimen').scrollIntoViewIfNeeded();
  await page.getByRole('button', { name: 'Try your own posting' }).click();
  const own = page.getByTestId('home-own-posting');
  const posting = 'Library Assistant\n\nRequirements\n• Organize books\n';
  const kept = posting + 'word '.repeat(4000).slice(0, 20_000 - posting.length);
  await own.evaluate((field, text) => {
    const data = new DataTransfer();
    data.setData('text/plain', text);
    field.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true })
    );
  }, `${kept}CLIPPED-SENTINEL`);
  await expect(own).toHaveValue(kept);
  await expect(
    page.getByRole('status').filter({ hasText: '20,000 character limit' })
  ).toBeVisible();
  await page.getByRole('button', { name: 'Decode this posting' }).click();
  await blockWrite(page, 'desk-posting-handoff');
  await page.getByRole('link', { name: 'Take this posting to the desk' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('alert')).toContainText('Could not take your posting to the Desk');
  await expect(page.getByRole('link', { name: 'Open the Desk', exact: true })).toHaveAttribute(
    'href',
    '/application/'
  );
  await expect(page.getByTestId('home-specimen')).toContainText('Library Assistant');
  await page.getByRole('button', { name: 'Copy posting' }).click();
  expect(await page.evaluate(() => sessionStorage.getItem('copied-posting'))).toBe(kept);
});
