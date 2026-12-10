import { expect, test } from '@playwright/test';
import { chooseOption, waitForHydration } from './helpers';

test('a story is written from the landing page and gets its skill on the way into a packet', async ({
  page,
}) => {
  await page.goto('/interview-glow-up/');
  await page.getByRole('link', { name: 'Write an interview story' }).click();
  await waitForHydration(page);

  await page.getByLabel(/What you did/).fill('I rebuilt the sign-up sheet for the campus pantry.');
  await page.getByRole('button', { name: 'Save story' }).click();
  const card = page.locator('[data-guide="story-card"]');
  await expect(card).toContainText('No skill yet');
  await expect(card).toContainText('Rough');

  // A reload must not open another empty story.
  await page.reload();
  await waitForHydration(page);
  await expect(page.locator('#story-play')).toHaveCount(0);

  await page.getByRole('tab', { name: /Decode the job/ }).click();
  await page.getByRole('button', { name: 'Use a sample posting' }).click();
  await page.getByRole('button', { name: 'Parse the requirements' }).click();
  await page.getByRole('tab', { name: /Build stories/ }).click();
  await chooseOption(page, '[aria-label^="Add to packet: pick the skill"]', 'Python');
  await expect(card.getByRole('button', { name: /In packet/ })).toBeVisible();
  await expect(card).toContainText('Python');
});

test.describe('at phone width with doubled OpenDyslexic text', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('saved work fits on every workspace tab', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('career-tools-font', 'dyslexic'));
    await page.goto('/interview-glow-up/workspace/');
    await waitForHydration(page);
    await page.getByRole('button', { name: 'Use a sample posting' }).click();
    await page.getByRole('button', { name: 'Parse the requirements' }).click();
    await page.getByRole('tab', { name: /Build stories/ }).click();
    await page.getByRole('button', { name: '+ New story' }).click();
    await chooseOption(page, '#story-primary-skill', 'Vendor and carrier coordination');
    await page.getByLabel(/What you did/).fill('I called the carriers and rebuilt the schedule.');
    await page.getByRole('button', { name: 'Save and add to packet' }).click();
    await page.addStyleTag({ content: 'html{font-size:200% !important}' });

    for (const tab of ['Decode the job', 'Build stories', 'Pack the proof', 'Library']) {
      await page.getByRole('tab', { name: new RegExp(tab) }).click();
      await expect
        .poll(
          () =>
            page.evaluate(() => {
              const width = document.documentElement.clientWidth;
              return Array.from(document.querySelectorAll('main *'))
                .filter((element) => {
                  if (element.closest('.sr-only, [aria-hidden="true"]')) return false;
                  const box = element.getBoundingClientRect();
                  return box.height > 0 && box.right > width + 2 && box.left < width;
                })
                .map((element) => (element.textContent ?? '').trim().slice(0, 40))
                .slice(0, 5);
            }),
          { message: tab }
        )
        .toEqual([]);
    }
  });
});
